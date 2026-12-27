/**
 * 1.2.0 の M-1 アンサンブル（docs/deviations.md DV48）のテスト。
 * - 順位の平均：同点は平均順位、2 つの百分位の平均になる
 * - 旧エンジンの値は決まった seed で決定的、群衆エンジンは乱数を使わない
 * - 群衆エンジンの回（roomOffset・actSd）は台本の中の順位を変えない（回の引数を持たない理由）
 * - 既定の係数は変わらない（呼んだときだけ動く）
 */
import { describe, expect, it } from 'vitest'
import { crowdExpectedDetection } from '../simulation/crowd/crowdModel'
import { crowdLines, percentileRanks } from '../simulation/crowd/features'
import {
  combineByRank,
  M1_ENSEMBLE_SETTING,
  m1EnsembleScores,
  m1LegacyRates,
} from '../simulation/ensemble/m1Ensemble'
import { defaultCoefficients, MODEL_VERSION } from '../simulation/models/coefficients'
import { M1_ROUNDS, m1CrowdFitFor } from '../simulation/models/coefficientsM1'
import type { Script } from '../simulation/models/types'
import { SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'

const scored: Script = structuredClone(SCRIPT_PRESET_RUSUBAN.script)
scored.events.forEach((e, k) => {
  e.claude = { role: k % 3 === 0 ? 'boke' : 'other', laugh: (k * 7) % 11 }
})

describe('M-1 アンサンブル（1.2.0、DV48）', () => {
  it('modelVersion は 1.2.0 以降（1.3.0 で LightGBM の型、1.4.0 で軽い LightGBM を追加）', () => {
    expect(MODEL_VERSION).toBe('cas-model-1.4.0')
  })

  it('2 つの百分位の平均になり、同点は平均順位', () => {
    const ids = ['a', 'b', 'c', 'd']
    const legacy = new Map([['a', 0.1], ['b', 0.3], ['c', 0.3], ['d', 0.9]])
    const crowd = new Map([['a', 0.4], ['b', 0.1], ['c', 0.2], ['d', 0.3]])
    const out = combineByRank(ids, legacy, crowd)
    expect(out.map((r) => r.legacyRank)).toEqual([0.25, 0.625, 0.625, 1])
    expect(out.map((r) => r.crowdRank)).toEqual([1, 0.25, 0.5, 0.75])
    expect(out.map((r) => r.ensemble)).toEqual([0.625, 0.4375, 0.5625, 0.875])
    expect(out[3]!.legacyRate).toBe(0.9)
    expect(out[0]!.crowdExpected).toBe(0.4)
  })

  it('文は silence を除いた時間順で、値は 0〜1', () => {
    const out = m1EnsembleScores(scored, [101])
    expect(out.map((r) => r.eventId)).toEqual(crowdLines(scored.events).map((e) => e.id))
    for (const r of out) {
      for (const v of [r.legacyRank, r.crowdRank, r.ensemble, r.legacyRate, r.crowdExpected]) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(1)
      }
    }
  })

  it('旧エンジンの値は決まった seed で同じになり、seed を変えると変わる', () => {
    const a = m1LegacyRates(scored, [101, 202])
    const b = m1LegacyRates(scored, [101, 202])
    const c = m1LegacyRates(scored, [303, 404])
    expect([...a]).toEqual([...b])
    expect([...a].some(([id, v]) => v !== c.get(id))).toBe(true)
  })

  it('既定は 5 つの seed（M-1 の検証と同じ）', () => {
    expect(M1_ENSEMBLE_SETTING.seeds).toEqual([101, 202, 303, 404, 505])
  })

  it('群衆エンジンの回は台本の中の順位を変えない', () => {
    const ids = crowdLines(scored.events).map((e) => e.id)
    const ranks = M1_ROUNDS.map((round) => {
      const m = crowdExpectedDetection(scored, m1CrowdFitFor(round, 'claude'))
      return percentileRanks(ids.map((id) => m.get(id)))
    })
    for (const r of ranks.slice(1)) {
      r.forEach((v, i) => expect(v).toBeCloseTo(ranks[0]![i]!, 12))
    }
  })

  it('既定の係数は変えない（crowd を持たず、M-1 の値でもない）', () => {
    expect(defaultCoefficients.crowd).toBeUndefined()
  })
})
