/**
 * Stage 1: 注意（docs/simulation_model.md §3 Stage 1）。
 *
 * pAttend = S.attention
 *         × mix(1, V.collectiveAttention, C.attn.venuePull)   // 会場の集中に引っ張られる
 *         × (1 - C.attn.fatiguePenalty × S.fatigue)
 *         + C.attn.saliencyBonus × max(D.volume, D.gesture, F.physicality)
 * attended = bernoulli(pAttend)
 *
 * 不成立 → noLaughReason='notAttending'、以降スキップ
 * （ただし Stage 7 の受動的伝播判定にだけは進む。S6 で配線。design_review.md R1）。
 */
import { clamp01 } from '../../utils/math'
import type { AttentionCoefficients } from '../models/coefficients'
import type { AudienceState, Delivery, FeatureVector, VenueState } from '../models/types'
import type { Rng } from '../rng/rng'
import { bernoulli, mix } from './common'

export interface AttentionResult {
  attended: boolean
  pAttend: number
}

export function evaluateAttention(
  input: {
    state: AudienceState
    venue: VenueState
    featureVector: FeatureVector
    delivery: Delivery
    coeff: AttentionCoefficients
  },
  rng: Rng,
): AttentionResult {
  const { state, venue, featureVector, delivery, coeff } = input
  const saliency = Math.max(delivery.volume, delivery.gesture, featureVector.physicality)
  const pAttend = clamp01(
    state.attention *
      mix(1, venue.collectiveAttention, coeff.venuePull) *
      (1 - coeff.fatiguePenalty * state.fatigue) +
      coeff.saliencyBonus * saliency,
  )
  return { attended: bernoulli(rng, pAttend), pAttend }
}
