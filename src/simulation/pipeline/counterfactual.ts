/**
 * callbackLift 用の反実仮想再評価（docs/simulation_model.md §8、DV14）。
 *
 * 再評価は **rng を消費しない Stage 6 の純関数再計算に限定**する:
 * callbackBonus=0 とし、元の run で確定した Stage 3〜5 の結果
 * （understood / comprehensionConfidence / appraisal / effSurprise）を流用する。
 * イベント評価直後（Stage 10 の状態更新前）に engine がインラインで呼ぶことで、
 * 状態スナップショットの保存を不要にする（DV14 の方式決定）。
 */
import type { ModelCoefficients } from '../models/coefficients'
import type { AudienceReaction, AudienceState, AudienceTraits, ScriptEvent } from '../models/types'
import { evaluateAmusement } from './amusement'

/** callbackBonus=0 とした場合の amusement（決定的・rng 非消費） */
export function amusementWithoutCallback(input: {
  traits: AudienceTraits
  /** イベント評価時点の state（Stage 10 適用前） */
  state: AudienceState
  event: ScriptEvent
  reaction: AudienceReaction
  coeff: ModelCoefficients
}): number {
  const { traits, state, event, reaction, coeff } = input
  return evaluateAmusement({
    traits,
    state,
    featureVector: event.featureVector,
    delivery: event.delivery,
    effSurprise: reaction.surprise,
    callbackBonus: 0,
    appraisal: reaction.appraisal,
    understood: reaction.understood,
    comprehensionConfidence: reaction.comprehensionConfidence,
    partialFactor: event.featureVector.physicality * coeff.comp.physicalBypass,
    coeff: coeff.amu,
  }).amusement
}
