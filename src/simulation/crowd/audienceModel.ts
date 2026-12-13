/**
 * 画面で選ぶ「観客モデル」（1.0.0、DV46）。
 *
 * - `legacy` … 従来の 8 段階（既定）
 * - `text` / `marks` / `claude` … 群衆エンジン（M-1 準々決勝で推定した係数 `M1_CROWD_FIT`）の入力の型
 * - 群衆エンジンのときは、さらに M-1 の回（準々決勝・3 回戦・1 回戦）を選べる（1.1.0、DV47）
 *
 * 選択は SimulationConfig.coefficientsOverride.crowd として持つ（既存の上書きの仕組みに乗せ、
 * 設定ファイルの保存・読み込みもそのまま通る）。
 */
import type { ModelCoefficients } from '../models/coefficients'
import { M1_CROWD_FIT, M1_CROWD_ROUNDS, M1_ROUNDS, type M1Round } from '../models/coefficientsM1'
import type { Script } from '../models/types'
import { crowdLines, type CrowdInputMode } from './features'

export type AudienceModelChoice = 'legacy' | CrowdInputMode
export const AUDIENCE_MODEL_CHOICES: readonly AudienceModelChoice[] = ['legacy', 'text', 'marks', 'claude']

export function audienceModelOf(override: Partial<ModelCoefficients> | undefined): AudienceModelChoice {
  return override?.crowd?.inputMode ?? 'legacy'
}

/** 上書きに観客モデルの選択を反映する。legacy なら crowd を外す（空になれば undefined） */
export function withAudienceModel(
  override: Partial<ModelCoefficients> | undefined,
  choice: AudienceModelChoice,
): Partial<ModelCoefficients> | undefined {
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

/** 群衆モデルの上書きに回の値を入れる。群衆モデルでなければ何もしない（重み・全体の roomOffset などは保つ） */
export function withCrowdRound(
  override: Partial<ModelCoefficients> | undefined,
  round: M1Round,
): Partial<ModelCoefficients> | undefined {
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
