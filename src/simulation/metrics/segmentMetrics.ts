/**
 * 観客適合（SegmentMetrics。docs/simulation_model.md §8）。
 *
 * 6 つのセグメント軸で観客を分割し、各セグメントで comprehensionRate /
 * expressedLaughRate / meanIntensity / disengagement と人数 n を算出する。
 * n<5 の「参考値」バッジ付けは UI 側（S11）で行う（ここでは n を併記するのみ）。
 *
 * 暫定定義（docs/deviations.md DV17）:
 * - comedyExposure / performerFamiliarity は母集団の三分位で low/mid/high に分割
 * - humorPreference / genrePreference は各 agent の支配的（argmax）キー
 * - disengagement は「終盤の非注意率 − 序盤の非注意率」（A11: 離脱でなく集中低下の
 *   観測プロキシ。engagement は現状 state 更新されないため反応ベースで近似）
 */
import type {
  AudienceAgent,
  AudienceReaction,
  ScriptEvent,
  SegmentAxis,
  SegmentMetrics,
} from '../models/types'
import { COMEDY_FORMATS, HUMOR_PREFERENCE_KEYS } from '../models/types'

/** 母集団の値から三分位境界を求め、value を 'low' | 'mid' | 'high' に分類する */
function tertileLabel(value: number, sorted: readonly number[]): string {
  if (sorted.length < 3) return 'all' // 分割不能なら単一セグメント
  const q1 = sorted[Math.floor(sorted.length / 3)] ?? 0
  const q2 = sorted[Math.floor((2 * sorted.length) / 3)] ?? 0
  if (value <= q1) return 'low'
  if (value <= q2) return 'mid'
  return 'high'
}

function argmax<T extends string>(keys: readonly T[], values: Record<T, number>): T {
  let bestKey = keys[0] as T
  let bestValue = -Infinity
  for (const key of keys) {
    if (values[key] > bestValue) {
      bestValue = values[key]
      bestKey = key
    }
  }
  return bestKey
}

/** agent の平均 performerFamiliarity（演者ごとの値の平均） */
function meanFamiliarity(agent: AudienceAgent): number {
  const values = Object.values(agent.traits.performerFamiliarity)
  if (values.length === 0) return 0
  return values.reduce((sum, v) => sum + v, 0) / values.length
}

function segmentKeyFor(
  axis: SegmentAxis,
  agent: AudienceAgent,
  sortedExposure: readonly number[],
  sortedFamiliarity: readonly number[],
): string {
  switch (axis) {
    case 'ageBand':
      return agent.traits.ageBand
    case 'gender':
      return agent.traits.gender
    case 'comedyExposure':
      return tertileLabel(agent.traits.comedyExposure, sortedExposure)
    case 'humorPreference':
      return argmax(HUMOR_PREFERENCE_KEYS, agent.traits.humorPreferences)
    case 'genrePreference':
      return argmax(COMEDY_FORMATS, agent.traits.genrePreferences)
    case 'performerFamiliarity':
      return tertileLabel(meanFamiliarity(agent), sortedFamiliarity)
  }
}

const AXES: readonly SegmentAxis[] = [
  'ageBand',
  'gender',
  'comedyExposure',
  'humorPreference',
  'genrePreference',
  'performerFamiliarity',
]

export function computeSegmentMetrics(
  agents: readonly AudienceAgent[],
  reactions: readonly AudienceReaction[],
  events: readonly ScriptEvent[],
): SegmentMetrics[] {
  if (agents.length === 0) return []

  const sortedExposure = agents.map((a) => a.traits.comedyExposure).sort((x, y) => x - y)
  const sortedFamiliarity = agents.map(meanFamiliarity).sort((x, y) => x - y)

  // 序盤 / 終盤 20% のイベント集合（disengagement 用）
  const orderedEvents = [...events].sort((a, b) => a.startTime - b.startTime)
  const windowSize = Math.max(1, Math.floor(orderedEvents.length * 0.2))
  const earlyEventIds = new Set(orderedEvents.slice(0, windowSize).map((e) => e.id))
  const lateEventIds = new Set(orderedEvents.slice(-windowSize).map((e) => e.id))

  const reactionsByAgent = new Map<string, AudienceReaction[]>()
  for (const reaction of reactions) {
    const list = reactionsByAgent.get(reaction.agentId)
    if (list === undefined) reactionsByAgent.set(reaction.agentId, [reaction])
    else list.push(reaction)
  }

  const result: SegmentMetrics[] = []

  for (const axis of AXES) {
    const groups = new Map<string, AudienceAgent[]>()
    for (const agent of agents) {
      const key = segmentKeyFor(axis, agent, sortedExposure, sortedFamiliarity)
      const list = groups.get(key)
      if (list === undefined) groups.set(key, [agent])
      else list.push(agent)
    }

    // セグメントキーは辞書順で安定化（決定性）
    for (const segmentKey of [...groups.keys()].sort()) {
      const segAgents = groups.get(segmentKey) ?? []
      const segReactions = segAgents.flatMap((a) => reactionsByAgent.get(a.id) ?? [])
      const laughers = segReactions.filter((r) => r.laughed)

      const denom = segReactions.length
      const comprehensionRate =
        denom > 0 ? segReactions.filter((r) => r.understood).length / denom : null
      const expressedLaughRate = denom > 0 ? laughers.length / denom : null
      const meanIntensity =
        laughers.length > 0
          ? laughers.reduce((sum, r) => sum + r.laughIntensity, 0) / laughers.length
          : null

      // disengagement: 終盤の非注意率 − 序盤の非注意率（A11 の集中低下プロキシ）
      const notAttendFraction = (eventIds: ReadonlySet<string>): number | null => {
        const window = segReactions.filter((r) => eventIds.has(r.eventId))
        if (window.length === 0) return null
        const notAttending = window.filter(
          (r) => r.noLaughReason === 'notAttending' || r.secondaryReasons.includes('notAttending'),
        ).length
        return notAttending / window.length
      }
      const early = notAttendFraction(earlyEventIds)
      const late = notAttendFraction(lateEventIds)
      const disengagement = early !== null && late !== null ? late - early : null

      result.push({
        axis,
        segmentKey,
        n: segAgents.length,
        comprehensionRate,
        expressedLaughRate,
        meanIntensity,
        disengagement,
      })
    }
  }

  return result
}
