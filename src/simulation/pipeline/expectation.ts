/**
 * Stage 4: 期待差分（docs/simulation_model.md §3 Stage 4）。
 *
 * effSurprise = F.surprise × (1 - F.predictability × T.comedyExposure)   // 玄人ほど先が読める
 *             × (1 + C.exp.gapBonus × max(0, F.surprise - S.expectation))
 *
 * callback の場合: 参照先が S.memory にあり understood=true なら
 * callbackBonus = F.callbackStrength × memoryStrength × C.exp.callbackWeight、
 * なければ 0（理解していない客に callback は効かない。不変条件 I4）。
 * 複数参照時の memoryStrength は understood なトレースの strength の最大値を
 * 使う（暫定確定。DV13）。
 */
import { clamp01 } from '../../utils/math'
import type { ExpectationCoefficients } from '../models/coefficients'
import type { AudienceState, AudienceTraits, FeatureVector, ScriptEvent } from '../models/types'

export interface ExpectationResult {
  effSurprise: number
  callbackBonus: number
}

export function evaluateExpectation(input: {
  traits: AudienceTraits
  state: AudienceState
  event: Pick<ScriptEvent, 'eventType' | 'targetEventIds'>
  featureVector: FeatureVector
  coeff: ExpectationCoefficients
}): ExpectationResult {
  const { traits, state, event, featureVector: f, coeff } = input
  const effSurprise = clamp01(
    f.surprise *
      (1 - f.predictability * traits.comedyExposure) *
      (1 + coeff.gapBonus * Math.max(0, f.surprise - state.expectation)),
  )

  let callbackBonus = 0
  if (event.eventType === 'callback' && event.targetEventIds !== undefined) {
    let memoryStrength = 0
    for (const targetId of event.targetEventIds) {
      const trace = state.memory.find((m) => m.eventId === targetId)
      // 理解していない客に callback は効かない（I4）
      if (trace !== undefined && trace.understood) {
        memoryStrength = Math.max(memoryStrength, clamp01(trace.strength))
      }
    }
    callbackBonus = clamp01(f.callbackStrength * memoryStrength * coeff.callbackWeight)
  }

  return { effSurprise, callbackBonus }
}
