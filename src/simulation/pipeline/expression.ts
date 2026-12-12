/**
 * Stage 8: 表出（docs/simulation_model.md §3 Stage 8）。
 *
 * inhibitionEff = T.inhibition × (1 - V.socialPermissionToLaugh × C.expr.permissionRelief)
 * laughProbability = sigmoid( C.expr.gain × (amusement + socialBoost)
 *                           + C.expr.wReadiness × S.laughterReadiness
 *                           + C.expr.wExpress × T.expressiveness
 *                           − C.expr.wInhib × inhibitionEff
 *                           − C.expr.bias )
 * laughIntensity = laughed ? clamp01(amusement×(0.6+0.4×T.expressiveness) + contagionPart) : 0
 * laughDuration  = C.expr.durationBase × laughIntensity × (1 + F.reliefPotential×S.tension)
 * reactionDelay  = C.expr.delayBase − C.expr.delaySpeed×T.comprehensionSpeed + jitter(rng)
 * socialContagionContribution = contagionPart / max(laughIntensity, ε)
 *
 * ## 0.9.0 の追加: 温まり（docs/deviations.md DV42）
 * logit に `C.expr.warmupGain × warmup(progress)` を足す。
 *   warmup(p) = (1 − exp(−r p)) / (1 − exp(−r))、r = C.expr.warmupRate、p = 台本の進み 0..1
 * 実データ（M-1）では演目の最初がもっとも笑いが少なく、尻上がりに増える。従来の CAS は
 * 「笑ってよい」空気の初期値が減衰するだけで、最初が最も高く、あとは平らだった。
 * 既定値（warmupGain=0）では 0.8.0 と完全に同じ。
 *
 * S5 では社会項なし（socialBoost = 0、contagionPart = 0）で評価する。
 * Stage 7（social.ts）の出力配線とつられ笑い強度上限（maxContagionIntensity）は
 * S6 で実装する（docs/deviations.md DV12）。
 */
import { clamp01 } from '../../utils/math'
import type { ExpressionCoefficients } from '../models/coefficients'
import type { AudienceState, AudienceTraits, FeatureVector, VenueState } from '../models/types'
import type { Rng } from '../rng/rng'
import { bernoulli, sigmoid } from './common'

const EPSILON = 1e-9

export interface ExpressionResult {
  laughed: boolean
  laughProbability: number
  /** laughed=false なら 0（不変条件 I3） */
  laughIntensity: number
  /** 秒 */
  laughDuration: number
  /** 秒 */
  reactionDelay: number
  /** 表出のうち社会項の寄与割合 0..1（S5 では常に 0） */
  socialContagionContribution: number
  inhibitionEff: number
}

/** 温まり項（0.9.0）。warmupGain が 0 または未指定なら 0 */
export function warmupTerm(progress: number, coeff: ExpressionCoefficients): number {
  const gain = coeff.warmupGain ?? 0
  if (gain === 0) return 0
  const rate = coeff.warmupRate ?? 3
  const p = clamp01(progress)
  if (Math.abs(rate) < 1e-9) return gain * p
  return (gain * (1 - Math.exp(-rate * p))) / (1 - Math.exp(-rate))
}

export function evaluateExpression(
  input: {
    traits: AudienceTraits
    state: AudienceState
    venue: VenueState
    featureVector: FeatureVector
    amusement: number
    /** Stage 7 の社会項（S5 では 0） */
    socialBoost: number
    /** つられ笑いの強度寄与（S5 では 0） */
    contagionPart: number
    /** 台本の進み 0..1（イベント開始時刻 / 台本の長さ）。省略時は 0（温まり項 0） */
    progress?: number
    coeff: ExpressionCoefficients
  },
  rng: Rng,
): ExpressionResult {
  const { traits, state, venue, featureVector: f, amusement, socialBoost, contagionPart, coeff } =
    input
  const warmTerm = warmupTerm(input.progress ?? 0, coeff)

  const inhibitionEff = traits.inhibition * (1 - venue.socialPermissionToLaugh * coeff.permissionRelief)
  const laughProbability = clamp01(
    sigmoid(
      coeff.gain * (amusement + socialBoost) +
        coeff.wReadiness * state.laughterReadiness +
        coeff.wExpress * traits.expressiveness -
        coeff.wInhib * inhibitionEff -
        coeff.bias +
        warmTerm,
    ),
  )

  const laughed = bernoulli(rng, laughProbability)
  const laughIntensity = laughed
    ? clamp01(amusement * (0.6 + 0.4 * traits.expressiveness) + contagionPart)
    : 0
  const laughDuration = coeff.durationBase * laughIntensity * (1 + f.reliefPotential * state.tension)

  // jitter は表出の有無に関係なく消費する（乱数消費数を一定に保つ）
  const jitter = (rng.next() * 2 - 1) * coeff.delayJitter
  const reactionDelay = Math.max(
    0.05,
    coeff.delayBase - coeff.delaySpeed * traits.comprehensionSpeed + jitter,
  )

  return {
    laughed,
    laughProbability,
    laughIntensity,
    laughDuration,
    reactionDelay,
    socialContagionContribution: laughed ? clamp01(contagionPart / Math.max(laughIntensity, EPSILON)) : 0,
    inhibitionEff,
  }
}
