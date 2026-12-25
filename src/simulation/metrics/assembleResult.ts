/**
 * SimulationResult の組立て（docs/domain_model.md §5）。
 * engine の出力と三層 metrics を束ね、実行条件ダイジェスト（modelVersion・
 * coefficientsHash 含む）を付与する（docs/simulation_model.md §9 規約）。
 */
import type { EngineRunResult } from '../engine/engine'
import type { ModelCoefficients } from '../models/coefficients'
import type {
  ScriptEvent,
  SimulationConfigDigest,
  SimulationResult,
} from '../models/types'
import type { AudienceAgent } from '../models/types'
import { computeEventMetrics } from './eventMetrics'
import { computeScriptMetrics } from './scriptMetrics'
import { computeSegmentMetrics } from './segmentMetrics'

/**
 * 係数の決定的ハッシュ（FNV-1a 32bit の 16 進表記）。
 * 同一係数 → 同一ハッシュ。result に記録し、Results 画面の整合表示に使う。
 */
export function hashCoefficients(coeff: ModelCoefficients): string {
  const json = JSON.stringify(coeff)
  let hash = 0x811c9dc5
  for (let i = 0; i < json.length; i++) {
    hash ^= json.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

export interface AssembleResultContext {
  seed: number
  scriptId: string
  events: readonly ScriptEvent[]
  agents: readonly AudienceAgent[]
  audienceTypePresetId: string
  audienceRegionPresetId: string | null
  venuePresetId: string
  audienceSize: number
  durationSeconds: number
  modelVersion: string
  coeff: ModelCoefficients
}

export function assembleResult(
  engineResult: EngineRunResult,
  context: AssembleResultContext,
): SimulationResult {
  const config: SimulationConfigDigest = {
    seed: context.seed,
    scriptId: context.scriptId,
    audienceTypePresetId: context.audienceTypePresetId,
    audienceRegionPresetId: context.audienceRegionPresetId,
    venuePresetId: context.venuePresetId,
    audienceSize: context.audienceSize,
    coefficientsHash: hashCoefficients(context.coeff),
  }

  const eventMetrics = computeEventMetrics(
    context.events,
    engineResult.reactions,
    context.audienceSize,
    context.coeff.metric.amusedThreshold,
    context.coeff.metric.eventLaughThreshold,
    context.coeff.crowd?.detectFraction,
  )
  const scriptMetrics = computeScriptMetrics({
    events: context.events,
    reactions: engineResult.reactions,
    timeline: engineResult.timeline,
    stateCurves: engineResult.stateCurves,
    callbackCounterfactuals: engineResult.callbackCounterfactuals,
    tickSeconds: context.coeff.time.tickSeconds,
    durationSeconds: context.durationSeconds,
    laughThresholdFraction: context.coeff.metric.laughThresholdFraction,
  })
  const segmentMetrics = computeSegmentMetrics(
    context.agents,
    engineResult.reactions,
    context.events,
  )

  return {
    schemaVersion: 1,
    modelVersion: context.modelVersion,
    config,
    reactions: engineResult.reactions,
    timeline: engineResult.timeline,
    eventMetrics,
    scriptMetrics,
    segmentMetrics,
    performerTrace: engineResult.performerTrace,
    warnings: engineResult.warnings,
  }
}
