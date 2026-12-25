/**
 * 1.2.0（DV48）の画面まわり：
 * - 観客モデル「従来の 8 段階：M-1 の係数」（m1LengthCoefficients + 回ごとの判定線）
 * - 群衆モデルの実行で eventLaughed（share ≥ detectFraction）が付く
 */
import { describe, expect, it } from 'vitest'
import { configReducer, type ConfigState } from '../app/store/configStore'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { validateSimulationConfig } from '../schemas'
import { audienceModelOf, crowdRoundOf, withAudienceModel, withCrowdRound } from '../simulation/crowd/audienceModel'
import { defaultCoefficients } from '../simulation/models/coefficients'
import {
  M1_LAUGH_LINE_BY_ROUND,
  m1CrowdCoefficients,
  m1LaughLineCoefficientsFor,
  m1LengthCoefficients,
} from '../simulation/models/coefficientsM1'
import { resolveCoefficients } from '../simulation/playback'
import { findAudienceTypePreset } from '../simulation/presets/audiencePresets'
import { SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'
import { findVenuePreset } from '../simulation/presets/venuePresets'
import { runSimulation } from '../simulation/runSimulation'

function initial(): ConfigState {
  return { config: makeDefaultConfig() }
}

describe('観客モデル「従来の 8 段階：M-1 の係数」（1.2.0、DV48）', () => {
  it('選ぶと M-1 の係数一式（準々決勝の線）になり、検証を通る', () => {
    const s = configReducer(initial(), { type: 'setAudienceModel', choice: 'legacyM1' })
    expect(audienceModelOf(s.config.coefficientsOverride)).toBe('legacyM1')
    expect(crowdRoundOf(s.config.coefficientsOverride)).toBe('qf')
    expect(validateSimulationConfig(s.config).ok).toBe(true)
    const c = resolveCoefficients(s.config)
    expect(c.crowd).toBeUndefined()
    expect(c.comp.comprehensibilityWeight).toBe(m1LengthCoefficients.comp.comprehensibilityWeight)
    expect(c.metric.eventLaughThreshold).toBe(M1_LAUGH_LINE_BY_ROUND.qf)
  })

  it('回を選ぶと判定線だけが変わる', () => {
    let s = configReducer(initial(), { type: 'setAudienceModel', choice: 'legacyM1' })
    s = configReducer(s, { type: 'setCrowdRound', round: 'r1' })
    expect(crowdRoundOf(s.config.coefficientsOverride)).toBe('r1')
    const c = resolveCoefficients(s.config)
    expect(c.metric.eventLaughThreshold).toBe(0.48)
    expect(c.expr).toEqual(m1LengthCoefficients.expr)
    expect(audienceModelOf(s.config.coefficientsOverride)).toBe('legacyM1')
  })

  it('既定の 8 段階に戻すと上書きが消え、群衆モデルに移ると M-1 の一式は残らない', () => {
    let s = configReducer(initial(), { type: 'setAudienceModel', choice: 'legacyM1' })
    s = configReducer(s, { type: 'setAudienceModel', choice: 'legacy' })
    expect(s.config.coefficientsOverride).toBeUndefined()
    const toCrowd = withAudienceModel(m1LaughLineCoefficientsFor('r3'), 'claude')
    expect(toCrowd?.crowd?.inputMode).toBe('claude')
    expect(toCrowd?.metric).toBeUndefined()
    expect(toCrowd?.comp).toBeUndefined()
  })

  it('既定の 8 段階や群衆モデルには、回の判定線を入れない', () => {
    expect(withCrowdRound(undefined, 'r1')).toBeUndefined()
    expect(audienceModelOf({ metric: { ...defaultCoefficients.metric, eventLaughThreshold: 0.46 } })).toBe('legacy')
  })
})

describe('群衆モデルの eventLaughed（1.2.0、DV48）', () => {
  it('群衆モデルの実行では、share ≥ detectFraction で eventLaughed が付く', () => {
    const aud = findAudienceTypePreset('aud_general_theater')!
    const ven = findVenuePreset('ven_contest_prelim')!
    const coeff = m1CrowdCoefficients('text', 'qf')
    const r = runSimulation({
      seed: 7,
      script: SCRIPT_PRESET_RUSUBAN.script,
      audienceTypePreset: aud,
      audienceRegionPreset: null,
      audienceSize: 180,
      venuePreset: ven,
      coeff,
    })
    for (const m of r.eventMetrics) {
      expect(m.eventLaughed).toBe((m.expressedLaughRate ?? 0) >= coeff.crowd!.detectFraction)
    }
  })

  it('既定の係数（線も群衆も無い）では eventLaughed は出ない', () => {
    const r = runSimulation({
      seed: 7,
      script: SCRIPT_PRESET_RUSUBAN.script,
      audienceTypePreset: findAudienceTypePreset('aud_general_theater')!,
      audienceRegionPreset: null,
      audienceSize: 60,
      venuePreset: findVenuePreset('ven_contest_prelim')!,
      coeff: defaultCoefficients,
    })
    expect(r.eventMetrics.every((m) => m.eventLaughed === undefined)).toBe(true)
  })
})
