/**
 * 0.11.0 の追加（理解の段階で入力の理解しやすさをどれだけ使うかの `comp.comprehensibilityWeight`、
 * docs/deviations.md DV44）のテスト。
 * - 既定係数（w=1）では 0.10.0 と同じ（係数を省略しても同じ）
 * - w を下げると、分かりにくい文ほど理解の確かさが上がり、w=0 で理解しやすさによる差が消える
 * - スキーマが新しい係数を受け付け、0〜1 の外を拒む
 * - m1LengthCoefficients がスキーマを通り、合わせた値と一致する
 */
import { describe, expect, it } from 'vitest'
import { modelCoefficientsSchema } from '../schemas/coefficients'
import { defaultCoefficients } from '../simulation/models/coefficients'
import { M1_LENGTH_FIT, m1LengthCoefficients, m1RoleCoefficients } from '../simulation/models/coefficientsM1'
import { evaluateComprehension } from '../simulation/pipeline/comprehension'
import { createRng, RNG_STREAMS } from '../simulation/rng/rng'
import { makeDelivery, makeFeatureVector, makeState, makeTraits } from './helpers/pipelineFixtures'

const C = defaultCoefficients

function confidence(coeff: typeof C.comp, comprehensibility: number): number {
  return evaluateComprehension(
    {
      traits: makeTraits(),
      state: makeState({ comprehensionLoad: 0 }),
      featureVector: makeFeatureVector({ comprehensibility, knowledgeDependency: 0, culturalDependency: 0 }),
      delivery: makeDelivery(),
      coeff,
    },
    createRng(1, RNG_STREAMS.agent('agt_000')),
  ).comprehensionConfidence
}

describe('0.11.0 の理解しやすさの重みは既定係数では無効（0.10.0 と同じ）', () => {
  it('既定値は 1', () => {
    expect(C.comp.comprehensibilityWeight).toBe(1)
  })
  it('係数を省略しても既定と同じ（旧保存設定の互換）', () => {
    const { comprehensibilityWeight: _omit, ...rest } = C.comp
    for (const c of [0, 0.3, 0.5, 0.9, 1]) {
      expect(confidence(rest, c)).toBe(confidence(C.comp, c))
    }
  })
})

describe('重みを下げると分かりにくい文の理解が上がる', () => {
  it('w を下げるほど、分かりにくい文（c=0.5）の理解の確かさが上がる', () => {
    const v = [1, 0.75, 0.5, 0.25, 0].map((w) => confidence({ ...C.comp, comprehensibilityWeight: w }, 0.5))
    for (let i = 1; i < v.length; i++) expect(v[i]).toBeGreaterThan(v[i - 1] as number)
  })
  it('w=0 では理解しやすさによる差がない', () => {
    const zero = { ...C.comp, comprehensibilityWeight: 0 }
    expect(confidence(zero, 0.2)).toBeCloseTo(confidence(zero, 0.9), 12)
  })
  it('c=1 の文は w によらず同じ', () => {
    for (const w of [0, 0.5, 1]) {
      expect(confidence({ ...C.comp, comprehensibilityWeight: w }, 1)).toBeCloseTo(confidence(C.comp, 1), 12)
    }
  })
})

describe('スキーマと M-1 の係数セット', () => {
  it('スキーマは comprehensibilityWeight を受け付け、0〜1 の外を拒む', () => {
    expect(modelCoefficientsSchema.safeParse(C).success).toBe(true)
    for (const bad of [-0.1, 1.1]) {
      const c = { ...C, comp: { ...C.comp, comprehensibilityWeight: bad } }
      expect(modelCoefficientsSchema.safeParse(c).success).toBe(false)
    }
  })
  it('m1LengthCoefficients はスキーマを通り、合わせた値と一致する', () => {
    expect(modelCoefficientsSchema.safeParse(m1LengthCoefficients).success).toBe(true)
    for (const [key, value] of Object.entries(M1_LENGTH_FIT)) {
      const [group, name] = key.split('.') as [keyof typeof m1LengthCoefficients, string]
      expect((m1LengthCoefficients[group] as unknown as Record<string, number>)[name]).toBe(value)
    }
  })
  it('既定係数と前回の M-1 セットは変わっていない', () => {
    expect(C.comp.comprehensibilityWeight).toBe(1)
    expect(m1RoleCoefficients.comp.comprehensibilityWeight).toBe(1)
  })
})
