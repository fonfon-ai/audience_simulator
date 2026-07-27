/**
 * 文化別係数ラッパの検証（DV34）。
 *
 * 現時点の契約は「**挙動を一切変えない**」こと。`CultureId` は 'universal' のみで、
 * どの経路から引いても `defaultCoefficients` と**同一オブジェクト**が返る。
 * ここを固定しておかないと、将来 CultureId を増やしたときに
 * 「既定の係数が別物にすり替わっていた」という退行に気づけない。
 */
import { describe, expect, it } from 'vitest'
import {
  coefficientsByCulture,
  coefficientsForCulture,
  defaultCoefficients,
  DEFAULT_CULTURE_ID,
  MODEL_VERSION,
} from '../simulation/models/coefficients'

describe('文化別係数ラッパ（DV34）', () => {
  it('既定は defaultCoefficients と同一オブジェクト（コピーでも等価物でもない）', () => {
    expect(coefficientsForCulture()).toBe(defaultCoefficients)
    expect(coefficientsForCulture(DEFAULT_CULTURE_ID)).toBe(defaultCoefficients)
    expect(coefficientsByCulture[DEFAULT_CULTURE_ID]).toBe(defaultCoefficients)
  })

  it('登録簿は CultureId を全域で覆う（キー漏れがない）', () => {
    // Record<CultureId, ...> は型で全域性を強制するが、実体の件数もここで固定する。
    expect(Object.keys(coefficientsByCulture)).toEqual(['universal'])
  })

  it('ラップしても modelVersion は変わらない（結果に記録される識別子）', () => {
    expect(coefficientsForCulture().modelVersion).toBe(MODEL_VERSION)
  })
})
