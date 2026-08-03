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
import type {
  AudienceAgent,
  AudiencePreset,
  RegionPreset,
  Script,
  SimulationResult,
  VenuePreset,
} from './models/types'
import { assembleResult } from './metrics/assembleResult'
import { composeAudienceParams } from './presets/composeAudience'
import { scriptLanguageOf } from './presets/scriptLanguage'

export interface RunSimulationInput {
  seed: number
  script: Script
  /** 観客タイプ（絶対分布を持つ側。docs/deviations.md DV38） */
  audienceTypePreset: AudiencePreset
  /** 国・言語圏（差分を持つ側）。null は「国を指定しない」 */
  audienceRegionPreset: RegionPreset | null
  audienceSize: number
  venuePreset: VenuePreset
  coeff: ModelCoefficients
}

/** 結果に加えて生成した agents（座席・traits）も返す（S10 Simulation 画面の再生に使用）。 */
export interface RunSimulationOutput {
  result: SimulationResult
  agents: AudienceAgent[]
}

/**
 * generate → engine → metrics を実行し、result と agents の両方を返す内部関数。
 * runSimulation は result のみを返す薄いラッパ、buildPlaybackModel（playback.ts）は
 * 座席・traits が要るため本関数を使う。
 */
export function runSimulationInternal(input: RunSimulationInput): RunSimulationOutput {
  const { seed, script, audienceTypePreset, audienceRegionPreset, audienceSize, venuePreset, coeff } =
    input
  // 2 軸の合成はここ 1 か所で行う。Worker 経路も非 Worker 経路も
  // resolveBuildInput → 本関数を通るため、経路で合成結果が食い違わない（I2 の前提）。
  const audiencePreset: AudiencePreset = {
    ...audienceTypePreset,
    paramDistributions: composeAudienceParams(
      audienceTypePreset.paramDistributions,
      audienceRegionPreset,
      // subculture は「この台本が前提とする言語文化への親しみ」なので台本の言語で引く（DV39）
      scriptLanguageOf(script),
    ),
  }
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
  const result = assembleResult(engineResult, {
    seed,
    scriptId: script.id,
    events: script.events,
    agents,
    audienceTypePresetId: audienceTypePreset.id,
    audienceRegionPresetId: audienceRegionPreset?.id ?? null,
    venuePresetId: venuePreset.id,
    audienceSize,
    durationSeconds: script.durationSeconds,
    modelVersion: MODEL_VERSION,
    coeff,
  })
  return { result, agents }
}

export function runSimulation(input: RunSimulationInput): SimulationResult {
  return runSimulationInternal(input).result
}
