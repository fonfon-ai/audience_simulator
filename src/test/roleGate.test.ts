/**
 * 0.10.0 の追加（文の種類で笑いの出方を変える `amu.nonPunchGain`、docs/deviations.md DV43）のテスト。
 * - 既定係数（nonPunchGain=1）では種類によらず倍率 1（0.9.0 と同じ）
 * - 倍率を下げると笑いどころでない種類だけおかしみが下がり、ボケ・ツッコミは変わらない
 * - スキーマが新しい係数を受け付け、負の値を拒む
 * - m1RoleCoefficients がスキーマを通り、合わせた値と一致する
 */
import { describe, expect, it } from 'vitest'
import { modelCoefficientsSchema } from '../schemas/coefficients'
import { defaultCoefficients } from '../simulation/models/coefficients'
import { M1_ROLE_FIT, m1RoleCoefficients } from '../simulation/models/coefficientsM1'
import type { EventType } from '../simulation/models/types'
import { evaluateAmusement, NON_PUNCH_EVENT_TYPES, roleFactor } from '../simulation/pipeline/amusement'
import { makeDelivery, makeFeatureVector, makeState, makeTraits } from './helpers/pipelineFixtures'

const C = defaultCoefficients

function amusement(coeff: typeof C.amu, eventType: EventType | undefined): number {
  return evaluateAmusement({
    traits: makeTraits(),
    state: makeState({ tension: 0, fatigue: 0 }),
    featureVector: makeFeatureVector({ incongruity: 0.6 }),
    delivery: makeDelivery({ emotionalIntensity: 0.5, pauseAfter: 0.5 }),
    effSurprise: 0.5,
    callbackBonus: 0,
    appraisal: 0.6,
    understood: true,
    comprehensionConfidence: 0.8,
    partialFactor: 0,
    coeff,
    eventType,
  }).amusement
}

const ALL_TYPES: EventType[] = [
  'setup',
  'premise',
  'exposition',
  'joke',
  'tsukkomi',
  'callback',
  'reveal',
  'escalation',
  'actOut',
  'silence',
  'transition',
  'ending',
]

describe('0.10.0 の種類の倍率は既定係数では無効（0.9.0 と同じ）', () => {
  it('既定値は 1', () => {
    expect(C.amu.nonPunchGain).toBe(1)
  })
  it('既定係数ではすべての種類で倍率 1、おかしみも種類なしと同じ', () => {
    const none = amusement(C.amu, undefined)
    for (const t of ALL_TYPES) {
      expect(roleFactor(t, C.amu)).toBe(1)
      expect(amusement(C.amu, t)).toBe(none)
    }
  })
  it('係数を省略しても倍率 1（旧保存設定の互換）', () => {
    const { nonPunchGain: _omit, ...rest } = C.amu
    expect(roleFactor('setup', rest)).toBe(1)
  })
})

describe('倍率を下げると笑いどころでない種類だけ下がる', () => {
  const low = { ...C.amu, nonPunchGain: 0.3 }
  it('笑いどころでない種類は下がり、ほかは変わらない', () => {
    const base = amusement(C.amu, 'joke')
    for (const t of ALL_TYPES) {
      if (NON_PUNCH_EVENT_TYPES.has(t)) {
        expect(amusement(low, t)).toBeLessThan(base)
        expect(amusement(low, t)).toBeCloseTo(base * 0.3, 10)
      } else {
        expect(amusement(low, t)).toBe(base)
      }
    }
  })
  it('倍率 0 で前振りのおかしみは 0', () => {
    expect(amusement({ ...C.amu, nonPunchGain: 0 }, 'setup')).toBe(0)
  })
  it('笑いどころでない種類は setup / premise / exposition / silence / transition', () => {
    expect([...NON_PUNCH_EVENT_TYPES].sort()).toEqual(
      ['exposition', 'premise', 'setup', 'silence', 'transition'].sort(),
    )
  })
})

describe('スキーマと M-1 の係数セット', () => {
  it('スキーマは nonPunchGain を受け付け、負の値を拒む', () => {
    expect(modelCoefficientsSchema.safeParse(C).success).toBe(true)
    const bad = { ...C, amu: { ...C.amu, nonPunchGain: -0.1 } }
    expect(modelCoefficientsSchema.safeParse(bad).success).toBe(false)
  })
  it('m1RoleCoefficients はスキーマを通り、合わせた値と一致する', () => {
    expect(modelCoefficientsSchema.safeParse(m1RoleCoefficients).success).toBe(true)
    for (const [key, value] of Object.entries(M1_ROLE_FIT)) {
      const [group, name] = key.split('.') as [keyof typeof m1RoleCoefficients, string]
      expect((m1RoleCoefficients[group] as unknown as Record<string, number>)[name]).toBe(value)
    }
  })
  it('既定係数は変わっていない', () => {
    expect(C.amu.nonPunchGain).toBe(1)
    expect(m1RoleCoefficients.amu).not.toBe(C.amu)
  })
})
