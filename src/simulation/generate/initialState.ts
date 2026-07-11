/**
 * 開演時の初期状態（docs/deviations.md DV10）。
 *
 * 設計書（domain_model.md §2〜§3）は状態フィールドの定義のみで初期値を
 * 規定していないため、名前付き定数としてここに集約する。値は **恣意的な
 * 暫定値**（mood 0.5 の中立のみ domain_model.md §2 の規定どおり）。
 * S5〜S6（pipeline / engine 実装）で挙動を見て確定し、必要なら
 * ModelCoefficients へ集約して modelVersion を上げる。
 */
import { clamp01 } from '../../utils/math'
import type { AudienceState, AudienceTraits, Performer } from '../models/types'

/** 観客状態の暫定初期値（DV10。すべて恣意的な暫定値） */
export const INITIAL_AUDIENCE_STATE = {
  /** 開演直後の注意はやや高い、程度の仮定 */
  attention: 0.7,
  fatigue: 0,
  /** 0.5 中立（domain_model.md §2） */
  mood: 0.5,
  /** 開演時のわずかな緊張 */
  tension: 0.1,
  engagement: 0.7,
  /** 「次に面白いことが起きる」主観確率の中立値 */
  expectation: 0.5,
  comprehensionLoad: 0,
  laughterReadiness: 0,
  roomInfluence: 0,
} as const

/**
 * 観客の初期状態を作る。
 * 初期 performerTrust = f(basePopularity × performerFamiliarity)
 * （docs/simulation_model.md §5）。f は未規定のため恒等（積を clamp(0,1)）を
 * 暫定採用する（DV10）。
 */
export function createInitialAudienceState(
  traits: AudienceTraits,
  performers: readonly Performer[],
): AudienceState {
  const performerTrust: Record<string, number> = {}
  for (const performer of performers) {
    performerTrust[performer.id] = clamp01(
      performer.basePopularity * (traits.performerFamiliarity[performer.id] ?? 0),
    )
  }
  return {
    ...INITIAL_AUDIENCE_STATE,
    performerTrust,
    memory: [],
    recentLaughHistory: [],
  }
}

/**
 * 会場状態の暫定初期値（DV10。すべて恣意的な暫定値）。
 * roomWarmth は traits.baselineWarmth を既定とするため本定数には含めない
 * （instantiateVenue 参照）。
 */
export const INITIAL_VENUE_STATE = {
  collectiveAttention: 0.7,
  collectiveTension: 0.1,
  recentLaughterLevel: 0,
  socialPermissionToLaugh: 0.5,
  performerMomentum: 0.5,
  roomFatigue: 0,
} as const
