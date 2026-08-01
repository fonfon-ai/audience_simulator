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
import {
  applyEventStateUpdate,
  applyFlopTrustLoss,
  applyTickDecay,
} from '../simulation/pipeline/stateUpdate'
import { tickVenueState } from '../simulation/pipeline/venueUpdate'
import type { AudienceReaction } from '../simulation/models/types'
import { findAudienceTypePreset } from '../simulation/presets/audiencePresets'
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

/** 状態更新テスト用の完全な AudienceReaction（既定は理解・非表出） */
function makeSampleReaction(): AudienceReaction {
  return {
    agentId: 'agt_000',
    eventId: 'evt_test',
    understood: true,
    comprehensionConfidence: 0.8,
    appraisal: 0.5,
    amusement: 0.4,
    offense: 0,
    surprise: 0.4,
    empathy: 0.2,
    laughProbability: 0.3,
    laughed: false,
    laughIntensity: 0,
    laughDuration: 0,
    reactionDelay: 0.5,
    socialContagionContribution: 0,
    primaryReason: 'understoodNotAmused',
    secondaryReasons: [],
    noLaughReason: 'understoodNotAmused',
  }
}

/** 標準構成（一般劇場客 × 大ホール × サンプル台本）の EngineInput を組み立てる */
function makeEngineInput(overrides: {
  seed?: number
  size?: number
  coeff?: ModelCoefficients
  mutateAgents?: (agents: AudienceAgent[]) => void
} = {}): EngineInput {
  const audiencePreset = findAudienceTypePreset('aud_general_theater')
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

/**
 * 局所伝播を発火させる密な台本（強いネタを 1 秒間隔で連発 → 笑いが次イベントへ
 * 持続して重なる）。近傍構成の影響を検出する I5 テスト用。
 */
function makeDenseEngineInput(overrides: {
  coeff?: ModelCoefficients
  mutateAgents?: (agents: AudienceAgent[]) => void
} = {}): EngineInput {
  const audiencePreset = findAudienceTypePreset('aud_performer_fans')
  const venuePreset = findVenuePreset('ven_small_warm')
  if (!audiencePreset || !venuePreset) throw new Error('preset missing')
  const venue = instantiateVenue(venuePreset)
  const seed = 42
  const strongFv = {
    incongruity: 1,
    surprise: 0.9,
    comprehensibility: 1,
    novelty: 0.4,
    relatability: 0.8,
    absurdity: 0.3,
    aggression: 0,
    embarrassment: 0,
    wordplay: 0.2,
    physicality: 0.3,
    culturalDependency: 0,
    knowledgeDependency: 0,
    tensionBuild: 0,
    reliefPotential: 0.5,
    callbackStrength: 0,
    predictability: 0.2,
    cognitiveLoad: 0.1,
  }
  const strongDelivery = {
    tempo: 0.5,
    pauseBefore: 0.2,
    pauseAfter: 0.8,
    volume: 0.9,
    emotionalIntensity: 0.85,
    facialExpression: 0.7,
    gesture: 0.6,
    confidence: 0.8,
  }
  const script = {
    schemaVersion: 1 as const,
    id: 'scr_dense',
    title: 'dense',
    format: 'manzai' as const,
    durationSeconds: 12,
    performers: [{ id: 'prf_a', name: 'a', basePopularity: 0.7 }],
    events: Array.from({ length: 8 }, (_, i) => ({
      id: `evt_d${String(i).padStart(2, '0')}`,
      startTime: i,
      duration: 1,
      performerId: 'prf_a',
      text: `dense ${i}`,
      eventType: 'joke' as const,
      featureVector: strongFv,
      delivery: strongDelivery,
    })),
  }
  const agents = generateAudience({
    seed,
    preset: audiencePreset,
    size: 40,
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
    // 原値は中央付近に置き、shift 超過が clamp01（[0,1] の床/天井）に隠されないようにする。
    // tempo は tempoAdjustment(±maxShift) + jitter が乗るため maxShift 単独より大きくなり得る。
    // 両符号の tempoAdjustment を検証する（±maxDeliveryShift の内側 clamp が効くことの確認）。
    const original = {
      tempo: 0.5,
      pauseBefore: 0.2,
      pauseAfter: 0.5,
      volume: 0.7,
      emotionalIntensity: 0.5,
      facialExpression: 0.5,
      gesture: 0.4,
      confidence: 0.5,
    }
    for (const sign of [1, -1] as const) {
      const extreme = createInitialPerformerState('prf_a')
      extreme.confidence = sign > 0 ? 1 : 0
      extreme.momentum = sign > 0 ? 1 : 0
      extreme.tempoAdjustment = sign * C.performer.maxDeliveryShift
      extreme.timingStability = 0 // 不安定揺らぎ（jitter）を最大化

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
// Stage 9（会場更新）・Stage 10（個人状態更新）単体: 方向性
// 各式の符号・EMA の向きを固定する（式ミューテーションの検出）。
// ---------------------------------------------------------------------------

const VENUE_TRAITS_FIX = {
  capacity: 100,
  intimacy: 0.7,
  baselineWarmth: 0.4,
  contextLabel: 'test',
}

function tickVenue(
  state: ReturnType<typeof makeVenueState>,
  overrides: Partial<{
    currentLaughLevel: number
    laughersFraction: number
    meanAgentAttention: number
    tensionBuildSum: number
  }> = {},
) {
  return tickVenueState({
    state,
    traits: VENUE_TRAITS_FIX,
    currentLaughLevel: overrides.currentLaughLevel ?? 0,
    laughersFraction: overrides.laughersFraction ?? 0,
    meanAgentAttention: overrides.meanAgentAttention ?? state.collectiveAttention,
    tensionBuildSum: overrides.tensionBuildSum ?? 0,
    tickSeconds: C.time.tickSeconds,
    coeff: C.venue,
    saturationBias: C.soc.saturationBias,
  })
}

describe('Stage 9: venueUpdate（方向性）', () => {
  it('recentLaughterLevel: 笑いがあれば上がり、無ければ減衰する', () => {
    const rose = tickVenue(makeVenueState({ recentLaughterLevel: 0 }), { currentLaughLevel: 0.5 })
    expect(rose.recentLaughterLevel).toBeGreaterThan(0)
    const decayed = tickVenue(makeVenueState({ recentLaughterLevel: 0.6 }), { currentLaughLevel: 0 })
    expect(decayed.recentLaughterLevel).toBeLessThan(0.6)
  })

  it('roomWarmth: 笑いで baselineWarmth 方向より上へ EMA、無反応では baselineWarmth へ寄る', () => {
    const warmed = tickVenue(makeVenueState({ roomWarmth: 0.4 }), { currentLaughLevel: 0.8 })
    expect(warmed.roomWarmth).toBeGreaterThan(0.4)
    // 開始が baselineWarmth より高く無反応 → target(=baselineWarmth 近傍)へ下がる
    const cooled = tickVenue(makeVenueState({ roomWarmth: 0.9 }), { currentLaughLevel: 0 })
    expect(cooled.roomWarmth).toBeLessThan(0.9)
  })

  it('socialPermissionToLaugh: 表出者比率を EMA で追う', () => {
    const up = tickVenue(makeVenueState({ socialPermissionToLaugh: 0.2 }), { laughersFraction: 0.9 })
    expect(up.socialPermissionToLaugh).toBeGreaterThan(0.2)
    const down = tickVenue(makeVenueState({ socialPermissionToLaugh: 0.8 }), { laughersFraction: 0 })
    expect(down.socialPermissionToLaugh).toBeLessThan(0.8)
  })

  it('collectiveAttention: 個人 attention 平均を EMA で追う', () => {
    const up = tickVenue(makeVenueState({ collectiveAttention: 0.3 }), { meanAgentAttention: 0.9 })
    expect(up.collectiveAttention).toBeGreaterThan(0.3)
    expect(up.collectiveAttention).toBeLessThan(0.9)
  })

  it('collectiveTension: tensionBuild で上がり、笑いで解放される', () => {
    const built = tickVenue(makeVenueState({ collectiveTension: 0.3 }), { tensionBuildSum: 1 })
    expect(built.collectiveTension).toBeGreaterThan(0.3)
    const released = tickVenue(makeVenueState({ collectiveTension: 0.5 }), { currentLaughLevel: 1 })
    expect(released.collectiveTension).toBeLessThan(0.5)
  })

  it('roomFatigue: 経過時間と笑いで単調増加（減少しない。§6）', () => {
    const idle = tickVenue(makeVenueState({ roomFatigue: 0.2 }), { currentLaughLevel: 0 })
    expect(idle.roomFatigue).toBeGreaterThan(0.2) // 経過時間だけでも増える
    const laughing = tickVenue(makeVenueState({ roomFatigue: 0.2 }), { currentLaughLevel: 1 })
    expect(laughing.roomFatigue).toBeGreaterThan(idle.roomFatigue) // 笑いで更に増える
  })
})

describe('Stage 10: stateUpdate（方向性）', () => {
  const runEvent = (
    stateOverrides: Parameters<typeof makeState>[0],
    reaction: Parameters<typeof applyEventStateUpdate>[0]['reaction'],
    event = makeEvent(),
  ) => {
    const state = makeState(stateOverrides)
    applyEventStateUpdate({
      state,
      traits: makeTraits(),
      event,
      reaction,
      socialBoost: 0,
      tick: 0,
      coeff: C.state,
    })
    return state
  }

  const laughReaction = (overrides: Partial<Parameters<typeof applyEventStateUpdate>[0]['reaction']> = {}) => ({
    ...makeSampleReaction(),
    ...overrides,
  })

  it('fatigue: cognitiveLoad と laughIntensity で増加する', () => {
    const rested = runEvent({ fatigue: 0.1 }, laughReaction({ laughed: false, laughIntensity: 0 }), makeEvent({}, { cognitiveLoad: 0 }))
    expect(rested.fatigue).toBeCloseTo(0.1, 10)
    const tired = runEvent({ fatigue: 0.1 }, laughReaction({ laughed: true, laughIntensity: 1 }), makeEvent({}, { cognitiveLoad: 1 }))
    expect(tired.fatigue).toBeGreaterThan(0.1)
  })

  it('comprehensionLoad: += cognitiveLoad（係数 1。0.5 ではない）', () => {
    const state = runEvent({ comprehensionLoad: 0 }, laughReaction(), makeEvent({}, { cognitiveLoad: 0.6 }))
    expect(state.comprehensionLoad).toBeCloseTo(0.6, 10)
  })

  it('mood: amusement で上がり offense で下がる', () => {
    const happy = runEvent({ mood: 0.5 }, laughReaction({ amusement: 0.9, offense: 0 }))
    expect(happy.mood).toBeGreaterThan(0.5)
    const upset = runEvent({ mood: 0.5 }, laughReaction({ amusement: 0, offense: 0.9 }))
    expect(upset.mood).toBeLessThan(0.5)
  })

  it('tension: tensionBuild で上がり、relief×laughIntensity で下がる', () => {
    const built = runEvent({ tension: 0.3 }, laughReaction({ laughed: false, laughIntensity: 0 }), makeEvent({}, { tensionBuild: 1, reliefPotential: 0 }))
    expect(built.tension).toBeGreaterThan(0.3)
    const released = runEvent({ tension: 0.5 }, laughReaction({ laughed: true, laughIntensity: 1 }), makeEvent({}, { tensionBuild: 0, reliefPotential: 1 }))
    expect(released.tension).toBeLessThan(0.5)
  })

  it('laughterReadiness: 笑った直後に上がる', () => {
    const laughed = runEvent({ laughterReadiness: 0 }, laughReaction({ laughed: true, laughIntensity: 0.8 }))
    expect(laughed.laughterReadiness).toBeGreaterThan(0)
    const silent = runEvent({ laughterReadiness: 0 }, laughReaction({ laughed: false, laughIntensity: 0 }))
    expect(silent.laughterReadiness).toBe(0)
  })

  it('memory: understood のイベントのみ push される', () => {
    const remembered = runEvent({}, laughReaction({ understood: true }))
    expect(remembered.memory.length).toBe(1)
    const forgotten = runEvent({}, laughReaction({ understood: false }))
    expect(forgotten.memory.length).toBe(0)
  })

  it('performerTrust: 笑えたら微増、スベり立ち会いで微減', () => {
    const gained = runEvent({ performerTrust: { prf_a: 0.5 } }, laughReaction({ laughed: true }))
    expect(gained.performerTrust['prf_a']).toBeGreaterThan(0.5)
    const flopState = makeState({ performerTrust: { prf_a: 0.5 } })
    applyFlopTrustLoss(flopState, 'prf_a', C.state)
    expect(flopState.performerTrust['prf_a']).toBeLessThan(0.5)
  })

  it('attention: silence で回復、exposition で低下', () => {
    const recovered = runEvent({ attention: 0.5 }, laughReaction(), makeEvent({ eventType: 'silence', performerId: null }))
    expect(recovered.attention).toBeGreaterThan(0.5)
    const dropped = runEvent({ attention: 0.5 }, laughReaction(), makeEvent({ eventType: 'exposition' }))
    expect(dropped.attention).toBeLessThan(0.5)
  })

  it('applyTickDecay: comprehensionLoad / laughterReadiness が減衰し、expectation が笑い密度を追う', () => {
    const state = makeState({ comprehensionLoad: 0.8, laughterReadiness: 0.8, expectation: 0.2 })
    applyTickDecay({ state, recentLaughterLevel: 0.9, tickSeconds: C.time.tickSeconds, coeff: C.state })
    expect(state.comprehensionLoad).toBeLessThan(0.8)
    expect(state.laughterReadiness).toBeLessThan(0.8)
    expect(state.expectation).toBeGreaterThan(0.2) // recentLaughterLevel(0.9) 方向へ上がる
  })

  it('applyTickDecay: memory は減衰し、閾値未満は破棄される', () => {
    const state = makeState({
      memory: [
        // 閾値ちょうど → 1 tick の減衰で必ず閾値未満になり破棄される
        { eventId: 'a', strength: C.state.memoryMinStrength, understood: true },
        { eventId: 'b', strength: 0.9, understood: true },
      ],
    })
    applyTickDecay({ state, recentLaughterLevel: 0, tickSeconds: C.time.tickSeconds, coeff: C.state })
    expect(state.memory.map((m) => m.eventId)).toEqual(['b'])
    expect(state.memory[0]?.strength).toBeLessThan(0.9) // 残ったトレースも減衰している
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

  it('I9: 同時刻イベントは両方評価され、(startTime, id) 順で決定的（入力順非依存）', () => {
    // 同一 startTime の 2 イベント。engine は (startTime, id) 辞書順で評価するため、
    // 入力順を変えても結果は同一（id タイブレークが load-bearing）。
    const sharedFv = makeEvent().featureVector
    const sharedDelivery = makeEvent().delivery
    const twoAtSameTime = [
      {
        id: 'evt_b',
        startTime: 5,
        duration: 3,
        performerId: 'prf_a',
        text: 'B',
        eventType: 'joke' as const,
        featureVector: sharedFv,
        delivery: sharedDelivery,
      },
      {
        id: 'evt_a',
        startTime: 5,
        duration: 3,
        performerId: 'prf_a',
        text: 'A',
        eventType: 'joke' as const,
        featureVector: sharedFv,
        delivery: sharedDelivery,
      },
    ]
    const build = (events: typeof twoAtSameTime): EngineInput => {
      const input = makeEngineInput({ size: 30 })
      return {
        ...input,
        script: {
          ...input.script,
          durationSeconds: 12,
          performers: [{ id: 'prf_a', name: 'a', basePopularity: 0.5 }],
          events,
        },
      }
    }
    const forward = runEngine(build(twoAtSameTime))
    const reversed = runEngine(build([...twoAtSameTime].reverse()))

    // 両イベントが評価されている
    const eventIds = new Set(forward.eventOutcomes.map((o) => o.eventId))
    expect(eventIds).toEqual(new Set(['evt_a', 'evt_b']))
    // 入力順に依存せず決定的
    expect(reversed).toEqual(forward)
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
        point.laughersFraction,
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
    // engine は文言ではなくコードを積む（表示は UI 層で和訳。DV31）
    expect(result.warnings).toContain('emptyAudience')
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

  // 近傍構成を「別の集合」へ張り替える（順序変更ではなく SET の変更）。
  // neighborMeanIntensity は順序非依存の平均なので、単なる reverse では検出できない。
  const reassignNeighborSet = (agents: AudienceAgent[]): void => {
    for (const agent of agents) {
      agent.socialNeighbors = ['agt_000', 'agt_001', 'agt_002'].filter((id) => id !== agent.id)
    }
  }

  it('I5: 伝播 0 では neighbor 構成（集合）を変えても結果が不変（近傍非依存）', () => {
    // 密な台本（笑いが持続して重なる = 局所伝播が発火し得る状況）で検証する
    const base = runEngine(makeDenseEngineInput({ coeff: socOff }))
    const reassigned = runEngine(
      makeDenseEngineInput({ coeff: socOff, mutateAgents: reassignNeighborSet }),
    )
    expect(reassigned).toEqual(base)
  })

  it('検出力の担保: 伝播ありでは同じ neighbor 集合変更が結果を変える', () => {
    // 上の I5 テストが「常に一致する空振り」でないことを保証する（局所伝播が
    // 実際に発火し、近傍構成が結果に効くことの確認。soc≠0）
    const base = runEngine(makeDenseEngineInput({}))
    const reassigned = runEngine(makeDenseEngineInput({ mutateAgents: reassignNeighborSet }))
    expect(reassigned.reactions).not.toEqual(base.reactions)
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

  it('判別力: 高 amusement 下で contagionCeiling が実際に binding し、撤去すると全員笑いへ退化する', () => {
    // 上の zeroFv テストは amusement≈0 の regime で socialBoost の生和が小さく、ceiling が
    // 一度も binding しない（ceiling を撤去しても pass する）。ここでは強いネタ（strongFv）×
    // 親密な会場 × 演者ファン（makeDenseEngineInput）で各観客に十分な amusement を与え、社会項を
    // 最大重み（localWeight/globalWeight/trustWeight=1）にして生和 localTerm+globalTerm+trustTerm が
    // ceiling(0.35) を超える regime を作る。ceiling の有無だけを変えた 2 ラン比較で:
    //   (1) ceiling ありでは全員笑いに崩壊しない（§8: 伝播最大でも自明な全員笑いにならない）
    //   (2) ceiling を外すと表出が有意に増える = ceiling が実際に binding していた証拠
    //   (3) ceiling を外すと全員笑い（max≈1）へ退化する
    // → social.ts の `Math.min(…, coeff.contagionCeiling)` を素の和に置換すると、下の 2 ランが
    //   同一化して差 (2) が消え、`noCeil.overall > ceil.overall + 0.1` が fail する（判別力）。
    const socMax = { localWeight: 1, globalWeight: 1, trustWeight: 1 }
    const withCeiling: ModelCoefficients = { ...C, soc: { ...C.soc, ...socMax } }
    const withoutCeiling: ModelCoefficients = {
      ...C,
      soc: { ...C.soc, ...socMax, contagionCeiling: Number.POSITIVE_INFINITY },
    }
    const rateOf = (coeff: ModelCoefficients): { overall: number; max: number } => {
      const rates = runEngine(makeDenseEngineInput({ coeff })).eventOutcomes.map(
        (o) => o.expressedLaughRate ?? 0,
      )
      return { overall: rates.reduce((s, v) => s + v, 0) / rates.length, max: Math.max(...rates) }
    }
    const ceil = rateOf(withCeiling)
    const noCeil = rateOf(withoutCeiling)

    // (1) ceiling があると全員笑いに崩壊しない
    expect(ceil.overall).toBeLessThan(0.75)
    expect(ceil.max).toBeLessThan(0.9)
    // (2) ceiling を外すと有意に表出が増える = ceiling が実際に binding していた（判別力の核心）。
    //     social.ts の Math.min を素の和にすると ceil==noCeil となりこの差が消えて fail する。
    expect(noCeil.overall).toBeGreaterThan(ceil.overall + 0.1)
    // (3) ceiling を外すと全員笑いへ退化する（cascade の暴走）
    expect(noCeil.max).toBeGreaterThan(0.9)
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

  it('golden: 固定 seed/config の run 出力（finalVenueState と反応の指紋）が既知解と一致する', () => {
    // Stage 7〜10 の式・EMA・係数・サンプリング順序の変更を一括検出する
    // （rng/generate/pipeline の golden と同趣旨。意図的変更時は modelVersion を上げ更新）。
    const result = runEngine(makeEngineInput({ size: 12 }))
    const sum = (f: (r: (typeof result.reactions)[number]) => number) =>
      Number(result.reactions.reduce((s, r) => s + f(r), 0).toFixed(9))

    expect(result.reactions.length).toBe(240)
    expect(result.reactions.filter((r) => r.laughed).length).toBe(53)
    expect(sum((r) => r.amusement)).toBe(32.653787384)
    expect(sum((r) => r.laughIntensity)).toBe(10.466951151)
    expect(sum((r) => r.laughProbability)).toBe(49.674744533)
    expect(result.callbackCounterfactuals.length).toBe(12)
    expect(result.finalVenueState).toEqual({
      roomWarmth: 0.5020489725416045,
      collectiveAttention: 0.7399999967839358,
      collectiveTension: 0.4458432222679107,
      recentLaughterLevel: 0.00004728151092377808,
      socialPermissionToLaugh: 0.004929372522795735,
      performerMomentum: 0.5,
      roomFatigue: 0.04986567777320846,
    })
  })

  it('R9 退化チェック: 標準プリセット×サンプル台本で expressedLaughRate が常識的範囲（0.05〜0.8）', () => {
    const result = runEngine(makeEngineInput({ size: 120 }))
    const rates = result.eventOutcomes.map((o) => o.expressedLaughRate ?? 0)
    const overall = rates.reduce((s, v) => s + v, 0) / rates.length
    expect(overall).toBeGreaterThanOrEqual(0.05)
    expect(overall).toBeLessThanOrEqual(0.8)
  })
})
