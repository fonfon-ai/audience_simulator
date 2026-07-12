/**
 * 台本構成（ScriptMetrics。docs/simulation_model.md §8）。
 *
 * 会場笑い量カーブ（timeline.roomLaughterLevel）と閾値 roomLaughThreshold を軸に、
 * 台本全体の構成指標を算出する。未規定な指標の暫定定義は docs/deviations.md DV17。
 * callbackLift は engine のインライン反実仮想（callbackCounterfactuals、DV14）を集計する。
 */
import type {
  AudienceReaction,
  ScriptEvent,
  ScriptMetrics,
  TimelinePoint,
} from '../models/types'
import type { CallbackCounterfactual, StateCurvePoint } from '../engine/engine'

const JOKE_TYPES = new Set(['joke', 'tsukkomi', 'callback', 'reveal', 'escalation', 'actOut'])
const SETUP_TYPES = new Set(['setup', 'premise', 'exposition'])

export interface ScriptMetricsInput {
  events: readonly ScriptEvent[]
  reactions: readonly AudienceReaction[]
  timeline: readonly TimelinePoint[]
  stateCurves: readonly StateCurvePoint[]
  callbackCounterfactuals: readonly CallbackCounterfactual[]
  tickSeconds: number
  durationSeconds: number
  roomLaughThreshold: number
}

/** 閾値超えの連続 run のうち最長の長さ（tick 数）を返す */
function longestRun(above: readonly boolean[], want: boolean): number {
  let best = 0
  let current = 0
  for (const value of above) {
    if (value === want) {
      current++
      if (current > best) best = current
    } else {
      current = 0
    }
  }
  return best
}

function mean(values: readonly number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, v) => sum + v, 0) / values.length
}

function stddev(values: readonly number[]): number {
  if (values.length === 0) return 0
  const m = mean(values)
  return Math.sqrt(mean(values.map((v) => (v - m) ** 2)))
}

export function computeScriptMetrics(input: ScriptMetricsInput): ScriptMetrics {
  const {
    events,
    reactions,
    timeline,
    stateCurves,
    callbackCounterfactuals,
    tickSeconds,
    durationSeconds,
    roomLaughThreshold,
  } = input

  const levels = timeline.map((point) => point.roomLaughterLevel)
  const aboveFlags = levels.map((level) => level > roomLaughThreshold)

  // timeToFirstLaugh
  const firstAboveIndex = aboveFlags.indexOf(true)
  const timeToFirstLaugh =
    firstAboveIndex >= 0 ? (timeline[firstAboveIndex]?.time ?? null) : null

  // laughDensity（閾値超え時間比率）
  const laughDensity =
    timeline.length > 0 ? aboveFlags.filter(Boolean).length / timeline.length : null

  // maximumLaughPeak
  let peakValue = 0
  let peakIndex = -1
  levels.forEach((level, i) => {
    if (level > peakValue) {
      peakValue = level
      peakIndex = i
    }
  })
  const maximumLaughPeak =
    peakIndex >= 0 ? { value: peakValue, time: timeline[peakIndex]?.time ?? 0 } : null

  // sustainedLaughterDuration（閾値超えの最長連続時間）
  const sustainedLaughterDuration = longestRun(aboveFlags, true) * tickSeconds

  // longestDrySpell（閾値未満の最長連続区間）
  let longestDrySpell: ScriptMetrics['longestDrySpell'] = null
  if (timeline.length > 0) {
    let bestLen = 0
    let bestStartIdx = 0
    let curLen = 0
    let curStartIdx = 0
    aboveFlags.forEach((above, i) => {
      if (!above) {
        if (curLen === 0) curStartIdx = i
        curLen++
        if (curLen > bestLen) {
          bestLen = curLen
          bestStartIdx = curStartIdx
        }
      } else {
        curLen = 0
      }
    })
    if (bestLen > 0) {
      const start = timeline[bestStartIdx]?.time ?? 0
      longestDrySpell = {
        durationSeconds: bestLen * tickSeconds,
        start,
        end: start + bestLen * tickSeconds,
      }
    }
  }

  // setupEfficiency: setup 系総時間に対する後続 joke 群の amusement 総量
  const setupDuration = events
    .filter((e) => SETUP_TYPES.has(e.eventType))
    .reduce((sum, e) => sum + e.duration, 0)
  const jokeEventIds = new Set(events.filter((e) => JOKE_TYPES.has(e.eventType)).map((e) => e.id))
  const jokeAmusementSum = reactions
    .filter((r) => jokeEventIds.has(r.eventId))
    .reduce((sum, r) => sum + r.amusement, 0)
  const setupEfficiency = setupDuration > 0 ? jokeAmusementSum / setupDuration : null

  // callbackLift: 反実仮想（withCallback − withoutCallback）の平均
  const callbackLift =
    callbackCounterfactuals.length > 0
      ? mean(callbackCounterfactuals.map((c) => c.amusementWithCallback - c.amusementWithoutCallback))
      : null

  // escalationStrength: escalation イベント列での平均 laughIntensity の勾配
  const escalationEvents = events
    .filter((e) => e.eventType === 'escalation')
    .sort((a, b) => a.startTime - b.startTime)
  let escalationStrength: number | null = null
  if (escalationEvents.length >= 2) {
    const intensityByEvent = new Map<string, number[]>()
    for (const r of reactions) {
      const list = intensityByEvent.get(r.eventId)
      if (list === undefined) intensityByEvent.set(r.eventId, [r.laughIntensity])
      else list.push(r.laughIntensity)
    }
    const means = escalationEvents.map((e) => mean(intensityByEvent.get(e.id) ?? []))
    const first = means[0] ?? 0
    const last = means[means.length - 1] ?? 0
    escalationStrength = (last - first) / (escalationEvents.length - 1)
  }

  // pacingVariation: laugh カーブの分散指標（標準偏差）
  const pacingVariation = timeline.length > 0 ? stddev(levels) : null

  // 平均 state 時系列
  const cognitiveLoadCurve = stateCurves.map((p) => p.meanComprehensionLoad)
  const audienceFatigueCurve = stateCurves.map((p) => p.meanFatigue)

  // endingLift: 終盤 20% の平均笑い量 ÷ 全体平均
  let endingLift: number | null = null
  if (timeline.length > 0) {
    const overallMean = mean(levels)
    if (overallMean > 0) {
      const endingStartTime = durationSeconds * 0.8
      const endingLevels = timeline
        .filter((point) => point.time >= endingStartTime)
        .map((point) => point.roomLaughterLevel)
      endingLift = endingLevels.length > 0 ? mean(endingLevels) / overallMean : null
    }
  }

  return {
    timeToFirstLaugh,
    laughDensity,
    maximumLaughPeak,
    sustainedLaughterDuration,
    longestDrySpell,
    setupEfficiency,
    callbackLift,
    escalationStrength,
    pacingVariation,
    cognitiveLoadCurve,
    audienceFatigueCurve,
    endingLift,
  }
}
