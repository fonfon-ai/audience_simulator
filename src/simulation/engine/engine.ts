/**
 * tick ループ（docs/simulation_model.md §1、implementation_plan.md §2）。
 *
 * このモジュールは **式を持たない**。pipeline / generate の関数の合成と
 * スケジュール・トレースの管理のみを行う（UGS の単一 engine 方式からの
 * 意図的変更。docs/ugs_analysis.md §3-3）。
 *
 * 時間モデル:
 * - 離散 tick（coeff.time.tickSeconds）。各 tick で「開始する ScriptEvent」を検出し、
 *   開始 tick に反応パイプラインを 1 回評価する（A2）
 * - 同時刻イベントは同 tick で評価。評価順は (startTime, id) の辞書順で固定（I9）
 * - 社会項は前 tick 終了時点の表出・会場状態のみを参照する（A3 アンチカスケード）
 * - 台本終了後、afterglowSeconds の余韻 tick を回して減衰を収める
 * - 演者フィードバックは各イベント**終了時**に更新し、以降のイベントの delivery に
 *   ±maxDeliveryShift の範囲で乗る（§7、I8）
 *
 * 決定性（I2）: 乱数は agent 別ストリームと performer ストリームのみ。
 * traits は run 開始時に deepFreeze する（I10）。
 * 入力の agents / venueState は run 中に engine が更新する（呼び出し側は
 * run ごとに生成し直すこと）。
 */
import { deepFreeze } from '../../utils/freeze'
import { seatColumns } from '../generate/generateAudience'
import type { ModelCoefficients } from '../models/coefficients'
import type {
  AudienceAgent,
  AudienceReaction,
  PerformerState,
  Script,
  ScriptEvent,
  TimelinePoint,
  VenueState,
  VenueTraits,
  RunWarningCode,
} from '../models/types'
import { applyCrowdDecision, crowdEventShare, prepareCrowdRun } from '../crowd/crowdModel'
import { amusementWithoutCallback } from '../pipeline/counterfactual'
import { evaluateReaction } from '../pipeline/evaluateReaction'
import {
  applyPerformerAdjustment,
  createInitialPerformerState,
  updatePerformerState,
} from '../pipeline/performerFeedback'
import { evaluateSocial } from '../pipeline/social'
import { applyEventStateUpdate, applyFlopTrustLoss, applyTickDecay } from '../pipeline/stateUpdate'
import { tickVenueState } from '../pipeline/venueUpdate'
import { createRng, RNG_STREAMS } from '../rng/rng'
import { aggregateLaughs, pruneSchedules, type LaughSchedule } from './laughSchedule'

export interface EngineInput {
  script: Script
  /** generateAudience の出力。engine が state を更新し traits を凍結する */
  agents: AudienceAgent[]
  venueTraits: VenueTraits
  /** instantiateVenue の出力（engine が更新する） */
  venueState: VenueState
  seed: number
  coeff: ModelCoefficients
}

/** イベントごとの会場反応（S7 の EventMetrics の基礎値） */
export interface EventOutcome {
  eventId: string
  /** 分母 0（観客 0 人）は null（R3 の null 規約） */
  expressedLaughRate: number | null
}

/** callbackLift 用の反実仮想（DV14: イベント評価時のインライン二重評価） */
export interface CallbackCounterfactual {
  eventId: string
  agentId: string
  amusementWithCallback: number
  amusementWithoutCallback: number
}

/** tick ごとの平均 agent state（ScriptMetrics の cognitiveLoad/fatigue カーブ用） */
export interface StateCurvePoint {
  meanComprehensionLoad: number
  meanFatigue: number
}

export interface EngineRunResult {
  reactions: AudienceReaction[]
  timeline: TimelinePoint[]
  /** timeline と同じ長さ・同じ順序の平均 agent state 系列 */
  stateCurves: StateCurvePoint[]
  /** tick ごとの演者状態のスナップショット */
  performerTrace: PerformerState[][]
  eventOutcomes: EventOutcome[]
  callbackCounterfactuals: CallbackCounterfactual[]
  finalVenueState: VenueState
  warnings: RunWarningCode[]
}

interface PendingEventEnd {
  event: ScriptEvent
  endTime: number
  expressedLaughRate: number | null
}

export function runEngine(input: EngineInput): EngineRunResult {
  const { script, agents, venueTraits, seed, coeff } = input
  const tickSeconds = coeff.time.tickSeconds
  const size = agents.length

  const warnings: RunWarningCode[] = []
  // 文言ではなくコードを積む（表示は UI 層。DV31）
  if (size === 0) warnings.push('emptyAudience')

  // I10: traits は run 中に不変（凍結して検証可能にする）
  for (const agent of agents) deepFreeze(agent.traits)

  // 乱数ストリーム（agent 別 + performer）
  const agentRngs = agents.map((agent) => createRng(seed, RNG_STREAMS.agent(agent.id)))
  const performerRng = createRng(seed, RNG_STREAMS.performer)
  // 群衆エンジン（1.0.0、DV46）。crowd 係数があるときだけ、笑うかどうかを群衆の閾値で決める
  const crowdRun =
    coeff.crowd !== undefined
      ? prepareCrowdRun(script, agents, coeff.crowd, createRng(seed, RNG_STREAMS.crowd))
      : null

  // 評価順は (startTime, id) 辞書順で固定（I9。入力順序に依存しない）
  const events = [...script.events].sort(
    (a, b) => a.startTime - b.startTime || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  )

  const cols = seatColumns(venueTraits.capacity)
  const rowCount = Math.max(1, Math.ceil(venueTraits.capacity / cols))
  const agentIndexById = new Map(agents.map((agent, index) => [agent.id, index]))

  const performerStates = new Map<string, PerformerState>(
    script.performers.map((performer) => [performer.id, createInitialPerformerState(performer.id)]),
  )
  const performerScores = new Map<string, number[]>(
    script.performers.map((performer) => [performer.id, []]),
  )

  let venueState: VenueState = { ...input.venueState }
  let schedules: LaughSchedule[] = []
  let prevAgentIntensity = new Array<number>(size).fill(0)

  const reactions: AudienceReaction[] = []
  const timeline: TimelinePoint[] = []
  const stateCurves: StateCurvePoint[] = []
  const performerTrace: PerformerState[][] = []
  const eventOutcomes: EventOutcome[] = []
  const callbackCounterfactuals: CallbackCounterfactual[] = []
  const pendingEnds: PendingEventEnd[] = []

  const totalSeconds = script.durationSeconds + coeff.time.afterglowSeconds
  const totalTicks = Math.ceil(totalSeconds / tickSeconds)
  let nextEventIndex = 0

  for (let tick = 0; tick < totalTicks; tick++) {
    const time = tick * tickSeconds
    let tensionBuildSum = 0

    // 1) この tick に開始するイベントを評価（前 tick の表出・会場状態を参照）
    while (nextEventIndex < events.length) {
      const original = events[nextEventIndex]
      if (original === undefined || original.startTime >= time + tickSeconds) break
      nextEventIndex++

      // 演者フィードバックの delivery 補正（silence は原値。I8）
      const performerState =
        original.performerId !== null ? performerStates.get(original.performerId) : undefined
      const event: ScriptEvent =
        performerState !== undefined
          ? {
              ...original,
              delivery: applyPerformerAdjustment(
                original.delivery,
                performerState,
                coeff.performer,
                performerRng,
              ),
            }
          : original

      const crowdShare = crowdRun !== null ? crowdEventShare(crowdRun, event.id) : null
      let laughs = 0
      agents.forEach((agent, index) => {
        const neighborValues = agent.socialNeighbors.map(
          (id) => prevAgentIntensity[agentIndexById.get(id) ?? -1] ?? 0,
        )
        const neighborMeanIntensity =
          neighborValues.length > 0
            ? neighborValues.reduce((sum, value) => sum + value, 0) / neighborValues.length
            : 0
        const rng = agentRngs[index]
        if (rng === undefined) throw new Error('unreachable: agent rng missing')

        const staged = evaluateReaction(
          {
            agent,
            event,
            format: script.format,
            venue: venueState,
            rowCount,
            social: { intimacy: venueTraits.intimacy, neighborMeanIntensity },
            progress: script.durationSeconds > 0 ? event.startTime / script.durationSeconds : 0,
            coeff,
          },
          rng,
        )
        const reaction =
          crowdRun !== null && crowdShare !== null
            ? applyCrowdDecision(
                staged,
                crowdShare.share,
                crowdRun.quantiles[index] ?? 0.5,
                coeff.expr.durationBase,
              )
            : staged
        reactions.push(reaction)
        if (reaction.laughed) laughs++

        // DV14: callback はインライン二重評価（状態更新前・rng 非消費）
        if (event.eventType === 'callback') {
          callbackCounterfactuals.push({
            eventId: event.id,
            agentId: agent.id,
            amusementWithCallback: reaction.amusement,
            amusementWithoutCallback: amusementWithoutCallback({
              traits: agent.traits,
              state: agent.state,
              event,
              reaction,
              coeff,
            }),
          })
        }

        // Stage 10: 個人状態更新（roomInfluence 用の社会項は純関数で再計算）
        const social = evaluateSocial({
          traits: agent.traits,
          state: agent.state,
          venue: venueState,
          intimacy: venueTraits.intimacy,
          neighborMeanIntensity,
          performerId: event.performerId,
          amusement: reaction.amusement,
          coeff: coeff.soc,
        })
        applyEventStateUpdate({
          state: agent.state,
          traits: agent.traits,
          event,
          reaction,
          socialBoost: social.socialBoost,
          tick,
          coeff: coeff.state,
        })

        // 表出スケジュール登録（design_review.md R2）
        if (reaction.laughed) {
          schedules.push({
            agentIndex: index,
            start: event.startTime + reaction.reactionDelay,
            duration: reaction.laughDuration,
            intensity: reaction.laughIntensity,
          })
        }
      })

      const expressedLaughRate = size > 0 ? laughs / size : null
      eventOutcomes.push({ eventId: event.id, expressedLaughRate })
      tensionBuildSum += event.featureVector.tensionBuild
      pendingEnds.push({ event, endTime: event.startTime + event.duration, expressedLaughRate })
    }

    // 2) イベント終了処理: 演者フィードバック更新・スベり時の trust 微減
    for (let i = pendingEnds.length - 1; i >= 0; i--) {
      const pending = pendingEnds[i]
      if (pending === undefined || pending.endTime > time) continue
      pendingEnds.splice(i, 1)
      const { event, expressedLaughRate } = pending
      if (event.performerId === null || expressedLaughRate === null) continue

      const scores = performerScores.get(event.performerId)
      const state = performerStates.get(event.performerId)
      if (scores === undefined || state === undefined) continue
      scores.push(expressedLaughRate)
      if (scores.length > coeff.performer.feedbackWindow) scores.shift()
      updatePerformerState(state, scores, coeff.performer)

      // スベり（会場全体が低反応）に立ち会った観客の trust 微減
      if (expressedLaughRate <= coeff.performer.flopThreshold) {
        for (const agent of agents) {
          applyFlopTrustLoss(agent.state, event.performerId, coeff.state)
        }
      }
    }

    // 3) この tick に「実際に鳴っている笑い」を集計
    schedules = pruneSchedules(schedules, time)
    const laughs = aggregateLaughs(schedules, time, size)

    // 4) 会場状態更新（Stage 9）
    const meanAgentAttention =
      size > 0
        ? agents.reduce((sum, agent) => sum + agent.state.attention, 0) / size
        : venueState.collectiveAttention
    venueState = tickVenueState({
      state: venueState,
      traits: venueTraits,
      currentLaughLevel: laughs.currentLaughLevel,
      laughersFraction: laughs.laughersFraction,
      meanAgentAttention,
      tensionBuildSum,
      tickSeconds,
      coeff: coeff.venue,
      saturationBias: coeff.soc.saturationBias,
    })

    // 5) 個人状態の tick 減衰（Stage 10）
    for (const agent of agents) {
      applyTickDecay({
        state: agent.state,
        recentLaughterLevel: venueState.recentLaughterLevel,
        tickSeconds,
        coeff: coeff.state,
      })
    }

    // 6) トレース記録（tick 減衰後の状態）
    timeline.push({
      tick,
      time,
      roomLaughterLevel: laughs.currentLaughLevel,
      laughersFraction: laughs.laughersFraction,
      roomWarmth: venueState.roomWarmth,
      collectiveAttention: venueState.collectiveAttention,
      collectiveTension: venueState.collectiveTension,
      roomFatigue: venueState.roomFatigue,
    })
    if (size > 0) {
      let loadSum = 0
      let fatigueSum = 0
      for (const agent of agents) {
        loadSum += agent.state.comprehensionLoad
        fatigueSum += agent.state.fatigue
      }
      stateCurves.push({ meanComprehensionLoad: loadSum / size, meanFatigue: fatigueSum / size })
    } else {
      stateCurves.push({ meanComprehensionLoad: 0, meanFatigue: 0 })
    }
    performerTrace.push(
      script.performers.map((performer) => {
        const state = performerStates.get(performer.id)
        if (state === undefined) throw new Error('unreachable: performer state missing')
        // スナップショットコピー（以後の更新の影響を受けない）
        return {
          performerId: state.performerId,
          confidence: state.confidence,
          timingStability: state.timingStability,
          tempoAdjustment: state.tempoAdjustment,
          improvisationTendency: state.improvisationTendency,
          stress: state.stress,
          momentum: state.momentum,
        }
      }),
    )

    prevAgentIntensity = laughs.agentIntensity
  }

  return {
    reactions,
    timeline,
    stateCurves,
    performerTrace,
    eventOutcomes,
    callbackCounterfactuals,
    finalVenueState: venueState,
    warnings,
  }
}
