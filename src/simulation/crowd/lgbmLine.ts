/**
 * 群衆エンジンの文の強さ η を、台本チェックツールの LightGBM の確率から作る（1.3.0、DV49）。
 *
 *   η_j = b0 + w1 · logit(p_j) + w2 · warm(t_j)        p_j = ScriptEvent.lgbm（1e-4〜1−1e-4 に切る）
 *   期待値 = E_u[expit(η_j + u)]、u ~ N(0, actSd²)     （crowdExpectedDetection と同じ積分）
 *
 * M-1 アンサンブルだけが使う（画面の観客モデルとしては選べない）。
 * 係数は M-1 準々決勝 67 演目で、重みと actSd を一緒に最尤推定した（群衆エンジン 1.1.0 と同じやり方）。
 * p は台本チェックツールの交差検証の予測（その組を学習に使わなかったモデルの値）。
 * 手順と結果：M-1 側 `outputs/m1_2026_cas_lgbm_eta_20261227/`（PROTOCOL.md・REPORT.md）。
 *
 * `lgbm` のない文は、その台本の中で `lgbm` のある文の logit の中央値で埋める（M-1 側の計算と同じ）。
 */
import type { Script } from '../models/types'
import { expit, inverseStandardNormal, logit } from './crowdModel'
import { crowdLines, warm } from './features'

export interface LgbmCrowdCoefficients {
  intercept: number
  /** logit(p) の重み */
  wLogit: number
  /** 温まり warm(t) = 1 − exp(−t / tauSeconds) の重み */
  wWarm: number
  /** 演目ごとの差の標準偏差（ロジット） */
  actSd: number
  tauSeconds: number
}

/** M-1 準々決勝で推定した値（M-1 側 fit_lgbm.json） */
export const M1_LGBM_CROWD_FIT: LgbmCrowdCoefficients = {
  intercept: 0.0896506909201607,
  wLogit: 0.9426115968891134,
  wWarm: 0.084717496816247,
  actSd: 0.6918371670368203,
  tauSeconds: 60.0,
}

/** これ以上の割合の文に `lgbm` があれば、アンサンブルは LightGBM 版で計算する（M-1 で確かめた演目は、どれも 8 割 6 分以上の文に値があった） */
export const LGBM_MIN_COVERAGE = 0.8

const P_CLIP = 1e-4

/** `lgbm` が付いている文の数（silence を除く） */
export function lgbmCoverage(script: Script): { scored: number; lines: number } {
  const lines = crowdLines(script.events)
  return { scored: lines.filter((e) => e.lgbm !== undefined).length, lines: lines.length }
}

/** アンサンブルを LightGBM 版で計算できるか（文があり、`lgbm` が LGBM_MIN_COVERAGE 以上の文にある） */
export function hasLgbmScores(script: Script): boolean {
  const { scored, lines } = lgbmCoverage(script)
  return lines > 0 && scored / lines >= LGBM_MIN_COVERAGE
}

function median(values: number[]): number {
  const v = [...values].sort((a, b) => a - b)
  const n = v.length
  if (n === 0) return 0
  return n % 2 === 1 ? v[(n - 1) / 2]! : (v[n / 2 - 1]! + v[n / 2]!) / 2
}

/** 文ごとの η（演目の差 u を除く） */
export function lgbmLinearPredictors(
  script: Script,
  coeff: LgbmCrowdCoefficients = M1_LGBM_CROWD_FIT,
): Map<string, number> {
  const lines = crowdLines(script.events)
  const lp = lines.map((e) =>
    e.lgbm === undefined ? undefined : logit(Math.min(1 - P_CLIP, Math.max(P_CLIP, e.lgbm))),
  )
  const fill = median(lp.filter((v): v is number => v !== undefined))
  const out = new Map<string, number>()
  lines.forEach((e, j) => {
    out.set(e.id, coeff.intercept + coeff.wLogit * (lp[j] ?? fill) + coeff.wWarm * warm(e.startTime, coeff.tauSeconds))
  })
  return out
}

/** 文ごとの「部屋の笑いが検出される確率」の期待値（乱数を使わない） */
export function lgbmExpectedDetection(
  script: Script,
  coeff: LgbmCrowdCoefficients = M1_LGBM_CROWD_FIT,
  nodes = 64,
): Map<string, number> {
  const us = Array.from({ length: nodes }, (_, k) => coeff.actSd * inverseStandardNormal((k + 0.5) / nodes))
  const out = new Map<string, number>()
  for (const [id, eta] of lgbmLinearPredictors(script, coeff)) {
    out.set(id, us.reduce((s, u) => s + expit(eta + u), 0) / nodes)
  }
  return out
}
