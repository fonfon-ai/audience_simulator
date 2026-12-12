/**
 * イベント × 観客 1 件の反応パイプライン合成（docs/simulation_model.md §3）。
 *
 * このモジュールは **式を持たない**。各 Stage モジュールの呼び出し合成と、
 * 「4 つの区別」（simulation_model.md §4）に基づく理由分類のみを行う
 * （implementation_plan.md §2: engine は合成のみ・式は pipeline 各段に置く、
 * の pipeline 内での相似形）。
 *
 * S6 の範囲: Stage 1〜8（Stage 7 社会項を配線済み）。社会項の入力
 * （neighborMeanIntensity / venue.recentLaughterLevel）は**前 tick の値**を
 * engine が渡す（A3 アンチカスケード）。
 *
 * R1（design_review.md）: notAttending でも Stage 7 の受動的伝播判定にだけは
 * 進む（ぼんやりしていても周囲の爆笑には気づく）。**社会項（socialBoost）が
 * 0 より大きい場合のみ** amusement=0 のまま Stage 8 を評価する（周囲に笑いが
 * なければ気づく対象がなく、表出確率の床による幻の笑いを避ける）。
 * notPerceived にはこの例外はない（設計書どおり完全短絡）。
 *
 * 乱数は agent 別ストリーム（RNG_STREAMS.agent(id)）を呼び出し側が渡す。
 * 消費順序: Stage1 → (Stage2 → Stage3) → Stage8（bernoulli → jitter）。
 * 消費数: notAttending（社会項 0）= 1、notAttending（受動評価あり）= 3、
 * notPerceived = 2、完走 = 5（消費数は結果依存。反実仮想は rng 非消費の
 * Stage 4〜6 に限定するため衝突しない。DV14）。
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
import { evaluateSocial } from './social'

export interface ReactionContext {
  agent: AudienceAgent
  event: ScriptEvent
  format: ComedyFormat
  venue: VenueState
  /** 会場の総行数（Stage 2 の seatFactor 正規化用） */
  rowCount: number
  /** Stage 7 の社会項入力（前 tick の値。A3） */
  social: {
    /** 会場の intimacy（VenueTraits 由来） */
    intimacy: number
    /** 前 tick の近傍表出強度の平均 */
    neighborMeanIntensity: number
  }
  /** 台本の進み 0..1（Stage 8 の温まり項。0.9.0、DV42）。省略時は 0 */
  progress?: number
  coeff: ModelCoefficients
}

/** Stage 2 で短絡した場合の反応レコード（下流の値はすべて 0） */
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

/**
 * 「不快が主因」とみなせるか（simulation_model.md §3 Stage 8）。
 *
 * `offense > amusement` の相対比較**だけ**では、amusement がほぼ 0 のイベント
 * （silence の「（間）」や導入の setup 行）で無視できる大きさの offense でも成立して
 * しまい、offenseRate が「おかしみがゼロだった比率」に化ける。絶対下限 `offenseFloor`
 * を併せて要求することで、不快の実量を伴う場合だけに限定する（DV37。下限値の
 * 根拠は coefficients.ts の MetricCoefficients.offenseFloor を参照）。
 *
 * 表出した観客の secondaryReasons にも同じ判定を使う（表出の有無で基準を変えない）。
 */
function isOffended(offense: number, amusement: number, offenseFloor: number): boolean {
  return offense >= offenseFloor && offense > amusement
}

/** laughed=false の理由分類（simulation_model.md §3 Stage 8 判定分岐・§4 の 4 区別） */
function classifyNoLaugh(input: {
  understood: boolean
  amusement: number
  amusementWithoutFatigue: number
  offense: number
  amusedThreshold: number
  offenseFloor: number
}): NoLaughReason {
  const { understood, amusement, amusementWithoutFatigue, offense, amusedThreshold, offenseFloor } =
    input
  if (!understood) return 'notUnderstood'
  if (amusement >= amusedThreshold) return 'suppressed'
  if (isOffended(offense, amusement, offenseFloor)) return 'offended'
  // 疲労減衰がなければ閾値を超えていた場合は疲労が主因
  if (amusementWithoutFatigue >= amusedThreshold) return 'fatigued'
  return 'understoodNotAmused'
}

export function evaluateReaction(context: ReactionContext, rng: Rng): AudienceReaction {
  const { agent, event, format, venue, rowCount, social, coeff } = context
  const { traits, state } = agent

  // Stage 1: 注意
  const attention = evaluateAttention(
    { state, venue, featureVector: event.featureVector, delivery: event.delivery, coeff: coeff.attn },
    rng,
  )

  // R1: 注意していなくても受動的伝播（Stage 7 → 8、amusement=0）にだけは進む。
  // 社会項が 0 なら気づく対象がないため評価せず短絡する（乱数も消費しない）
  if (!attention.attended) {
    const socialResult = evaluateSocial({
      traits,
      state,
      venue,
      intimacy: social.intimacy,
      neighborMeanIntensity: social.neighborMeanIntensity,
      performerId: event.performerId,
      amusement: 0,
      coeff: coeff.soc,
    })
    if (socialResult.socialBoost <= 0) return shortCircuitReaction(context, 'notAttending')
    const expression = evaluateExpression(
      {
        traits,
        state,
        venue,
        featureVector: event.featureVector,
        amusement: 0,
        socialBoost: socialResult.socialBoost,
        contagionPart: socialResult.contagionPart,
        progress: context.progress,
        coeff: coeff.expr,
      },
      rng,
    )
    if (!expression.laughed) return shortCircuitReaction(context, 'notAttending')
    return {
      agentId: agent.id,
      eventId: event.id,
      understood: false,
      comprehensionConfidence: 0,
      appraisal: 0,
      amusement: 0,
      offense: 0,
      surprise: 0,
      empathy: 0,
      laughProbability: expression.laughProbability,
      laughed: true,
      laughIntensity: expression.laughIntensity,
      laughDuration: expression.laughDuration,
      reactionDelay: expression.reactionDelay,
      socialContagionContribution: expression.socialContagionContribution,
      primaryReason: 'socialContagion',
      secondaryReasons: ['notAttending'],
    }
  }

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
    eventType: event.eventType,
  })

  // Stage 7: 社会的影響（前 tick の表出のみ参照。A3）
  const socialResult = evaluateSocial({
    traits,
    state,
    venue,
    intimacy: social.intimacy,
    neighborMeanIntensity: social.neighborMeanIntensity,
    performerId: event.performerId,
    amusement: amusement.amusement,
    coeff: coeff.soc,
  })

  // Stage 8: 表出
  const expression = evaluateExpression(
    {
      traits,
      state,
      venue,
      featureVector: event.featureVector,
      amusement: amusement.amusement,
      socialBoost: socialResult.socialBoost,
      contagionPart: socialResult.contagionPart,
      progress: context.progress,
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
        offenseFloor: coeff.metric.offenseFloor,
      })

  // 4 つの区別: つられ笑い = laughed かつ社会項の寄与 > 0.5（simulation_model.md §4）
  const primaryReason = expression.laughed
    ? expression.socialContagionContribution > 0.5
      ? 'socialContagion'
      : 'amused'
    : (noLaughReason as string)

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
    primaryReason,
    secondaryReasons:
      expression.laughed &&
      isOffended(appraisal.offense, amusement.amusement, coeff.metric.offenseFloor)
        ? ['offended']
        : [],
  }
  if (noLaughReason !== undefined) reaction.noLaughReason = noLaughReason
  return reaction
}
