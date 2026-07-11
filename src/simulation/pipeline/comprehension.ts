/**
 * Stage 3: 理解（docs/simulation_model.md §3 Stage 3）。
 *
 * knowledgeFit = 1 - F.knowledgeDependency × (1 - T.knowledgeProfile.general)
 *              - F.culturalDependency  × (1 - T.knowledgeProfile.subculture)（下限 0）
 * loadPenalty  = C.comp.loadWeight × S.comprehensionLoad
 * speedFit     = 1 - C.comp.tempoMismatch × |D.tempo - 0.5 - (T.comprehensionSpeed - 0.5)|
 * pUnderstand  = F.comprehensibility × knowledgeFit × speedFit − loadPenalty
 *              + C.comp.exposureBonus × T.comedyExposure × (1 - F.comprehensibility)
 *
 * 不成立 → 'notUnderstood'。ただし F.physicality が高い場合は部分理解として
 * partialFactor = F.physicality × C.comp.physicalBypass を持って先へ進める（見た目で笑える）。
 */
import { clamp01 } from '../../utils/math'
import type { ComprehensionCoefficients } from '../models/coefficients'
import type { AudienceState, AudienceTraits, Delivery, FeatureVector } from '../models/types'
import type { Rng } from '../rng/rng'
import { bernoulli } from './common'

export interface ComprehensionResult {
  understood: boolean
  /** = clamp01(pUnderstand)。Stage 6 の理解ゲートに使う */
  comprehensionConfidence: number
  /** 非理解時に Stage 6 のゲートとして使う部分理解係数（理解時は未使用） */
  partialFactor: number
}

export function evaluateComprehension(
  input: {
    traits: AudienceTraits
    state: AudienceState
    featureVector: FeatureVector
    delivery: Delivery
    coeff: ComprehensionCoefficients
  },
  rng: Rng,
): ComprehensionResult {
  const { traits, state, featureVector: f, delivery, coeff } = input
  const knowledgeFit = Math.max(
    0,
    1 -
      f.knowledgeDependency * (1 - traits.knowledgeProfile.general) -
      f.culturalDependency * (1 - traits.knowledgeProfile.subculture),
  )
  const loadPenalty = coeff.loadWeight * state.comprehensionLoad
  const speedFit =
    1 - coeff.tempoMismatch * Math.abs(delivery.tempo - 0.5 - (traits.comprehensionSpeed - 0.5))
  const pUnderstand = clamp01(
    f.comprehensibility * knowledgeFit * speedFit -
      loadPenalty +
      coeff.exposureBonus * traits.comedyExposure * (1 - f.comprehensibility),
  )
  return {
    understood: bernoulli(rng, pUnderstand),
    comprehensionConfidence: pUnderstand,
    partialFactor: clamp01(f.physicality * coeff.physicalBypass),
  }
}
