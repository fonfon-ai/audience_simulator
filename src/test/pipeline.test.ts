import { describe, expect, it } from 'vitest'
import { defaultCoefficients } from '../simulation/models/coefficients'
import type { AudienceReaction, NoLaughReason } from '../simulation/models/types'
import { appraisalGate, evaluateAmusement } from '../simulation/pipeline/amusement'
import { evaluateAppraisal } from '../simulation/pipeline/appraisal'
import { evaluateAttention } from '../simulation/pipeline/attention'
import { evaluateComprehension } from '../simulation/pipeline/comprehension'
import { evaluateExpectation } from '../simulation/pipeline/expectation'
import { evaluateExpression } from '../simulation/pipeline/expression'
import { evaluatePerception, seatFactor } from '../simulation/pipeline/perception'
import { evaluateReaction, type ReactionContext } from '../simulation/pipeline/evaluateReaction'
import { createRng, RNG_STREAMS } from '../simulation/rng/rng'
import {
  makeAgent,
  makeDelivery,
  makeEvent,
  makeFeatureVector,
  makeState,
  makeTraits,
  makeVenueState,
} from './helpers/pipelineFixtures'

const C = defaultCoefficients

function rngFor(seed: number, agentId = 'agt_000') {
  return createRng(seed, RNG_STREAMS.agent(agentId))
}

function makeContext(
  overrides: Partial<ReactionContext> = {},
): ReactionContext {
  return {
    agent: makeAgent(),
    event: makeEvent(),
    format: 'manzai',
    venue: makeVenueState(),
    rowCount: 10,
    social: { intimacy: 0.5, neighborMeanIntensity: 0 },
    coeff: C,
    ...overrides,
  }
}

/** 複数 seed で evaluateReaction を回し、反応を収集する */
function collectReactions(context: ReactionContext, runs: number): AudienceReaction[] {
  const reactions: AudienceReaction[] = []
  for (let seed = 0; seed < runs; seed++) {
    reactions.push(evaluateReaction(context, rngFor(seed)))
  }
  return reactions
}

// ---------------------------------------------------------------------------
// Stage 単体
// ---------------------------------------------------------------------------

describe('Stage 1: attention', () => {
  it('pAttend が式どおりに計算される', () => {
    const result = evaluateAttention(
      {
        state: makeState({ attention: 0.8, fatigue: 0.5 }),
        venue: makeVenueState({ collectiveAttention: 0.4 }),
        featureVector: makeFeatureVector({ physicality: 0.2 }),
        delivery: makeDelivery({ volume: 0.7, gesture: 0.4 }),
        coeff: C.attn,
      },
      rngFor(1),
    )
    // 0.8 × mix(1, 0.4, 0.3)=0.82 × (1 − 0.4×0.5)=0.8 + 0.15 × max(0.7, 0.4, 0.2)
    expect(result.pAttend).toBeCloseTo(0.8 * 0.82 * 0.8 + 0.15 * 0.7, 10)
  })

  it('注意 0・顕著性 0 なら決して注意しない', () => {
    for (let seed = 0; seed < 20; seed++) {
      const result = evaluateAttention(
        {
          state: makeState({ attention: 0 }),
          venue: makeVenueState({ collectiveAttention: 0 }),
          featureVector: makeFeatureVector({ physicality: 0 }),
          delivery: makeDelivery({ volume: 0, gesture: 0 }),
          coeff: C.attn,
        },
        rngFor(seed),
      )
      expect(result.pAttend).toBe(0)
      expect(result.attended).toBe(false)
    }
  })
})

describe('Stage 2: perception', () => {
  it('seatFactor は前列 1.0、最後列 backRowFactor、中間は線形', () => {
    expect(seatFactor({ row: 0, col: 0 }, 11, C.perc)).toBe(1)
    expect(seatFactor({ row: 10, col: 0 }, 11, C.perc)).toBeCloseTo(C.perc.backRowFactor, 10)
    expect(seatFactor({ row: 5, col: 0 }, 11, C.perc)).toBeCloseTo(
      1 - (1 - C.perc.backRowFactor) * 0.5,
      10,
    )
    // 1 行だけの会場は減衰なし
    expect(seatFactor({ row: 0, col: 3 }, 1, C.perc)).toBe(1)
  })

  it('音量が大きいほど・前列ほど知覚確率が高い', () => {
    const loud = evaluatePerception(
      { seat: { row: 0, col: 0 }, rowCount: 10, delivery: makeDelivery({ volume: 0.9 }), coeff: C.perc },
      rngFor(1),
    )
    const quiet = evaluatePerception(
      { seat: { row: 0, col: 0 }, rowCount: 10, delivery: makeDelivery({ volume: 0.2 }), coeff: C.perc },
      rngFor(1),
    )
    const back = evaluatePerception(
      { seat: { row: 9, col: 0 }, rowCount: 10, delivery: makeDelivery({ volume: 0.9 }), coeff: C.perc },
      rngFor(1),
    )
    expect(loud.pPerceive).toBeGreaterThan(quiet.pPerceive)
    expect(loud.pPerceive).toBeGreaterThan(back.pPerceive)
  })
})

describe('Stage 3: comprehension', () => {
  it('knowledgeFit の下限は 0（負にならない）', () => {
    const result = evaluateComprehension(
      {
        traits: makeTraits({
          knowledgeProfile: { general: 0, subculture: 0, wordSense: 0.5 },
          comedyExposure: 1,
        }),
        state: makeState(),
        featureVector: makeFeatureVector({
          comprehensibility: 0,
          knowledgeDependency: 1,
          culturalDependency: 1,
        }),
        delivery: makeDelivery(),
        coeff: C.comp,
      },
      rngFor(1),
    )
    // comprehensibility=0 なので第 1 項は 0。exposureBonus 項のみ = 0.2 × 1 × 1
    expect(result.comprehensionConfidence).toBeCloseTo(C.comp.exposureBonus, 10)
  })

  it('部分理解係数 = physicality × physicalBypass', () => {
    const result = evaluateComprehension(
      {
        traits: makeTraits(),
        state: makeState(),
        featureVector: makeFeatureVector({ physicality: 0.8 }),
        delivery: makeDelivery(),
        coeff: C.comp,
      },
      rngFor(1),
    )
    expect(result.partialFactor).toBeCloseTo(0.8 * C.comp.physicalBypass, 10)
  })

  it('comprehensionLoad が高いほど理解確率が下がる', () => {
    const base = {
      traits: makeTraits(),
      featureVector: makeFeatureVector(),
      delivery: makeDelivery(),
      coeff: C.comp,
    }
    const fresh = evaluateComprehension({ ...base, state: makeState({ comprehensionLoad: 0 }) }, rngFor(1))
    const loaded = evaluateComprehension({ ...base, state: makeState({ comprehensionLoad: 0.8 }) }, rngFor(1))
    expect(loaded.comprehensionConfidence).toBeLessThan(fresh.comprehensionConfidence)
  })
})

describe('Stage 4: expectation', () => {
  it('effSurprise が式どおりに計算される', () => {
    const result = evaluateExpectation({
      traits: makeTraits({ comedyExposure: 0.8 }),
      state: makeState({ expectation: 0.3 }),
      event: makeEvent({ eventType: 'joke' }),
      featureVector: makeFeatureVector({ surprise: 0.7, predictability: 0.5 }),
      coeff: C.exp,
    })
    // 0.7 × (1 − 0.5×0.8) × (1 + 0.5 × max(0, 0.7−0.3))
    expect(result.effSurprise).toBeCloseTo(0.7 * 0.6 * 1.2, 10)
  })

  it('gapBonus の下限: 期待を下回る驚きはペナルティにならない（max(0,·)）', () => {
    const result = evaluateExpectation({
      traits: makeTraits({ comedyExposure: 0.8 }),
      state: makeState({ expectation: 0.8 }), // surprise 0.3 < expectation 0.8
      event: makeEvent({ eventType: 'joke' }),
      featureVector: makeFeatureVector({ surprise: 0.3, predictability: 0.5 }),
      coeff: C.exp,
    })
    // gap 項は max(0, 0.3−0.8)=0 → 係数 1.0 のまま（負のペナルティにしない）
    expect(result.effSurprise).toBeCloseTo(0.3 * 0.6 * 1.0, 10)
  })

  it('I4: callback は参照先を理解した記憶がなければ効かない', () => {
    const base = {
      traits: makeTraits(),
      state: makeState(),
      featureVector: makeFeatureVector({ callbackStrength: 0.9 }),
      coeff: C.exp,
    }
    const event = makeEvent({ eventType: 'callback', targetEventIds: ['evt_ref'] })

    // 記憶なし → 0
    expect(evaluateExpectation({ ...base, event }).callbackBonus).toBe(0)
    // 記憶はあるが understood=false → 0（理解していない客に callback は効かない）
    expect(
      evaluateExpectation({
        ...base,
        state: makeState({ memory: [{ eventId: 'evt_ref', strength: 0.8, understood: false }] }),
        event,
      }).callbackBonus,
    ).toBe(0)
    // understood=true → callbackStrength × strength × callbackWeight
    expect(
      evaluateExpectation({
        ...base,
        state: makeState({ memory: [{ eventId: 'evt_ref', strength: 0.8, understood: true }] }),
        event,
      }).callbackBonus,
    ).toBeCloseTo(0.9 * 0.8 * C.exp.callbackWeight, 10)
  })

  it('callback 以外のイベントでは callbackBonus は 0', () => {
    const result = evaluateExpectation({
      traits: makeTraits(),
      state: makeState({ memory: [{ eventId: 'evt_ref', strength: 0.8, understood: true }] }),
      event: makeEvent({ eventType: 'joke', targetEventIds: ['evt_ref'] }),
      featureVector: makeFeatureVector({ callbackStrength: 0.9 }),
      coeff: C.exp,
    })
    expect(result.callbackBonus).toBe(0)
  })

  it('複数参照は understood なトレースの strength の最大値を使う（DV13）', () => {
    const result = evaluateExpectation({
      traits: makeTraits(),
      state: makeState({
        memory: [
          { eventId: 'evt_a', strength: 0.3, understood: true },
          { eventId: 'evt_b', strength: 0.9, understood: true },
          { eventId: 'evt_c', strength: 1, understood: false },
        ],
      }),
      event: makeEvent({ eventType: 'callback', targetEventIds: ['evt_a', 'evt_b', 'evt_c'] }),
      featureVector: makeFeatureVector({ callbackStrength: 1 }),
      coeff: C.exp,
    })
    expect(result.callbackBonus).toBeCloseTo(0.9 * C.exp.callbackWeight, 10)
  })
})

describe('Stage 5: appraisal', () => {
  it('攻撃性は offenseSensitivity が高く攻撃嗜好が低いほど不快を生む', () => {
    const sensitive = evaluateAppraisal({
      traits: makeTraits({
        offenseSensitivity: 1,
        humorPreferences: { ...makeTraits().humorPreferences, aggression: 0 },
      }),
      state: makeState(),
      featureVector: makeFeatureVector({ aggression: 1 }),
      format: 'manzai',
      coeff: C.appr,
    })
    const lover = evaluateAppraisal({
      traits: makeTraits({
        offenseSensitivity: 1,
        humorPreferences: { ...makeTraits().humorPreferences, aggression: 1 },
      }),
      state: makeState(),
      featureVector: makeFeatureVector({ aggression: 1 }),
      format: 'manzai',
      coeff: C.appr,
    })
    expect(sensitive.offense).toBeCloseTo(1, 10)
    expect(lover.offense).toBe(0)
    expect(sensitive.appraisal).toBeLessThan(lover.appraisal)
  })

  it('prefFit の分母が 0（嗜好対象の特徴量がすべて 0）なら prefFit = 0（DV13）', () => {
    const result = evaluateAppraisal({
      traits: makeTraits(),
      state: makeState(),
      featureVector: makeFeatureVector({
        incongruity: 0,
        wordplay: 0,
        relatability: 0,
        absurdity: 0,
        aggression: 0,
        embarrassment: 0,
        physicality: 0,
        novelty: 0,
        surprise: 0.9, // 嗜好キー空間の外は分母に影響しない
      }),
      format: 'manzai',
      coeff: C.appr,
    })
    expect(result.prefFit).toBe(0)
  })

  it('mood が高いほど評価が上がる', () => {
    const base = {
      traits: makeTraits(),
      featureVector: makeFeatureVector(),
      format: 'manzai' as const,
      coeff: C.appr,
    }
    const gloomy = evaluateAppraisal({ ...base, state: makeState({ mood: 0.2 }) })
    const cheerful = evaluateAppraisal({ ...base, state: makeState({ mood: 0.9 }) })
    expect(cheerful.appraisal).toBeGreaterThan(gloomy.appraisal)
  })
})

describe('Stage 6: amusement', () => {
  const baseInput = {
    traits: makeTraits(),
    state: makeState(),
    featureVector: makeFeatureVector(),
    delivery: makeDelivery(),
    effSurprise: 0.5,
    callbackBonus: 0,
    appraisal: 0.6,
    understood: true,
    comprehensionConfidence: 0.8,
    partialFactor: 0,
    coeff: C.amu,
  }

  it('core と合成が式どおりに計算される（wIncong / wSurprise の重み順序を固定）', () => {
    const result = evaluateAmusement({
      ...baseInput,
      state: makeState({ tension: 0, fatigue: 0 }),
      featureVector: makeFeatureVector({ incongruity: 0.6, novelty: 0.3 }),
      delivery: makeDelivery({ emotionalIntensity: 0.5, pauseAfter: 0.5 }),
      effSurprise: 0.5,
      callbackBonus: 0.1,
      appraisal: 0.6,
      comprehensionConfidence: 0.8,
    })
    // core = 0.5×0.6 + 0.35×0.5 + 0.1、gate = 0.6/(0.6+0.3)、
    // noveltyTerm = 1（noveltySeeking 0.5）、deliveryLift = 1（両項 0.5）
    const expected = (C.amu.wIncong * 0.6 + C.amu.wSurprise * 0.5 + 0.1) * (0.6 / 0.9) * 0.8
    expect(result.amusement).toBeCloseTo(expected, 10)
  })

  it('appraisalGate は単調増加の飽和関数', () => {
    expect(appraisalGate(0, C.amu.gateBias)).toBe(0)
    expect(appraisalGate(0.5, C.amu.gateBias)).toBeGreaterThan(appraisalGate(0.2, C.amu.gateBias))
    expect(appraisalGate(1, C.amu.gateBias)).toBeLessThan(1) // 飽和
  })

  it('緊張と解放: tension × reliefPotential が高いほどおかしみが増す', () => {
    const relaxed = evaluateAmusement({ ...baseInput, state: makeState({ tension: 0 }) })
    const tense = evaluateAmusement({
      ...baseInput,
      state: makeState({ tension: 0.8 }),
      featureVector: makeFeatureVector({ reliefPotential: 0.8 }),
    })
    expect(tense.amusement).toBeGreaterThan(relaxed.amusement)
  })

  it('非理解時は partialFactor がゲートになる（physicality 0 なら 0）', () => {
    const noBypass = evaluateAmusement({
      ...baseInput,
      understood: false,
      partialFactor: 0,
    })
    expect(noBypass.amusement).toBe(0)
    const withBypass = evaluateAmusement({
      ...baseInput,
      understood: false,
      partialFactor: 0.5,
    })
    expect(withBypass.amusement).toBeGreaterThan(0)
    expect(withBypass.amusement).toBeLessThan(
      evaluateAmusement(baseInput).amusement,
    )
  })

  it('疲労はおかしみを減衰させ、amusementWithoutFatigue は減衰前の値を保持する', () => {
    const fresh = evaluateAmusement({ ...baseInput, state: makeState({ fatigue: 0 }) })
    const tired = evaluateAmusement({ ...baseInput, state: makeState({ fatigue: 1 }) })
    expect(tired.amusement).toBeLessThan(fresh.amusement)
    expect(tired.amusementWithoutFatigue).toBeCloseTo(fresh.amusement, 10)
    expect(fresh.amusementWithoutFatigue).toBeCloseTo(fresh.amusement, 10)
  })
})

describe('Stage 8: expression（S5 は社会項なし）', () => {
  const baseInput = {
    traits: makeTraits(),
    state: makeState(),
    venue: makeVenueState(),
    featureVector: makeFeatureVector(),
    amusement: 0.6,
    socialBoost: 0,
    contagionPart: 0,
    coeff: C.expr,
  }

  it('I3: laughed=false なら laughIntensity = 0', () => {
    for (let seed = 0; seed < 100; seed++) {
      const result = evaluateExpression(baseInput, rngFor(seed))
      if (!result.laughed) {
        expect(result.laughIntensity).toBe(0)
        expect(result.laughDuration).toBe(0)
      } else {
        expect(result.laughIntensity).toBeGreaterThan(0)
      }
    }
  })

  it('inhibition が高いほど表出確率が下がる（決定的な式レベル検証）', () => {
    const timid = evaluateExpression(
      { ...baseInput, traits: makeTraits({ inhibition: 0.9 }) },
      rngFor(1),
    )
    const open = evaluateExpression(
      { ...baseInput, traits: makeTraits({ inhibition: 0.1 }) },
      rngFor(1),
    )
    expect(timid.laughProbability).toBeLessThan(open.laughProbability)
  })

  it('laughterReadiness が高いほど表出確率が上がる（符号・重みの方向）', () => {
    const cold = evaluateExpression(
      { ...baseInput, state: makeState({ laughterReadiness: 0 }) },
      rngFor(1),
    )
    const warmedUp = evaluateExpression(
      { ...baseInput, state: makeState({ laughterReadiness: 1 }) },
      rngFor(1),
    )
    expect(warmedUp.laughProbability).toBeGreaterThan(cold.laughProbability)
  })

  it('laughIntensity = amusement × (0.6 + 0.4 × expressiveness)（式定数の固定）', () => {
    // 表出確率を十分高くし、笑った試行で強度の厳密値を検証する
    const assertIntensity = (expressiveness: number, expected: number) => {
      for (let seed = 0; seed < 50; seed++) {
        const result = evaluateExpression(
          {
            ...baseInput,
            amusement: 0.9,
            traits: makeTraits({ inhibition: 0, expressiveness }),
            state: makeState({ laughterReadiness: 1 }),
            venue: makeVenueState({ socialPermissionToLaugh: 1 }),
          },
          rngFor(seed),
        )
        if (result.laughed) {
          expect(result.laughIntensity).toBeCloseTo(expected, 10)
          return
        }
      }
      throw new Error('50 seed 以内に表出が観測されませんでした')
    }
    assertIntensity(0, 0.9 * 0.6)
    assertIntensity(1, 0.9 * 1.0)
  })

  it('「笑ってよい」空気は抑制を緩和する（permissionRelief）', () => {
    const strict = evaluateExpression(
      { ...baseInput, venue: makeVenueState({ socialPermissionToLaugh: 0 }) },
      rngFor(1),
    )
    const permissive = evaluateExpression(
      { ...baseInput, venue: makeVenueState({ socialPermissionToLaugh: 1 }) },
      rngFor(1),
    )
    expect(permissive.inhibitionEff).toBeLessThan(strict.inhibitionEff)
    expect(permissive.laughProbability).toBeGreaterThan(strict.laughProbability)
  })

  it('reactionDelay は下限 0.05 秒で、想定帯域に収まる', () => {
    for (let seed = 0; seed < 100; seed++) {
      const result = evaluateExpression(baseInput, rngFor(seed))
      expect(result.reactionDelay).toBeGreaterThanOrEqual(0.05)
      expect(result.reactionDelay).toBeLessThanOrEqual(1.2)
    }
  })

  it('社会項なしでは socialContagionContribution は常に 0', () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(evaluateExpression(baseInput, rngFor(seed)).socialContagionContribution).toBe(0)
    }
  })
})

// ---------------------------------------------------------------------------
// 合成（evaluateReaction）: 不変条件・理由分類・決定性
// ---------------------------------------------------------------------------

describe('evaluateReaction: 不変条件', () => {
  it('I2: 同一 seed で反応が完全一致する（決定性）', () => {
    const context = makeContext()
    expect(evaluateReaction(context, rngFor(42))).toEqual(evaluateReaction(context, rngFor(42)))
  })

  it('I1: 極端な入力（全特徴量 0 / 1、極端な traits）でも NaN・範囲外が出ない', () => {
    const zeroFv = Object.fromEntries(
      Object.keys(makeFeatureVector()).map((key) => [key, 0]),
    ) as unknown as ReturnType<typeof makeFeatureVector>
    const oneFv = Object.fromEntries(
      Object.keys(makeFeatureVector()).map((key) => [key, 1]),
    ) as unknown as ReturnType<typeof makeFeatureVector>

    const extremeContexts = [
      makeContext({ event: makeEvent({ featureVector: zeroFv }) }),
      makeContext({ event: makeEvent({ featureVector: oneFv }) }),
      makeContext({
        agent: makeAgent(
          { inhibition: 1, expressiveness: 0, offenseSensitivity: 1, comedyExposure: 1 },
          { fatigue: 1, tension: 1, mood: 0, comprehensionLoad: 1 },
        ),
        event: makeEvent({ featureVector: oneFv }),
      }),
      makeContext({
        agent: makeAgent(
          { inhibition: 0, expressiveness: 1, offenseSensitivity: 0, comedyExposure: 0 },
          { fatigue: 0, tension: 0, mood: 1, laughterReadiness: 1 },
        ),
        event: makeEvent({ featureVector: oneFv }),
      }),
    ]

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

    for (const context of extremeContexts) {
      for (let seed = 0; seed < 25; seed++) {
        const reaction = evaluateReaction(context, rngFor(seed))
        for (const field of unitFields) {
          const value = reaction[field]
          expect(Number.isFinite(value), `${field}=${String(value)}`).toBe(true)
          expect(value).toBeGreaterThanOrEqual(0)
          expect(value).toBeLessThanOrEqual(1)
        }
        expect(Number.isFinite(reaction.laughDuration)).toBe(true)
        expect(reaction.laughDuration).toBeGreaterThanOrEqual(0)
        expect(Number.isFinite(reaction.reactionDelay)).toBe(true)
      }
    }
  })

  it('I1（stage 単体）: 過飽和入力でも各 stage の確率が [0,1] に収まる', () => {
    // 飽和ケース: クランプなしなら pAttend = 1×1×1 + 0.15 = 1.15 になる入力
    const saturated = evaluateAttention(
      {
        state: makeState({ attention: 1, fatigue: 0 }),
        venue: makeVenueState({ collectiveAttention: 1 }),
        featureVector: makeFeatureVector({ physicality: 1 }),
        delivery: makeDelivery({ volume: 1, gesture: 1 }),
        coeff: C.attn,
      },
      rngFor(1),
    )
    expect(saturated.pAttend).toBe(1)

    const perception = evaluatePerception(
      { seat: { row: 0, col: 0 }, rowCount: 10, delivery: makeDelivery({ volume: 1, confidence: 1 }), coeff: C.perc },
      rngFor(1),
    )
    expect(perception.pPerceive).toBeGreaterThanOrEqual(0)
    expect(perception.pPerceive).toBeLessThanOrEqual(1)

    const comprehension = evaluateComprehension(
      {
        traits: makeTraits({ comedyExposure: 1, knowledgeProfile: { general: 1, subculture: 1, wordSense: 1 } }),
        state: makeState({ comprehensionLoad: 0 }),
        featureVector: makeFeatureVector({ comprehensibility: 1 }),
        delivery: makeDelivery(),
        coeff: C.comp,
      },
      rngFor(1),
    )
    expect(comprehension.comprehensionConfidence).toBeGreaterThanOrEqual(0)
    expect(comprehension.comprehensionConfidence).toBeLessThanOrEqual(1)
  })

  it('既知解（golden）: 固定 context + 固定 seed の反応が数値まで一致する', () => {
    // サンプリング順序・各 Stage の式・定数の変更を一括検出する
    // （rng.test.ts / generate.test.ts の golden と同趣旨。意図的な変更時は
    // modelVersion を上げ、期待値を更新すること）
    const weak = evaluateReaction(makeContext(), rngFor(7))
    expect(weak).toEqual({
      agentId: 'agt_000',
      eventId: 'evt_test',
      understood: true,
      comprehensionConfidence: 0.8200000000000001,
      appraisal: 0.32999999999999996,
      amusement: 0.19618500000000003,
      offense: 0,
      surprise: 0.425,
      empathy: 0.15,
      laughProbability: 0.20190989033991347,
      laughed: false,
      laughIntensity: 0,
      laughDuration: 0,
      reactionDelay: 0.44402517185080803,
      socialContagionContribution: 0,
      primaryReason: 'understoodNotAmused',
      secondaryReasons: [],
      noLaughReason: 'understoodNotAmused',
    })

    const strong = evaluateReaction(
      makeContext({
        agent: makeAgent({ inhibition: 0.1, expressiveness: 0.9 }, { attention: 1, tension: 0.5 }),
        event: makeEvent(
          {},
          { incongruity: 1, surprise: 0.9, comprehensibility: 1, relatability: 0.8, reliefPotential: 0.6 },
          { emotionalIntensity: 0.9, pauseAfter: 0.9 },
        ),
        venue: makeVenueState({ collectiveAttention: 1, socialPermissionToLaugh: 0.8 }),
      }),
      rngFor(7),
    )
    expect(strong).toEqual({
      agentId: 'agt_000',
      eventId: 'evt_test',
      understood: true,
      comprehensionConfidence: 1,
      appraisal: 0.38,
      amusement: 0.6312247058823529,
      offense: 0,
      surprise: 0.9179999999999999,
      empathy: 0.4,
      laughProbability: 0.9872456569850143,
      laughed: true,
      laughIntensity: 0.6059757176470588,
      laughDuration: 1.1816526494117647,
      reactionDelay: 0.44402517185080803,
      socialContagionContribution: 0,
      primaryReason: 'amused',
      secondaryReasons: [],
    })
  })

  it('I3: laughed=false ⇒ laughIntensity=0 かつ noLaughReason が設定される', () => {
    const reactions = collectReactions(makeContext(), 200)
    expect(reactions.some((r) => r.laughed)).toBe(true)
    expect(reactions.some((r) => !r.laughed)).toBe(true)
    for (const reaction of reactions) {
      if (!reaction.laughed) {
        expect(reaction.laughIntensity).toBe(0)
        expect(reaction.noLaughReason).toBeDefined()
        expect(reaction.primaryReason).toBe(reaction.noLaughReason)
      } else {
        expect(reaction.noLaughReason).toBeUndefined()
        expect(reaction.primaryReason).toBe('amused')
      }
    }
  })
})

describe('evaluateReaction: 理由分類（4 つの区別 + 短絡）', () => {
  function reasonsOf(context: ReactionContext, runs = 300): Set<NoLaughReason | undefined> {
    return new Set(collectReactions(context, runs).map((r) => r.noLaughReason))
  }

  it('notAttending: 注意 0・顕著性 0 の観客は常に notAttending で短絡する', () => {
    const context = makeContext({
      agent: makeAgent({}, { attention: 0 }),
      venue: makeVenueState({ collectiveAttention: 0 }),
      event: makeEvent({}, { physicality: 0 }, { volume: 0, gesture: 0 }),
    })
    const reactions = collectReactions(context, 50)
    for (const reaction of reactions) {
      expect(reaction.noLaughReason).toBe('notAttending')
      expect(reaction.amusement).toBe(0)
      expect(reaction.understood).toBe(false)
    }
  })

  it('notPerceived: 音量 0 では知覚に失敗する観客が現れる', () => {
    const context = makeContext({
      agent: makeAgent({}, { attention: 1 }),
      venue: makeVenueState({ collectiveAttention: 1 }),
      // 注意は必ず通る（attention=1・collectiveAttention=1）が、volume 0 で知覚しにくい
      event: makeEvent({}, { physicality: 0.5 }, { volume: 0, gesture: 0.5 }),
    })
    const reasons = reasonsOf(context)
    expect(reasons.has('notPerceived')).toBe(true)
  })

  it('notUnderstood: 理解不能なネタ（前提知識依存 × 知識なし × 視聴経験なし）', () => {
    const context = makeContext({
      agent: makeAgent(
        { comedyExposure: 0, knowledgeProfile: { general: 0, subculture: 0, wordSense: 0 } },
        { attention: 1 },
      ),
      venue: makeVenueState({ collectiveAttention: 1 }),
      event: makeEvent({}, { comprehensibility: 0, knowledgeDependency: 1, physicality: 0 }),
    })
    const reactions = collectReactions(context, 300)
    // 知覚は確率的（sigmoid は 1 に届かない）ため、Stage 3 まで到達した反応で検証する
    const reachedComprehension = reactions.filter(
      (r) => !r.laughed && r.noLaughReason !== 'notAttending' && r.noLaughReason !== 'notPerceived',
    )
    expect(reachedComprehension.length).toBeGreaterThan(0)
    for (const reaction of reachedComprehension) {
      expect(reaction.noLaughReason).toBe('notUnderstood')
      expect(reaction.understood).toBe(false)
    }
  })

  it('offended: 攻撃性の高いネタ × 高感受性 × 攻撃嫌い', () => {
    const context = makeContext({
      agent: makeAgent(
        {
          offenseSensitivity: 1,
          humorPreferences: { ...makeTraits().humorPreferences, aggression: 0 },
        },
        { attention: 1 },
      ),
      venue: makeVenueState({ collectiveAttention: 1 }),
      event: makeEvent(
        {},
        { aggression: 1, embarrassment: 0.5, incongruity: 0.1, surprise: 0.1, comprehensibility: 1 },
      ),
    })
    const reactions = collectReactions(context, 300)
    const notLaughed = reactions.filter((r) => !r.laughed && r.understood)
    expect(notLaughed.length).toBeGreaterThan(0)
    for (const reaction of notLaughed) {
      expect(reaction.noLaughReason).toBe('offended')
      expect(reaction.offense).toBeGreaterThan(reaction.amusement)
    }
  })

  // -------------------------------------------------------------------------
  // offense の絶対下限 metric.offenseFloor（DV37）
  // -------------------------------------------------------------------------
  //
  // 「offense > amusement」だけで判定していた頃は、amusement がほぼ 0 のイベント
  // （silence の「（間）」等）で無視できる大きさの offense でも 'offended' になり、
  // offenseRate が「おかしみがゼロだった比率」を測る指標に化けていた。

  /** 攻撃性ゼロ・ごく僅かな embarrassment だけを持つ「不快ではない」イベント */
  function makeHarmlessContext(coeff = C) {
    return makeContext({
      agent: makeAgent({ offenseSensitivity: 0.45 }, { attention: 1 }),
      venue: makeVenueState({ collectiveAttention: 1 }),
      event: makeEvent(
        {},
        {
          aggression: 0,
          embarrassment: 0.1,
          incongruity: 0,
          surprise: 0,
          comprehensibility: 1,
          absurdity: 0,
          relatability: 0,
          wordplay: 0,
          physicality: 0,
        },
      ),
      coeff,
    })
  }

  it('offense が下限未満なら offended と判定しない（amusement をわずかに上回っていても）', () => {
    const reactions = collectReactions(makeHarmlessContext(), 300)
    const understoodNotLaughed = reactions.filter((r) => !r.laughed && r.understood)
    expect(understoodNotLaughed.length).toBeGreaterThan(0)

    // 前提の確認: offense は下限未満だが amusement は上回っている
    //（＝旧実装なら offended になっていた状況であることを保証する）
    const wouldHaveBeenOffended = understoodNotLaughed.filter(
      (r) => r.offense > r.amusement && r.offense < C.metric.offenseFloor,
    )
    expect(wouldHaveBeenOffended.length).toBeGreaterThan(0)
    for (const reaction of wouldHaveBeenOffended) {
      expect(reaction.noLaughReason).not.toBe('offended')
    }
  })

  it('負のコントロール: offenseFloor を 0 に戻すと同じ状況で offended が復活する', () => {
    // 上のテストが「下限が効いていること」を見ていて、単に offended が出ない条件を
    // 引いただけではないことを示す（下限以外は完全に同一の入力）。
    const withoutFloor = {
      ...C,
      metric: { ...C.metric, offenseFloor: 0 },
    }
    const reactions = collectReactions(makeHarmlessContext(withoutFloor), 300)
    const offended = reactions.filter((r) => r.noLaughReason === 'offended')
    expect(offended.length).toBeGreaterThan(0)
    // 復活した offended はすべて下限未満＝本来 offended であるべきでないもの
    for (const reaction of offended) {
      expect(reaction.offense).toBeLessThan(C.metric.offenseFloor)
    }
  })

  it('下限以上なら従来どおり offended（下限は不快の実量がある場合を潰さない）', () => {
    const context = makeContext({
      agent: makeAgent(
        {
          offenseSensitivity: 1,
          humorPreferences: { ...makeTraits().humorPreferences, aggression: 0 },
        },
        { attention: 1 },
      ),
      venue: makeVenueState({ collectiveAttention: 1 }),
      event: makeEvent(
        {},
        { aggression: 1, embarrassment: 0.5, incongruity: 0.1, surprise: 0.1, comprehensibility: 1 },
      ),
    })
    const offended = collectReactions(context, 300).filter((r) => r.noLaughReason === 'offended')
    expect(offended.length).toBeGreaterThan(0)
    for (const reaction of offended) {
      expect(reaction.offense).toBeGreaterThanOrEqual(C.metric.offenseFloor)
    }
  })

  it('表出した観客の secondaryReasons にも同じ下限が効く（表出の有無で基準を変えない）', () => {
    const laughed = collectReactions(makeHarmlessContext(), 300).filter((r) => r.laughed)
    expect(laughed.length).toBeGreaterThan(0)
    for (const reaction of laughed) {
      if (reaction.offense < C.metric.offenseFloor) {
        expect(reaction.secondaryReasons).not.toContain('offended')
      }
    }
    // 負のコントロール: 下限 0 なら同じ観客に 'offended' が付く
    const withoutFloor = { ...C, metric: { ...C.metric, offenseFloor: 0 } }
    const laughedNoFloor = collectReactions(makeHarmlessContext(withoutFloor), 300).filter(
      (r) => r.laughed && r.offense > r.amusement,
    )
    expect(laughedNoFloor.length).toBeGreaterThan(0)
    expect(laughedNoFloor.some((r) => r.secondaryReasons.includes('offended'))).toBe(true)
  })

  it('suppressed: 面白いのに笑わない（強い抑制 × 硬い場）', () => {
    const context = makeContext({
      agent: makeAgent(
        { inhibition: 1, expressiveness: 0 },
        { attention: 1 },
      ),
      venue: makeVenueState({ collectiveAttention: 1, socialPermissionToLaugh: 0 }),
      event: makeEvent(
        {},
        { incongruity: 1, surprise: 0.9, comprehensibility: 1, relatability: 0.8 },
        { emotionalIntensity: 0.9, pauseAfter: 0.9 },
      ),
    })
    const reactions = collectReactions(context, 300)
    const suppressed = reactions.filter((r) => r.noLaughReason === 'suppressed')
    expect(suppressed.length).toBeGreaterThan(0)
    for (const reaction of suppressed) {
      expect(reaction.amusement).toBeGreaterThanOrEqual(C.metric.amusedThreshold)
      expect(reaction.laughed).toBe(false)
    }
  })

  it('fatigued: 疲労がなければ閾値を超えていたおかしみの減衰', () => {
    // 'fatigued' が出るのは「疲労なしなら θ 以上、疲労ありで θ 未満」という
    // 狭い帯域だけ。ネタの強さを 1 点に決め打ちすると θ を変えた瞬間に帯域から
    // 外れる（DV29 で θ 0.35 → 0.25 にしたとき実際に外れた）ため、
    // **強さを掃引して帯域に入る点があること**を表明する形にしてある。
    const fatigued: AudienceReaction[] = []
    for (const incongruity of [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) {
      const context = makeContext({
        agent: makeAgent({}, { attention: 1, fatigue: 1 }),
        venue: makeVenueState({ collectiveAttention: 1 }),
        event: makeEvent(
          {},
          { incongruity, surprise: incongruity * 0.8, comprehensibility: 1, relatability: 0.8 },
          { emotionalIntensity: 0.9, pauseAfter: 0.9 },
        ),
      })
      fatigued.push(
        ...collectReactions(context, 300).filter((r) => r.noLaughReason === 'fatigued'),
      )
    }
    expect(fatigued.length).toBeGreaterThan(0)
    for (const reaction of fatigued) {
      expect(reaction.amusement).toBeLessThan(C.metric.amusedThreshold)
      expect(reaction.understood).toBe(true)
    }
  })

  it('understoodNotAmused: 理解したが面白くない（弱いネタ × 疲労なし）', () => {
    const context = makeContext({
      agent: makeAgent({}, { attention: 1, fatigue: 0 }),
      venue: makeVenueState({ collectiveAttention: 1 }),
      event: makeEvent({}, { incongruity: 0.05, surprise: 0, comprehensibility: 1, relatability: 0 }),
    })
    const reactions = collectReactions(context, 300)
    const bored = reactions.filter((r) => !r.laughed && r.understood)
    expect(bored.length).toBeGreaterThan(0)
    for (const reaction of bored) {
      expect(reaction.noLaughReason).toBe('understoodNotAmused')
    }
  })
})
