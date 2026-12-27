import { describe, expect, it } from 'vitest'
import { defaultCoefficients } from '../simulation/models/coefficients'
import {
  compareConditions,
  runMonteCarlo,
  type MonteCarloInput,
  type RunCondition,
} from '../simulation/monteCarlo'
import { findAudienceTypePreset } from '../simulation/presets/audiencePresets'
import { findVenuePreset } from '../simulation/presets/venuePresets'
import { SCRIPT_PRESET_NAVI } from '../simulation/presets/scriptPresets'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import {
  compareConditionsIncremental,
  conditionDigest,
  resolveRunCondition,
  runMonteCarloIncremental,
  summarizeCondition,
} from '../features/monteCarlo/monteCarloRun'

/** 既定 config の台本（日本語の既定は「人生ナビ」） */
const SCRIPT = SCRIPT_PRESET_NAVI.script

function condition(overrides: Partial<RunCondition> = {}): RunCondition {
  const audiencePreset = findAudienceTypePreset('aud_general_theater')
  const venuePreset = findVenuePreset('ven_large_hall')
  if (!audiencePreset || !venuePreset) throw new Error('preset missing')
  return {
    script: SCRIPT,
    audienceTypePreset: audiencePreset,
    audienceRegionPreset: null,
    audienceSize: 8,
    venuePreset,
    coeff: defaultCoefficients,
    ...overrides,
  }
}

// ---------------------------------------------------------------------------
// 等価性: 中断しなければ S8 の runMonteCarlo / compareConditions と完全一致
// （統計・ペア差分の実装は S8 を流用しているため deepEqual が必須）
// ---------------------------------------------------------------------------

describe('runMonteCarloIncremental: runMonteCarlo との等価性', () => {
  it('最後まで回すと runMonteCarlo と deepEqual（seeds / perRun / stats）', async () => {
    const input: MonteCarloInput = { ...condition(), runs: 5, baseSeed: 42 }
    const inc = await runMonteCarloIncremental(input, { yieldEvery: 0 })
    expect(inc.aborted).toBe(false)
    expect(inc.completed).toBe(5)
    expect(inc.result).toEqual(runMonteCarlo(input))
  })

  it('進捗コールバックが 1..runs で呼ばれる', async () => {
    const seen: number[] = []
    await runMonteCarloIncremental(
      { ...condition(), runs: 4, baseSeed: 1 },
      { yieldEvery: 0, onProgress: (completed) => seen.push(completed) },
    )
    expect(seen).toEqual([1, 2, 3, 4])
  })

  it('shouldAbort で途中停止し、完了分だけで集計する', async () => {
    let checks = 0
    const out = await runMonteCarloIncremental(
      { ...condition(), runs: 10, baseSeed: 1 },
      { yieldEvery: 0, shouldAbort: () => ++checks > 3 },
    )
    expect(out.aborted).toBe(true)
    expect(out.completed).toBe(3)
    expect(out.result.runs).toBe(3)
    expect(out.result.seeds).toHaveLength(3)
    expect(out.result.perRun.laughDensity).toHaveLength(3)
    // 完了 3 run 分の集計は、runs=3 の完走結果と一致する
    const ref = runMonteCarlo({ ...condition(), runs: 3, baseSeed: 1 })
    expect(out.result).toEqual(ref)
  })

  it('runs が 0・非整数なら例外', async () => {
    await expect(runMonteCarloIncremental({ ...condition(), runs: 0, baseSeed: 1 })).rejects.toThrow()
    await expect(
      runMonteCarloIncremental({ ...condition(), runs: 1.5, baseSeed: 1 }),
    ).rejects.toThrow()
  })
})

describe('compareConditionsIncremental: compareConditions との等価性', () => {
  it('最後まで回すと compareConditions と deepEqual', async () => {
    const a = condition()
    const b = condition({ audienceSize: 12 })
    const inc = await compareConditionsIncremental(a, b, 5, 42, { yieldEvery: 0 })
    expect(inc.aborted).toBe(false)
    expect(inc.comparison).toEqual(compareConditions(a, b, 5, 42))
  })

  it('中断すると完了分だけで集計（compareConditions の短い runs と一致）', async () => {
    let checks = 0
    const a = condition()
    const b = condition({ audienceSize: 12 })
    const out = await compareConditionsIncremental(a, b, 10, 7, {
      yieldEvery: 0,
      shouldAbort: () => ++checks > 4,
    })
    expect(out.completed).toBe(4)
    expect(out.comparison).toEqual(compareConditions(a, b, 4, 7))
  })
})

// ---------------------------------------------------------------------------
// resolveRunCondition / summarizeCondition / conditionDigest
// ---------------------------------------------------------------------------

describe('resolveRunCondition', () => {
  it('既定 config を RunCondition に解決する', () => {
    const r = resolveRunCondition(makeDefaultConfig())
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.condition.audienceSize).toBe(makeDefaultConfig().audienceSpec.size)
      expect(r.condition.script.title).toBe(SCRIPT.title)
    }
  })

  it('未知プリセットはエラーを返す', () => {
    const cfg = makeDefaultConfig()
    cfg.audienceSpec.typePresetId = 'aud_does_not_exist'
    const r = resolveRunCondition(cfg)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/観客プリセット/)
  })
})

describe('conditionDigest', () => {
  it('同一条件は同一指紋、条件変更で指紋が変わる', () => {
    const base = resolveRunCondition(makeDefaultConfig())
    const same = resolveRunCondition(makeDefaultConfig())
    expect(base.ok && same.ok).toBe(true)
    if (!base.ok || !same.ok) return
    const d0 = conditionDigest(base.condition)
    expect(conditionDigest(same.condition)).toBe(d0)

    const bigger = makeDefaultConfig()
    bigger.audienceSpec.size += 1
    const r = resolveRunCondition(bigger)
    if (r.ok) expect(conditionDigest(r.condition)).not.toBe(d0)

    const retitled = makeDefaultConfig()
    retitled.script.title = `${retitled.script.title}(改)`
    const r2 = resolveRunCondition(retitled)
    if (r2.ok) expect(conditionDigest(r2.condition)).not.toBe(d0)
  })

  it('config.seed の変更は条件指紋を変えない（seed は実行パラメータで条件ではない・F13）', () => {
    const base = makeDefaultConfig()
    const reseeded = makeDefaultConfig()
    reseeded.seed = base.seed + 98765 // 単発 seed のみ変更（RunCondition フィールドは同一）
    const rb = resolveRunCondition(base)
    const rr = resolveRunCondition(reseeded)
    if (!rb.ok || !rr.ok) throw new Error('resolve failed')
    expect(conditionDigest(rr.condition)).toBe(conditionDigest(rb.condition))
  })
})

describe('summarizeCondition', () => {
  it('人間可読サマリを作る', () => {
    const r = resolveRunCondition(makeDefaultConfig())
    if (!r.ok) throw new Error('resolve failed')
    const s = summarizeCondition(r.condition)
    expect(s.scriptTitle).toBe(SCRIPT.title)
    expect(s.audienceName.length).toBeGreaterThan(0)
    expect(s.coeffHash).toMatch(/^[0-9a-f]{8}$/)
  })
})
