/**
 * 画面で選ぶ「観客モデル」（1.0.0、DV46）。
 *
 * - `legacy` … 従来の 8 段階（既定）
 * - `text` / `marks` / `claude` … 群衆エンジン（M-1 準々決勝で推定した係数 `M1_CROWD_FIT`）の入力の型
 *
 * 選択は SimulationConfig.coefficientsOverride.crowd として持つ（既存の上書きの仕組みに乗せ、
 * 設定ファイルの保存・読み込みもそのまま通る）。
 */
import type { ModelCoefficients } from '../models/coefficients'
import { M1_CROWD_FIT } from '../models/coefficientsM1'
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

/** Claude の採点が付いている文の数（silence を除く） */
export function claudeScoreCoverage(script: Script): { scored: number; lines: number } {
  const lines = crowdLines(script.events)
  return { scored: lines.filter((e) => e.claude !== undefined).length, lines: lines.length }
}
