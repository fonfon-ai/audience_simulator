/**
 * イベント × 観客 1 件の反応パイプライン合成（docs/simulation_model.md §3）。
 *
 * このモジュールは **式を持たない**。各 Stage モジュールの呼び出し合成と、
 * 「4 つの区別」（simulation_model.md §4）に基づく理由分類のみを行う
 * （implementation_plan.md §2: engine は合成のみ・式は pipeline 各段に置く、
 * の pipeline 内での相似形）。
 *
 * S5 の範囲: Stage 1〜6 + Stage 8（社会項なし: socialBoost=0、contagionPart=0。
 * docs/deviations.md DV12）。Stage 7（社会的影響）・Stage 9〜10（会場・状態更新）
 * と「notAttending でも受動的伝播にだけは進む」（R1）は S6 で配線する。
 *
 * 乱数は agent 別ストリーム（RNG_STREAMS.agent(id)）を呼び出し側が渡す。
 * 消費順序: Stage1 → Stage2 → Stage3 → Stage8（短絡時は以降を消費しない）。
 */
import type { ModelCoefficients } from '../models/coefficients'
import type {
  AudienceAgent,
  AudienceReaction,
  ComedyFormat,
  NoLaughReason,
  ScriptEvent,
  VenueState,
} from '../models/types'
import type { Rng } from '../rng/rng'
import { evaluateAmusement } from './amusement'
import { evaluateAppraisal } from './appraisal'
import { evaluateAttention } from './attention'
import { evaluateComprehension } from './comprehension'
import { evaluateExpectation } from './expectation'
import { evaluateExpression } from './expression'
import { evaluatePerception } from './perception'

export interface ReactionContext {
  agent: AudienceAgent
  event: ScriptEvent
  format: ComedyFormat
  venue: VenueState
  /** 会場の総行数（Stage 2 の seatFactor 正規化用） */
  rowCount: number
  coeff: ModelCoefficients
}

/** Stage 1〜2 で短絡した場合の反応レコード（下流の値はすべて 0） */
function shortCircuitReaction(
  context: ReactionContext,
  reason: Extract<NoLaughReason, 'notAttending' | 'notPerceived'>,
): AudienceReaction {
  return {
    agentId: context.agent.id,
    eventId: context.event.id,
    understood: false,
    comprehensionConfidence: 0,
    appraisal: 0,
    amusement: 0,
    offense: 0,
    surprise: 0,
    empathy: 0,
    laughProbability: 0,
    laughed: false,
    laughIntensity: 0,
    laughDuration: 0,
    reactionDelay: 0,
    socialContagionContribution: 0,
    primaryReason: reason,
    secondaryReasons: [],
    noLaughReason: reason,
  }
}

/** laughed=false の理由分類（simulation_model.md §3 Stage 8 判定分岐・§4 の 4 区別） */
function classifyNoLaugh(input: {
  understood: boolean
  amusement: number
  amusementWithoutFatigue: number
  offense: number
  amusedThreshold: number
}): NoLaughReason {
  const { understood, amusement, amusementWithoutFatigue, offense, amusedThreshold } = input
  if (!understood) return 'notUnderstood'
  if (amusement >= amusedThreshold) return 'suppressed'
  if (offense > amusement) return 'offended'
  // 疲労減衰がなければ閾値を超えていた場合は疲労が主因
  if (amusementWithoutFatigue >= amusedThreshold) return 'fatigued'
  return 'understoodNotAmused'
}

export function evaluateReaction(context: ReactionContext, rng: Rng): AudienceReaction {
  const { agent, event, format, venue, rowCount, coeff } = context
  const { traits, state } = agent

  // Stage 1: 注意
  const attention = evaluateAttention(
    { state, venue, featureVector: event.featureVector, delivery: event.delivery, coeff: coeff.attn },
    rng,
  )
  if (!attention.attended) return shortCircuitReaction(context, 'notAttending')

  // Stage 2: 知覚
  const perception = evaluatePerception(
    { seat: agent.seat, rowCount, delivery: event.delivery, coeff: coeff.perc },
    rng,
  )
  if (!perception.perceived) return shortCircuitReaction(context, 'notPerceived')

  // Stage 3: 理解（不成立でも partialFactor を持って先へ進む）
  const comprehension = evaluateComprehension(
    { traits, state, featureVector: event.featureVector, delivery: event.delivery, coeff: coeff.comp },
    rng,
  )

  // Stage 4: 期待差分
  const expectation = evaluateExpectation({
    traits,
    state,
    event,
    featureVector: event.featureVector,
    coeff: coeff.exp,
  })

  // Stage 5: 評価
  const appraisal = evaluateAppraisal({
    traits,
    state,
    featureVector: event.featureVector,
    format,
    coeff: coeff.appr,
  })

  // Stage 6: おかしみ（社会影響前）
  const amusement = evaluateAmusement({
    traits,
    state,
    featureVector: event.featureVector,
    delivery: event.delivery,
    effSurprise: expectation.effSurprise,
    callbackBonus: expectation.callbackBonus,
    appraisal: appraisal.appraisal,
    understood: comprehension.understood,
    comprehensionConfidence: comprehension.comprehensionConfidence,
    partialFactor: comprehension.partialFactor,
    coeff: coeff.amu,
  })

  // Stage 8: 表出（S5 は社会項なし。Stage 7 の配線は S6）
  const expression = evaluateExpression(
    {
      traits,
      state,
      venue,
      featureVector: event.featureVector,
      amusement: amusement.amusement,
      socialBoost: 0,
      contagionPart: 0,
      coeff: coeff.expr,
    },
    rng,
  )

  const noLaughReason = expression.laughed
    ? undefined
    : classifyNoLaugh({
        understood: comprehension.understood,
        amusement: amusement.amusement,
        amusementWithoutFatigue: amusement.amusementWithoutFatigue,
        offense: appraisal.offense,
        amusedThreshold: coeff.metric.amusedThreshold,
      })

  const reaction: AudienceReaction = {
    agentId: agent.id,
    eventId: event.id,
    understood: comprehension.understood,
    comprehensionConfidence: comprehension.comprehensionConfidence,
    appraisal: appraisal.appraisal,
    amusement: amusement.amusement,
    offense: appraisal.offense,
    surprise: expectation.effSurprise,
    empathy: appraisal.empathyGain,
    laughProbability: expression.laughProbability,
    laughed: expression.laughed,
    laughIntensity: expression.laughIntensity,
    laughDuration: expression.laughDuration,
    reactionDelay: expression.reactionDelay,
    socialContagionContribution: expression.socialContagionContribution,
    primaryReason: expression.laughed ? 'amused' : (noLaughReason as string),
    secondaryReasons:
      expression.laughed && appraisal.offense > amusement.amusement ? ['offended'] : [],
  }
  if (noLaughReason !== undefined) reaction.noLaughReason = noLaughReason
  return reaction
}
