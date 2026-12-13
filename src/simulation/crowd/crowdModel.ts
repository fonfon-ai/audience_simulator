/**
 * 群衆エンジン（modelVersion 1.0.0、DV46）。
 *
 * 観客を「反応の閾値が一人ずつ違う人の集まり」として扱う。8 段階の認知処理
 * （注意・知覚・理解・評価・おかしみ・社会・表出）は使わず、笑うかどうかを次で決める。
 *
 *   η_j   = b0 + w·x_j(型) + roomOffset(型) + roomOffset   x_j は features.ts（型ごとの roomOffset は 1.1.0、DV47）
 *   u     ~ N(0, actSd²)                                 演目ごとの差（型ごと、1 回の実行で 1 回）
 *   ε_j   ~ Logistic(0, 1)                               その文の、全員に共通のゆらぎ
 *   F_j   = expit(spread · (η_j + u + ε_j) + logit(detectFraction))   笑う人の割合
 *   観客 i は q_i < F_j のとき笑う                          q_i は笑いやすさの順位による分位
 *
 * 部屋の笑いが検出される（F_j ≥ detectFraction）⇔ η_j + u + ε_j ≥ 0 なので、
 * P(検出 | u) = expit(η_j + u)。これは M-1 の部屋単位のデータで推定したロジスティック回帰と同じ式。
 * spread と detectFraction は部屋単位のデータでは決められない仮置きの値（PROTOCOL 参照）。
 */
import type { AudienceAgent, AudienceReaction, Script } from '../models/types'
import type { Rng } from '../rng/rng'
import { crowdFeatures, CROWD_FEATURE_NAMES, type CrowdInputMode } from './features'

export interface CrowdModeWeights {
  intercept: number
  /** CROWD_FEATURE_NAMES[mode] と同じ順・同じ長さ */
  weights: number[]
  /** 演目ごとの差の標準偏差（ロジット）。型ごとに説明できる差が違うので型ごとに持つ */
  actSd: number
  /** 型ごとの会場の量の補正（ロジット、既定 0）。M-1 の回ごとの値は M1_CROWD_ROUNDS（1.1.0、DV47） */
  roomOffset?: number
}

export interface CrowdCoefficients {
  /** 使う入力の型 */
  inputMode: CrowdInputMode
  /** 3 つの型それぞれの係数（型を切り替えるだけで使えるよう全部持つ） */
  modes: Record<CrowdInputMode, CrowdModeWeights>
  /** 温まりの時定数（秒） */
  tauSeconds: number
  /** 会場の冷え・温まりの手動補正（ロジット、既定 0。推定していない） */
  roomOffset: number
  /** 笑う人の割合の広がり κ（仮置き） */
  spread: number
  /** 部屋の笑いとして検出される、笑う人の割合 d（仮置き） */
  detectFraction: number
}

export function expit(z: number): number {
  return 1 / (1 + Math.exp(-z))
}

export function logit(p: number): number {
  return Math.log(p / (1 - p))
}

/** 文ごとの η（部屋の笑いの検出のロジット、演目の差 u を除く） */
export function crowdLinearPredictors(script: Script, coeff: CrowdCoefficients): Map<string, number> {
  const mode = coeff.inputMode
  const w = coeff.modes[mode]
  const names = CROWD_FEATURE_NAMES[mode]
  if (w.weights.length !== names.length) {
    throw new Error(`crowd.modes.${mode}.weights は ${names.length} 個必要です（${w.weights.length} 個）`)
  }
  const out = new Map<string, number>()
  for (const row of crowdFeatures(script.events, mode, coeff.tauSeconds)) {
    let eta = w.intercept + (w.roomOffset ?? 0) + coeff.roomOffset
    row.x.forEach((v, k) => {
      eta += (w.weights[k] ?? 0) * v
    })
    out.set(row.eventId, eta)
  }
  return out
}

/** 笑いやすい人ほど小さい分位 q_i（expressiveness − inhibition の順位。同点は id 順） */
export function agentThresholdQuantiles(agents: readonly AudienceAgent[]): number[] {
  const order = agents
    .map((a, i) => ({ i, id: a.id, s: a.traits.expressiveness - a.traits.inhibition }))
    .sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const q = new Array<number>(agents.length).fill(0.5)
  order.forEach((o, rank) => {
    q[o.i] = (rank + 0.5) / agents.length
  })
  return q
}

function standardNormal(rng: Rng): number {
  const u1 = Math.max(rng.next(), 1e-12)
  const u2 = rng.next()
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
}

function standardLogistic(rng: Rng): number {
  const u = Math.min(Math.max(rng.next(), 1e-12), 1 - 1e-12)
  return Math.log(u / (1 - u))
}

/** 1 回の実行の準備：η・演目の差 u・各人の分位 */
export interface CrowdRun {
  eta: Map<string, number>
  actOffset: number
  quantiles: number[]
  coeff: CrowdCoefficients
  rng: Rng
}

export function prepareCrowdRun(
  script: Script,
  agents: readonly AudienceAgent[],
  coeff: CrowdCoefficients,
  rng: Rng,
): CrowdRun {
  return {
    eta: crowdLinearPredictors(script, coeff),
    actOffset: coeff.modes[coeff.inputMode].actSd * standardNormal(rng),
    quantiles: agentThresholdQuantiles(agents),
    coeff,
    rng,
  }
}

/**
 * 文 1 つ分の判定。笑う人の割合 F と、部屋の笑いが検出されたか。
 * η の無い文（silence）は F = 0。乱数は η の有無にかかわらず 1 つ消費する。
 */
export function crowdEventShare(run: CrowdRun, eventId: string): { share: number; detected: boolean } {
  const eps = standardLogistic(run.rng)
  const eta = run.eta.get(eventId)
  if (eta === undefined) return { share: 0, detected: false }
  const z = eta + run.actOffset + eps
  const share = expit(run.coeff.spread * z + logit(run.coeff.detectFraction))
  return { share, detected: z >= 0 }
}

/**
 * 従来の段階で作った反応の「笑うかどうか」を、群衆の判定で置き換える。
 * 置き換えるのは笑いの有無・確率・強さ・長さ・理由だけで、理解やおかしみの記録はそのまま残す。
 * 笑わなかった理由は既存の 'understoodNotAmused'（この人の閾値に届かなかった）に寄せる。
 */
export function applyCrowdDecision(
  reaction: AudienceReaction,
  share: number,
  quantile: number,
  durationBase: number,
): AudienceReaction {
  const laughed = quantile < share
  const laughIntensity = laughed ? Math.min(1, 0.4 + 0.6 * share) : 0
  const out: AudienceReaction = {
    ...reaction,
    laughProbability: share,
    laughed,
    laughIntensity,
    laughDuration: laughed ? durationBase * laughIntensity : 0,
    socialContagionContribution: 0,
    primaryReason: laughed ? 'crowdThreshold' : 'understoodNotAmused',
    secondaryReasons: [],
  }
  if (laughed) {
    delete out.noLaughReason
  } else {
    out.noLaughReason = 'understoodNotAmused'
  }
  return out
}

/** 標準正規の逆累積分布（Acklam の近似、相対誤差 < 1.2e-9） */
export function inverseStandardNormal(p: number): number {
  if (!(p > 0 && p < 1)) throw new Error(`p は 0 と 1 の間: ${String(p)}`)
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const lo = 0.02425
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p))
    return (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) /
      ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1)
  }
  if (p > 1 - lo) return -inverseStandardNormal(1 - p)
  const q = p - 0.5
  const r = q * q
  return ((((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q) /
    (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1)
}

/**
 * 文ごとの「部屋の笑いが検出される確率」の期待値 E_u[expit(η + u)]（実行をまたいだ平均）。
 * 1 回の実行は文ごとの共通のゆらぎを持つので結果がばらつく。並べ替え・比較にはこちらを使う。
 * u の積分は標準正規の分位点の中点則（nodes 点）。
 */
export function crowdExpectedDetection(
  script: Script,
  coeff: CrowdCoefficients,
  nodes = 64,
): Map<string, number> {
  const sd = coeff.modes[coeff.inputMode].actSd
  const us = Array.from({ length: nodes }, (_, k) => sd * inverseStandardNormal((k + 0.5) / nodes))
  const out = new Map<string, number>()
  for (const [id, eta] of crowdLinearPredictors(script, coeff)) {
    out.set(id, us.reduce((s, u) => s + expit(eta + u), 0) / nodes)
  }
  return out
}
