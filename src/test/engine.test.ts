import { describe, expect, it } from 'vitest'
import { runEngine, type EngineInput } from '../simulation/engine/engine'
import { aggregateLaughs, intensityAt } from '../simulation/engine/laughSchedule'
import { generateAudience } from '../simulation/generate/generateAudience'
import { instantiateVenue } from '../simulation/generate/instantiateVenue'
import { defaultCoefficients, type ModelCoefficients } from '../simulation/models/coefficients'
import type { AudienceAgent } from '../simulation/models/types'
import { evaluateReaction } from '../simulation/pipeline/evaluateReaction'
import {
  applyPerformerAdjustment,
  createInitialPerformerState,
  updatePerformerState,
} from '../simulation/pipeline/performerFeedback'
import { evaluateSocial } from '../simulation/pipeline/social'
import { findAudiencePreset } from '../simulation/presets/audiencePresets'
import { SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'
import { findVenuePreset } from '../simulation/presets/venuePresets'
import { scriptSchema } from '../schemas'
import { createRng, RNG_STREAMS } from '../simulation/rng/rng'
import {
  makeAgent,
  makeEvent,
  makeState,
  makeTraits,
  makeVenueState,
} from './helpers/pipelineFixtures'

const C = defaultCoefficients

/** 標準構成（一般劇場客 × 大ホール × サンプル台本）の EngineInput を組み立てる */
function makeEngineInput(overrides: {
  seed?: number
  size?: number
  coeff?: ModelCoefficients
  mutateAgents?: (agents: AudienceAgent[]) => void
} = {}): EngineInput {
  const audiencePreset = findAudiencePreset('aud_general_theater')
  const venuePreset = findVenuePreset('ven_large_hall')
  if (!audiencePreset || !venuePreset) throw new Error('preset missing')
  const venue = instantiateVenue(venuePreset)
  const seed = overrides.seed ?? 42
  const script = SCRIPT_PRESET_RUSUBAN.script
  const agents = generateAudience({
    seed,
    preset: audiencePreset,
    size: overrides.size ?? 80,
    performers: script.performers,
    venue: venue.traits,
  })
  overrides.mutateAgents?.(agents)
  return {
    script,
    agents,
    venueTraits: venue.traits,
    venueState: venue.state,
    seed,
    coeff: overrides.coeff ?? C,
  }
}

// ---------------------------------------------------------------------------
// Stage 7（social）単体
// ---------------------------------------------------------------------------

describe('Stage 7: social（アンチカスケード）', () => {
  const baseInput = {
    traits: makeTraits({ conformity: 1 }),
    state: makeState({ performerTrust: { prf_a: 1 } }),
    venue: makeVenueState({ recentLaughterLevel: 1, socialPermissionToLaugh: 1 }),
    intimacy: 1,
    neighborMeanIntensity: 1,
    performerId: 'prf_a',
    amusement: 0,
    coeff: C.soc,
  }

  it('社会項は contagionCeiling を超えない（全項最大でも）', () => {
    const result = evaluateSocial(baseInput)
    expect(result.localTerm + result.globalTerm + result.trustTerm).toBeGreaterThan(
      C.soc.contagionCeiling,
    )
    expect(result.socialBoost).toBe(C.soc.contagionCeiling)
  })

  it('soc 係数 0 なら社会項は 0（I5 の前提）', () => {
    const result = evaluateSocial({
      ...baseInput,
      coeff: { ...C.soc, localWeight: 0, globalWeight: 0, trustWeight: 0 },
    })
    expect(result.socialBoost).toBe(0)
    expect(result.contagionPart).toBe(0)
  })

  it('つられ笑いの強度上限は本人の amusement に依存する', () => {
    const bored = evaluateSocial({ ...baseInput, amusement: 0 })
    const amused = evaluateSocial({ ...baseInput, amusement: 0.8 })
    // amusement=0 の強度寄与は base(0.3) まで、amusement が高いほど上限が上がる
    expect(bored.contagionPart).toBeLessThanOrEqual(C.soc.contagionIntensityBase)
    expect(amused.contagionPart).toBeGreaterThanOrEqual(bored.contagionPart)
  })

  it('会場項は飽和する（笑い量 2 倍 → 影響 2 倍にならない）', () => {
    const half = evaluateSocial({
      ...baseInput,
      venue: makeVenueState({ recentLaughterLevel: 0.5, socialPermissionToLaugh: 1 }),
      neighborMeanIntensity: 0,
      performerId: null,
      coeff: { ...C.soc, contagionCeiling: 10 }, // ceiling の影響を外して項単体を見る
    })
    const full = evaluateSocial({
      ...baseInput,
      venue: makeVenueState({ recentLaughterLevel: 1, socialPermissionToLaugh: 1 }),
      neighborMeanIntensity: 0,
      performerId: null,
      coeff: { ...C.soc, contagionCeiling: 10 },
    })
    expect(full.globalTerm).toBeLessThan(half.globalTerm * 2)
  })

  it('受動的伝播（R1）: 注意していない観客も周囲の爆笑でつられ笑いし得る', () => {
    let contagionLaughs = 0
    for (let seed = 0; seed < 300; seed++) {
      const reaction = evaluateReaction(
        {
          agent: makeAgent({ conformity: 1, inhibition: 0.2 }, { attention: 0 }),
          event: makeEvent({}, { physicality: 0 }, { volume: 0, gesture: 0 }),
          format: 'manzai',
          venue: makeVenueState({ recentLaughterLevel: 1, socialPermissionToLaugh: 1, collectiveAttention: 0 }),
          rowCount: 10,
          social: { intimacy: 1, neighborMeanIntensity: 1 },
          coeff: C,
        },
        createRng(seed, RNG_STREAMS.agent('agt_000')),
      )
      if (reaction.laughed) {
        contagionLaughs++
        expect(reaction.primaryReason).toBe('socialContagion')
        expect(reaction.amusement).toBe(0)
        expect(reaction.socialContagionContribution).toBeGreaterThan(0.5)
      } else {
        expect(reaction.noLaughReason).toBe('notAttending')
      }
    }
    expect(contagionLaughs).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------
// 演者フィードバック（DV9 配線・I8）
// ---------------------------------------------------------------------------

describe('演者フィードバック（MVP 簡易版）', () => {
  it('連続スベりで confidence が低下し stress が上がる（validation_plan §3）', () => {
    const state = createInitialPerformerState('prf_a')
    const initialConfidence = state.confidence
    for (let i = 0; i < 5; i++) {
      updatePerformerState(state, [0.02, 0.03, 0.05], C.performer)
    }
    expect(state.confidence).toBeLessThan(initialConfidence)
    expect(state.stress).toBeGreaterThan(0.2)
    expect(state.timingStability).toBeLessThan(0.7)
  })

  it('ウケで confidence / momentum が上がり tempoAdjustment が +側へ動く', () => {
    const state = createInitialPerformerState('prf_a')
    for (let i = 0; i < 5; i++) {
      updatePerformerState(state, [0.5, 0.6, 0.55], C.performer)
    }
    expect(state.confidence).toBeGreaterThan(0.6)
    expect(state.momentum).toBeGreaterThan(0.5)
    expect(state.tempoAdjustment).toBeGreaterThan(0)
  })

  it('I8: tempoAdjustment は ±maxDeliveryShift を超えない（極端な連続ウケ/スベり）', () => {
    const hot = createInitialPerformerState('prf_a')
    for (let i = 0; i < 50; i++) updatePerformerState(hot, [0.9], C.performer)
    expect(hot.tempoAdjustment).toBeLessThanOrEqual(C.performer.maxDeliveryShift)

    const cold = createInitialPerformerState('prf_b')
    for (let i = 0; i < 50; i++) updatePerformerState(cold, [0], C.performer)
    expect(cold.tempoAdjustment).toBeGreaterThanOrEqual(-C.performer.maxDeliveryShift)
  })

  it('I8: delivery 補正は原値 ±maxDeliveryShift かつ [0,1] に収まり、対象 4 項目以外は不変', () => {
    const extreme = createInitialPerformerState('prf_a')
    extreme.confidence = 1
    extreme.momentum = 1
    extreme.tempoAdjustment = C.performer.maxDeliveryShift
    extreme.timingStability = 0

    const original = {
      tempo: 0.9,
      pauseBefore: 0.2,
      pauseAfter: 0.95,
      volume: 0.7,
      emotionalIntensity: 0.5,
      facialExpression: 0.5,
      gesture: 0.4,
      confidence: 0.98,
    }
    const rng = createRng(9, RNG_STREAMS.performer)
    for (let i = 0; i < 100; i++) {
      const adjusted = applyPerformerAdjustment(original, extreme, C.performer, rng)
      for (const key of ['tempo', 'pauseAfter', 'confidence', 'emotionalIntensity'] as const) {
        expect(Math.abs(adjusted[key] - original[key])).toBeLessThanOrEqual(
          C.performer.maxDeliveryShift + 1e-12,
        )
        expect(adjusted[key]).toBeGreaterThanOrEqual(0)
        expect(adjusted[key]).toBeLessThanOrEqual(1)
      }
      // DV9: 補正対象は 4 項目のみ。他は原値のまま
      expect(adjusted.pauseBefore).toBe(original.pauseBefore)
      expect(adjusted.volume).toBe(original.volume)
      expect(adjusted.facialExpression).toBe(original.facialExpression)
      expect(adjusted.gesture).toBe(original.gesture)
    }
  })
})

// ---------------------------------------------------------------------------
// 笑いスケジュール
// ---------------------------------------------------------------------------

describe('laughSchedule', () => {
  it('強度は持続時間にわたり線形減衰し、範囲外は 0', () => {
    const schedule = { agentIndex: 0, start: 10, duration: 2, intensity: 0.8 }
    expect(intensityAt(schedule, 9.9)).toBe(0)
    expect(intensityAt(schedule, 10)).toBeCloseTo(0.8, 10)
    expect(intensityAt(schedule, 11)).toBeCloseTo(0.4, 10)
    expect(intensityAt(schedule, 12)).toBe(0)
  })

  it('I6: 会場笑い量は全員最大強度でも 1 を超えない', () => {
    const schedules = Array.from({ length: 10 }, (_, i) => ({
      agentIndex: i,
      start: 0,
      duration: 10,
      intensity: 1,
    }))
    const result = aggregateLaughs(schedules, 0, 10)
    expect(result.currentLaughLevel).toBe(1)
    expect(result.laughersFraction).toBe(1)
  })
})

// ---------------------------------------------------------------------------
// engine: 不変条件
// ---------------------------------------------------------------------------

describe('engine: 不変条件（I1〜I10）', () => {
  it('サンプル台本は scriptSchema に適合する（前提の健全性）', () => {
    expect(scriptSchema.safeParse(SCRIPT_PRESET_RUSUBAN.script).success).toBe(true)
  })

  it('I2: 同一 config + seed で run 結果が完全一致する', () => {
    const a = runEngine(makeEngineInput({ size: 60 }))
    const b = runEngine(makeEngineInput({ size: 60 }))
    expect(a).toEqual(b)
  })

  it('異なる seed では結果が異なる', () => {
    const a = runEngine(makeEngineInput({ size: 60, seed: 1 }))
    const b = runEngine(makeEngineInput({ size: 60, seed: 2 }))
    expect(a.reactions).not.toEqual(b.reactions)
  })

  it('I9: イベントの入力順序に依存しない（シャッフル入力で同一結果）', () => {
    const base = makeEngineInput({ size: 40 })
    const shuffled = makeEngineInput({ size: 40 })
    shuffled.script = {
      ...shuffled.script,
      events: [...shuffled.script.events].reverse(),
    }
    expect(runEngine(shuffled)).toEqual(runEngine(base))
  })

  it('I10: traits は run 中に凍結され、変更できない', () => {
    const input = makeEngineInput({ size: 10 })
    const result = runEngine(input)
    expect(result.reactions.length).toBeGreaterThan(0)
    const agent = input.agents[0]
    if (agent === undefined) throw new Error('unreachable')
    expect(Object.isFrozen(agent.traits)).toBe(true)
    expect(Object.isFrozen(agent.traits.humorPreferences)).toBe(true)
    expect(() => {
      ;(agent.traits as { empathy: number }).empathy = 0
    }).toThrow()
  })

  it('I1 / I6: 反応・タイムラインの正規化値が [0,1] に収まり NaN がない', () => {
    const result = runEngine(makeEngineInput({ size: 60 }))
    const unitFields = [
      'comprehensionConfidence',
      'appraisal',
      'amusement',
      'offense',
      'surprise',
      'empathy',
      'laughProbability',
      'laughIntensity',
      'socialContagionContribution',
    ] as const
    for (const reaction of result.reactions) {
      for (const field of unitFields) {
        const value = reaction[field]
        expect(Number.isFinite(value)).toBe(true)
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(1)
      }
    }
    for (const point of result.timeline) {
      for (const value of [
        point.roomLaughterLevel,
        point.roomWarmth,
        point.collectiveAttention,
        point.collectiveTension,
        point.roomFatigue,
      ]) {
        expect(Number.isFinite(value)).toBe(true)
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(1)
      }
    }
    // 余韻を含む全 tick が記録されている
    const script = SCRIPT_PRESET_RUSUBAN.script
    expect(result.timeline.length).toBe(
      Math.ceil((script.durationSeconds + C.time.afterglowSeconds) / C.time.tickSeconds),
    )
  })

  it('観客 0 人でも完走し、警告と null 指標を返す（A10）', () => {
    const result = runEngine(makeEngineInput({ size: 0 }))
    expect(result.warnings.some((w) => w.includes('観客0人'))).toBe(true)
    expect(result.reactions).toEqual([])
    expect(result.eventOutcomes.every((o) => o.expressedLaughRate === null)).toBe(true)
    expect(result.timeline.length).toBeGreaterThan(0)
  })

  it('空の台本でも完走する（validation_plan §2）', () => {
    const input = makeEngineInput({ size: 20 })
    input.script = { ...input.script, events: [] }
    const result = runEngine(input)
    expect(result.reactions).toEqual([])
    expect(result.eventOutcomes).toEqual([])
    expect(result.timeline.length).toBeGreaterThan(0)
  })
})

// ---------------------------------------------------------------------------
// engine: 伝播 0 / 最大（validation_plan §2、I5）
// ---------------------------------------------------------------------------

describe('engine: 伝播 0 / 最大', () => {
  const socOff: ModelCoefficients = {
    ...C,
    soc: { ...C.soc, localWeight: 0, globalWeight: 0, trustWeight: 0 },
  }

  it('I5: soc 係数 0 ⇒ 全反応で socialContagionContribution = 0', () => {
    const result = runEngine(makeEngineInput({ size: 60, coeff: socOff }))
    for (const reaction of result.reactions) {
      expect(reaction.socialContagionContribution).toBe(0)
      expect(reaction.primaryReason).not.toBe('socialContagion')
    }
  })

  it('I5: 伝播 0 では neighbor 構成のシャッフルに結果が依存しない', () => {
    const base = runEngine(makeEngineInput({ size: 40, coeff: socOff }))
    const shuffled = runEngine(
      makeEngineInput({
        size: 40,
        coeff: socOff,
        mutateAgents: (agents) => {
          for (const agent of agents) agent.socialNeighbors.reverse()
        },
      }),
    )
    expect(shuffled).toEqual(base)
  })

  it('伝播最大でも「全員必ず笑う」に崩壊しない（contagionCeiling の構造的上限）', () => {
    // 内的 amusement ≈ 0 の集団: 理解不能かつ特徴量ゼロのイベントを連発する台本
    const socMax: ModelCoefficients = {
      ...C,
      soc: { ...C.soc, localWeight: 1, globalWeight: 1, trustWeight: 1 },
    }
    const input = makeEngineInput({ size: 60, coeff: socMax })
    const zeroFv = {
      incongruity: 0,
      surprise: 0,
      comprehensibility: 0,
      novelty: 0,
      relatability: 0,
      absurdity: 0,
      aggression: 0,
      embarrassment: 0,
      wordplay: 0,
      physicality: 0,
      culturalDependency: 0,
      knowledgeDependency: 1,
      tensionBuild: 0,
      reliefPotential: 0,
      callbackStrength: 0,
      predictability: 1,
      cognitiveLoad: 0,
    }
    input.script = {
      ...input.script,
      events: input.script.events.map((event) => ({ ...event, featureVector: zeroFv })),
    }
    const result = runEngine(input)
    const rates = result.eventOutcomes.map((o) => o.expressedLaughRate ?? 0)
    const overall = rates.reduce((s, v) => s + v, 0) / rates.length
    // amusement≈0 なので表出はほぼ「床 + つられ」のみ。ceiling があるため全員笑いにはならない
    expect(Math.max(...rates)).toBeLessThan(0.75)
    expect(overall).toBeLessThan(0.5)
  })
})

// ---------------------------------------------------------------------------
// engine: callback 反実仮想（DV14）と R9 退化チェック
// ---------------------------------------------------------------------------

describe('engine: callback 反実仮想と R9', () => {
  it('DV14: callback イベントに反実仮想が記録され、callback あり ≥ なし', () => {
    const result = runEngine(makeEngineInput({ size: 80 }))
    const counterfactuals = result.callbackCounterfactuals
    expect(counterfactuals.length).toBeGreaterThan(0)
    expect(counterfactuals.every((c) => c.eventId === 'evt_r18')).toBe(true)
    for (const c of counterfactuals) {
      expect(c.amusementWithCallback).toBeGreaterThanOrEqual(c.amusementWithoutCallback)
    }
    // 参照先（evt_r05）を理解して記憶した観客がいれば、真に増加するケースがある
    expect(counterfactuals.some((c) => c.amusementWithCallback > c.amusementWithoutCallback)).toBe(
      true,
    )
  })

  it('R9 退化チェック: 標準プリセット×サンプル台本で expressedLaughRate が常識的範囲（0.05〜0.8）', () => {
    const result = runEngine(makeEngineInput({ size: 120 }))
    const rates = result.eventOutcomes.map((o) => o.expressedLaughRate ?? 0)
    const overall = rates.reduce((s, v) => s + v, 0) / rates.length
    expect(overall).toBeGreaterThanOrEqual(0.05)
    expect(overall).toBeLessThanOrEqual(0.8)
  })
})
