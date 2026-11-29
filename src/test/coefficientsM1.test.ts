/**
 * 0.9.0 の式の追加（docs/deviations.md DV42）と M-1 準々決勝で合わせた係数セットのテスト。
 * - 既定係数では 4 つの追加がすべて無効（0.8.0 と同じ値になる）こと
 * - 各項が意図した向きに効くこと（数値ではなく向きを固定する。validation_plan §3 の方針）
 * - m1QfCoefficients がスキーマを通り、4 つのずれが直る向きになっていること
 */
import { describe, expect, it } from 'vitest'
import { modelCoefficientsSchema } from '../schemas/coefficients'
import { defaultCoefficients } from '../simulation/models/coefficients'
import { M1_QF_FIT, m1QfCoefficients } from '../simulation/models/coefficientsM1'
import { evaluateAmusement } from '../simulation/pipeline/amusement'
import { evaluateExpression, warmupTerm } from '../simulation/pipeline/expression'
import { tickVenueState } from '../simulation/pipeline/venueUpdate'
import { createRng, RNG_STREAMS } from '../simulation/rng/rng'
import {
  makeDelivery,
  makeFeatureVector,
  makeState,
  makeTraits,
  makeVenueState,
} from './helpers/pipelineFixtures'

const C = defaultCoefficients
const M = m1QfCoefficients

function amusement(coeff: typeof C.amu, cognitiveLoad: number, incongruity = 0.5): number {
  return evaluateAmusement({
    traits: makeTraits(),
    state: makeState({ tension: 0, fatigue: 0 }),
    featureVector: makeFeatureVector({ incongruity, cognitiveLoad }),
    delivery: makeDelivery({ emotionalIntensity: 0.5, pauseAfter: 0.5 }),
    effSurprise: 0.4,
    callbackBonus: 0,
    appraisal: 0.6,
    understood: true,
    comprehensionConfidence: 0.8,
    partialFactor: 0,
    coeff,
  }).amusement
}

function laughProbability(coeff: typeof C.expr, progress: number | undefined): number {
  return evaluateExpression(
    {
      traits: makeTraits(),
      state: makeState(),
      venue: makeVenueState(),
      featureVector: makeFeatureVector(),
      amusement: 0.2,
      socialBoost: 0,
      contagionPart: 0,
      progress,
      coeff,
    },
    createRng(1, RNG_STREAMS.agent('a')),
  ).laughProbability
}

function permissionAfter(coeff: typeof C.venue, seconds: number): number {
  let state = makeVenueState({ socialPermissionToLaugh: 0.35 })
  for (let t = 0; t < seconds / 0.25; t++) {
    state = tickVenueState({
      state,
      traits: { capacity: 180, intimacy: 0.4, baselineWarmth: 0.35, contextLabel: 'contest' },
      currentLaughLevel: 0,
      laughersFraction: 0.02,
      meanAgentAttention: 0.7,
      tensionBuildSum: 0,
      tickSeconds: 0.25,
      coeff,
      saturationBias: C.soc.saturationBias,
    })
  }
  return state.socialPermissionToLaugh
}

describe('0.9.0 の追加は既定係数では無効（0.8.0 と同じ）', () => {
  it('既定値が 0.8.0 相当', () => {
    expect(C.amu.coreGain).toBe(1)
    expect(C.amu.elaborationWeight).toBe(0)
    expect(C.expr.warmupGain).toBe(0)
    expect(C.venue.permissionFloorShare).toBe(0)
  })

  it('cognitiveLoad はおかしみに直接効かない（作り込み項 0）', () => {
    expect(amusement(C.amu, 0.9)).toBeCloseTo(amusement(C.amu, 0.1), 12)
  })

  it('温まり項は 0、進みを渡しても表出確率は変わらない', () => {
    expect(warmupTerm(1, C.expr)).toBe(0)
    expect(laughProbability(C.expr, 0.9)).toBe(laughProbability(C.expr, undefined))
  })

  it('笑ってよい空気は床なしで表出者比率へ下がる', () => {
    expect(permissionAfter(C.venue, 60)).toBeLessThan(0.05)
  })
})

describe('0.9.0 の各項の向き', () => {
  it('warmupTerm は 0 から warmupGain まで単調に増える（rate 0 は直線）', () => {
    const expr = { ...C.expr, warmupGain: 2, warmupRate: 3 }
    expect(warmupTerm(0, expr)).toBeCloseTo(0, 12)
    expect(warmupTerm(1, expr)).toBeCloseTo(2, 12)
    expect(warmupTerm(0.5, expr)).toBeGreaterThan(1) // 凹（早めに温まる）
    expect(warmupTerm(0.5, { ...expr, warmupRate: 0 })).toBeCloseTo(1, 12)
    expect(warmupTerm(2, expr)).toBeCloseTo(2, 12) // 進みは 0..1 に丸める
  })

  it('温まりがあると、後ろのイベントほど表出確率が高い', () => {
    const expr = { ...C.expr, warmupGain: 1.5 }
    expect(laughProbability(expr, 0.8)).toBeGreaterThan(laughProbability(expr, 0.1))
  })

  it('作り込み項が正なら、cognitiveLoad が高いほどおかしみが高い', () => {
    const amu = { ...C.amu, elaborationWeight: 0.3 }
    expect(amusement(amu, 0.8)).toBeGreaterThan(amusement(amu, 0.2))
  })

  it('coreGain はおかしみを比例で大きくする', () => {
    const a1 = amusement(C.amu, 0.3, 0.3)
    const a2 = amusement({ ...C.amu, coreGain: 2 }, 0.3, 0.3)
    expect(a2).toBeCloseTo(Math.min(1, 2 * a1), 12)
  })

  it('床があると、笑ってよい空気は baselineWarmth × 床 より下がらない', () => {
    const venue = { ...C.venue, permissionFloorShare: 1 }
    expect(permissionAfter(venue, 120)).toBeCloseTo(0.35, 6)
  })
})

describe('m1QfCoefficients（M-1 準々決勝で合わせた係数）', () => {
  it('スキーマを通り、modelVersion は既定と同じ', () => {
    expect(modelCoefficientsSchema.safeParse(M).success).toBe(true)
    expect(M.modelVersion).toBe(C.modelVersion)
  })

  it('合わせた値が係数セットに入っている', () => {
    for (const [path, value] of Object.entries(M1_QF_FIT)) {
      const [group, key] = path.split('.') as [keyof typeof M, string]
      expect((M[group] as unknown as Record<string, number>)[key]).toBe(value)
    }
  })

  it('始まりからの下がりを止める床と、温まりが入っている', () => {
    expect(M.venue.permissionFloorShare).toBe(1)
    expect(M.expr.warmupGain ?? 0).toBeGreaterThan(0)
  })

  it('既定係数そのものは書き換えていない', () => {
    expect(M).not.toBe(C)
    expect(C.amu.coreGain).toBe(1)
    expect(C.venue.permissionFloorShare).toBe(0)
  })
})
