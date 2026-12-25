/**
 * 画面で選ぶ「観客モデル」（1.0.0、DV46）。
 *
 * - `legacy` … 従来の 8 段階（既定の係数）
 * - `legacyM1` … 従来の 8 段階を M-1 の係数（`m1LengthCoefficients`）と回ごとの笑いの判定線で（1.2.0、DV48）
 * - `text` / `marks` / `claude` … 群衆エンジン（M-1 準々決勝で推定した係数 `M1_CROWD_FIT`）の入力の型
 * - 群衆エンジンのときは、さらに M-1 の回（準々決勝・3 回戦・1 回戦）を選べる（1.1.0、DV47）
 *
 * 選択は SimulationConfig.coefficientsOverride.crowd として持つ（既存の上書きの仕組みに乗せ、
 * 設定ファイルの保存・読み込みもそのまま通る）。
 */
import type { ModelCoefficients } from '../models/coefficients'
import {
  M1_CROWD_FIT,
  M1_CROWD_ROUNDS,
  M1_LAUGH_LINE_BY_ROUND,
  M1_ROUNDS,
  m1LaughLineCoefficientsFor,
  m1LengthCoefficients,
  type M1Round,
} from '../models/coefficientsM1'
import type { Script } from '../models/types'
import { crowdLines, type CrowdInputMode } from './features'

export type AudienceModelChoice = 'legacy' | 'legacyM1' | CrowdInputMode
export const AUDIENCE_MODEL_CHOICES: readonly AudienceModelChoice[] = ['legacy', 'legacyM1', 'text', 'marks', 'claude']

/** 旧エンジンの M-1 係数の印：理解の取りこぼしを止めた値（0）と、M-1 の回のどれかの判定線を持つ */
function isLegacyM1(override: Partial<ModelCoefficients> | undefined): boolean {
  if (override === undefined || override.crowd !== undefined) return false
  const line = override.metric?.eventLaughThreshold
  return (
    override.comp?.comprehensibilityWeight === m1LengthCoefficients.comp.comprehensibilityWeight &&
    line !== undefined &&
    M1_ROUNDS.some((r) => M1_LAUGH_LINE_BY_ROUND[r] === line)
  )
}

export function audienceModelOf(override: Partial<ModelCoefficients> | undefined): AudienceModelChoice {
  if (override?.crowd !== undefined) return override.crowd.inputMode
  return isLegacyM1(override) ? 'legacyM1' : 'legacy'
}

/**
 * 上書きに観客モデルの選択を反映する。legacy なら crowd を外す（空になれば undefined）。
 * legacyM1 は M-1 の係数一式（準々決勝の判定線）で置き換える。legacyM1 から離れるときは、その一式を外す。
 */
export function withAudienceModel(
  override: Partial<ModelCoefficients> | undefined,
  choice: AudienceModelChoice,
): Partial<ModelCoefficients> | undefined {
  if (choice === 'legacyM1') {
    // modelVersion は上書きできない（スキーマ）ので外す
    const { modelVersion: _ignored, ...set } = m1LaughLineCoefficientsFor('qf')
    return set
  }
  if (isLegacyM1(override)) override = undefined
  const rest: Partial<ModelCoefficients> = { ...(override ?? {}) }
  delete rest.crowd
  if (choice === 'legacy') return Object.keys(rest).length > 0 ? rest : undefined
  // 既に crowd を持っていれば型だけ切り替える（手で変えた roomOffset などを保つ）
  const crowd = override?.crowd ?? M1_CROWD_FIT
  return { ...rest, crowd: { ...crowd, inputMode: choice } }
}

/**
 * 群衆モデルの「回」（1.1.0、DV47）。M-1 の準々決勝・3 回戦・1 回戦で推定した、量（型ごとの roomOffset）と
 * 演目の差（actSd）を 3 つの型すべてに入れる。どの回の値とも一致しなければ `custom`（手で変えた値）。
 */
export type CrowdRoundChoice = M1Round | 'custom'
export const CROWD_ROUND_CHOICES: readonly M1Round[] = M1_ROUNDS

export function crowdRoundOf(override: Partial<ModelCoefficients> | undefined): CrowdRoundChoice | undefined {
  if (isLegacyM1(override)) {
    const line = override?.metric?.eventLaughThreshold
    return M1_ROUNDS.find((r) => M1_LAUGH_LINE_BY_ROUND[r] === line) ?? 'custom'
  }
  const crowd = override?.crowd
  if (crowd === undefined) return undefined
  const modes = ['text', 'marks', 'claude'] as const
  for (const round of M1_ROUNDS) {
    const r = M1_CROWD_ROUNDS[round]
    if (modes.every((m) => (crowd.modes[m].roomOffset ?? 0) === r[m].roomOffset && crowd.modes[m].actSd === r[m].actSd)) {
      return round
    }
  }
  return 'custom'
}

/**
 * 群衆モデルの上書きに回の値を入れる（重み・全体の roomOffset などは保つ）。
 * 旧エンジンの M-1 係数なら、その回の笑いの判定線を入れる。どちらでもなければ何もしない。
 */
export function withCrowdRound(
  override: Partial<ModelCoefficients> | undefined,
  round: M1Round,
): Partial<ModelCoefficients> | undefined {
  if (isLegacyM1(override)) {
    return { ...override, metric: { ...m1LengthCoefficients.metric, ...override?.metric, eventLaughThreshold: M1_LAUGH_LINE_BY_ROUND[round] } }
  }
  const crowd = override?.crowd
  if (crowd === undefined) return override
  const r = M1_CROWD_ROUNDS[round]
  return {
    ...override,
    crowd: {
      ...crowd,
      modes: {
        text: { ...crowd.modes.text, ...r.text },
        marks: { ...crowd.modes.marks, ...r.marks },
        claude: { ...crowd.modes.claude, ...r.claude },
      },
    },
  }
}

/** Claude の採点が付いている文の数（silence を除く） */
export function claudeScoreCoverage(script: Script): { scored: number; lines: number } {
  const lines = crowdLines(script.events)
  return { scored: lines.filter((e) => e.claude !== undefined).length, lines: lines.length }
}
