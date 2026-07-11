/**
 * Stage 6: おかしみ（amusement、社会影響前。docs/simulation_model.md §3 Stage 6）。
 *
 * core   = C.amu.wIncong×F.incongruity + C.amu.wSurprise×effSurprise + callbackBonus
 * relief = S.tension × F.reliefPotential × C.amu.reliefWeight        // 緊張と解放
 * amusement = (core + relief) × appraisalGate(appraisal)             // 評価が低いと減衰
 *           × (understood ? comprehensionConfidence : partialFactor)
 *           × (1 - C.amu.fatigueDamp × S.fatigue)
 *           × noveltyTerm(F.novelty, T.noveltySeeking)
 *           × deliveryLift(D)      // §5「演技による増幅」の Stage 6 成分
 *
 * 未規定の関数形の暫定確定（DV13）:
 * - appraisalGate(a) = a / (a + C.amu.gateBias)（単調増加の飽和関数）
 * - noveltyTerm = 1 + C.amu.noveltyWeight × F.novelty × (T.noveltySeeking − 0.5) × 2
 * - deliveryLift = 1 + C.amu.deliveryBoost ×
 *     ((D.emotionalIntensity − 0.5) + (D.pauseAfter − 0.5))
 *   （§5 の「timing 項」= 演者 timingStability との結合は S6 で配線）
 */
import { clamp01 } from '../../utils/math'
import type { AmusementCoefficients } from '../models/coefficients'
import type { AudienceState, AudienceTraits, Delivery, FeatureVector } from '../models/types'

export interface AmusementResult {
  /** clamp(0,1) 後の内的おかしみ（社会影響前） */
  amusement: number
  /** 疲労減衰を除いた値（'fatigued' 理由判定に使う） */
  amusementWithoutFatigue: number
}

/** 単調増加の飽和関数（a=0 で 0、a→1 で 1/(1+gateBias) に漸近） */
export function appraisalGate(appraisal: number, gateBias: number): number {
  return appraisal / (appraisal + gateBias)
}

export function evaluateAmusement(input: {
  traits: AudienceTraits
  state: AudienceState
  featureVector: FeatureVector
  delivery: Delivery
  effSurprise: number
  callbackBonus: number
  appraisal: number
  understood: boolean
  comprehensionConfidence: number
  partialFactor: number
  coeff: AmusementCoefficients
}): AmusementResult {
  const {
    traits,
    state,
    featureVector: f,
    delivery,
    effSurprise,
    callbackBonus,
    appraisal,
    understood,
    comprehensionConfidence,
    partialFactor,
    coeff,
  } = input

  const core = coeff.wIncong * f.incongruity + coeff.wSurprise * effSurprise + callbackBonus
  const relief = state.tension * f.reliefPotential * coeff.reliefWeight
  const comprehensionGate = understood ? comprehensionConfidence : partialFactor
  const noveltyTerm = 1 + coeff.noveltyWeight * f.novelty * (traits.noveltySeeking - 0.5) * 2
  const deliveryLift =
    1 + coeff.deliveryBoost * (delivery.emotionalIntensity - 0.5 + (delivery.pauseAfter - 0.5))

  const base =
    (core + relief) *
    appraisalGate(appraisal, coeff.gateBias) *
    comprehensionGate *
    noveltyTerm *
    deliveryLift

  return {
    amusement: clamp01(base * (1 - coeff.fatigueDamp * state.fatigue)),
    amusementWithoutFatigue: clamp01(base),
  }
}
