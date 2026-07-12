/**
 * 単発シミュレーションのトップレベル・オーケストレータ（S7）。
 * generate → engine → metrics を束ね、SimulationResult を返す。
 * S8（Monte Carlo）・S9（UI）はこの関数を単位として呼ぶ。
 *
 * プリセット解決（id → 実体）は呼び出し側（UI / preset レジストリ）の責務とし、
 * ここでは解決済みの AudiencePreset / VenuePreset を受け取る（DV11 の分離）。
 */
import { runEngine } from './engine/engine'
import { generateAudience } from './generate/generateAudience'
import { instantiateVenue } from './generate/instantiateVenue'
import { MODEL_VERSION, type ModelCoefficients } from './models/coefficients'
import type { AudiencePreset, Script, SimulationResult, VenuePreset } from './models/types'
import { assembleResult } from './metrics/assembleResult'

export interface RunSimulationInput {
  seed: number
  script: Script
  audiencePreset: AudiencePreset
  audienceSize: number
  venuePreset: VenuePreset
  coeff: ModelCoefficients
}

export function runSimulation(input: RunSimulationInput): SimulationResult {
  const { seed, script, audiencePreset, audienceSize, venuePreset, coeff } = input
  const venue = instantiateVenue(venuePreset)
  const agents = generateAudience({
    seed,
    preset: audiencePreset,
    size: audienceSize,
    performers: script.performers,
    venue: venue.traits,
  })
  const engineResult = runEngine({
    script,
    agents,
    venueTraits: venue.traits,
    venueState: venue.state,
    seed,
    coeff,
  })
  return assembleResult(engineResult, {
    seed,
    scriptId: script.id,
    events: script.events,
    agents,
    audiencePresetId: audiencePreset.id,
    venuePresetId: venuePreset.id,
    audienceSize,
    durationSeconds: script.durationSeconds,
    modelVersion: MODEL_VERSION,
    coeff,
  })
}
