/**
 * Stage 7: 社会的影響（docs/simulation_model.md §3 Stage 7）。
 *
 * アンチカスケード設計（「どんなネタでも全員笑う」を防ぐ）:
 * 1. 社会項は**前 tick までの表出**のみを参照する（同 tick 内の相互参照禁止 =
 *    2 パス不要で決定的。docs/assumptions.md A3）。neighborMeanIntensity と
 *    venue.recentLaughterLevel は engine が前 tick の値を渡す
 * 2. 社会項単独では表出確率を C.soc.contagionCeiling までしか押し上げない
 * 3. つられ笑いの強度上限は本人の amusement に依存:
 *    maxContagionIntensity = C.soc.contagionIntensityBase + C.soc.contagionIntensityScale × amusement
 * 4. 会場項は飽和関数 sat(x) = x / (x + C.soc.saturationBias) を通す（DV15）
 *
 * localTerm  = neighborMeanIntensity × T.conformity × C.soc.localWeight
 * globalTerm = sat(V.recentLaughterLevel) × T.conformity × V.socialPermissionToLaugh
 *            × C.soc.globalWeight × venue.intimacy
 * trustTerm  = S.performerTrust[e.performerId] × C.soc.trustWeight
 * socialBoost = min(localTerm + globalTerm + trustTerm, C.soc.contagionCeiling)
 */
import { clamp01 } from '../../utils/math'
import type { SocialCoefficients } from '../models/coefficients'
import type { AudienceState, AudienceTraits, VenueState } from '../models/types'

export interface SocialResult {
  /** ceiling 適用後の社会項（Stage 8 の表出確率へ加算） */
  socialBoost: number
  /** つられ笑いの強度寄与（Stage 8 の laughIntensity へ加算） */
  contagionPart: number
  localTerm: number
  globalTerm: number
  trustTerm: number
}

/** 飽和関数（笑い量 2 倍 → 影響 2 倍にはならない） */
export function sat(x: number, saturationBias: number): number {
  return x / (x + saturationBias)
}

export function evaluateSocial(input: {
  traits: AudienceTraits
  state: AudienceState
  venue: VenueState
  /** 会場の intimacy（VenueTraits 由来） */
  intimacy: number
  /** 前 tick の近傍表出強度の平均（空席除外済み。近傍 0 人なら 0） */
  neighborMeanIntensity: number
  /** イベントの演者 ID（silence は null） */
  performerId: string | null
  /** 本人の内的おかしみ（Stage 6 の出力。強度上限の計算に使用） */
  amusement: number
  coeff: SocialCoefficients
}): SocialResult {
  const { traits, state, venue, intimacy, neighborMeanIntensity, performerId, amusement, coeff } =
    input

  const localTerm = neighborMeanIntensity * traits.conformity * coeff.localWeight
  const globalTerm =
    sat(venue.recentLaughterLevel, coeff.saturationBias) *
    traits.conformity *
    venue.socialPermissionToLaugh *
    coeff.globalWeight *
    intimacy
  const trustTerm =
    (performerId !== null ? (state.performerTrust[performerId] ?? 0) : 0) * coeff.trustWeight

  const socialBoost = Math.min(localTerm + globalTerm + trustTerm, coeff.contagionCeiling)
  const maxContagionIntensity = clamp01(
    coeff.contagionIntensityBase + coeff.contagionIntensityScale * amusement,
  )

  return {
    socialBoost,
    contagionPart: Math.min(socialBoost, maxContagionIntensity),
    localTerm,
    globalTerm,
    trustTerm,
  }
}
