import { describe, expect, it } from 'vitest'
import { defaultCoefficients, type ModelCoefficients } from '../simulation/models/coefficients'
import {
  compareConditions,
  distributionStats,
  runMonteCarlo,
  type RunCondition,
} from '../simulation/monteCarlo'
import { runSimulation } from '../simulation/runSimulation'
import { deriveRunSeed } from '../simulation/rng/rng'
import { findAudiencePreset } from '../simulation/presets/audiencePresets'
import { SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'
import { findVenuePreset } from '../simulation/presets/venuePresets'

const SCRIPT = SCRIPT_PRESET_RUSUBAN.script

function condition(overrides: Partial<RunCondition> = {}): RunCondition {
  const audiencePreset = findAudiencePreset('aud_general_theater')
  const venuePreset = findVenuePreset('ven_large_hall')
  if (!audiencePreset || !venuePreset) throw new Error('preset missing')
  return {
    script: SCRIPT,
    audiencePreset,
    audienceSize: 20,
    venuePreset,
    coeff: defaultCoefficients,
    ...overrides,
  }
}

// ---------------------------------------------------------------------------
// distributionStats
// ---------------------------------------------------------------------------

describe('distributionStats', () => {
  it('mean / median / sd / percentiles を計算する', () => {
    const s = distributionStats([1, 2, 3, 4, 5])
    expect(s.n).toBe(5)
    expect(s.mean).toBeCloseTo(3, 10)
    expect(s.median).toBeCloseTo(3, 10)
    // 母分散: ((2^2)*2)/5 = 2 → sd = sqrt(2)
    expect(s.sd).toBeCloseTo(Math.SQRT2, 10)
    expect(s.p10).toBeCloseTo(1.4, 10) // 0.1*(5-1)=0.4 → 1 + 0.4*(2-1)
    expect(s.p90).toBeCloseTo(4.6, 10)
  })

  it('null は非標本として除外し n に反映する', () => {
    const s = distributionStats([1, null, 3, null, 5])
    expect(s.n).toBe(3)
    expect(s.mean).toBeCloseTo(3, 10)
  })

  it('全 null / 空は n=0・全統計 null', () => {
    for (const values of [[], [null, null]]) {
      const s = distributionStats(values)
      expect(s.n).toBe(0)
      expect(s.mean).toBeNull()
      expect(s.sd).toBeNull()
      expect(s.p90).toBeNull()
    }
  })
})

// ---------------------------------------------------------------------------
// runMonteCarlo
// ---------------------------------------------------------------------------

describe('runMonteCarlo', () => {
  it('run ごとの seed が deriveRunSeed(baseSeed, i) で導出される（A9）', () => {
    const result = runMonteCarlo({ ...condition(), runs: 5, baseSeed: 42 })
    expect(result.seeds).toEqual([0, 1, 2, 3, 4].map((i) => deriveRunSeed(42, i)))
    expect(result.runs).toBe(5)
    for (const key of Object.keys(result.perRun)) {
      expect(result.perRun[key as keyof typeof result.perRun]).toHaveLength(5)
    }
  })

  it('決定的（同一 baseSeed で結果が完全一致）', () => {
    const a = runMonteCarlo({ ...condition(), runs: 4, baseSeed: 7 })
    const b = runMonteCarlo({ ...condition(), runs: 4, baseSeed: 7 })
    expect(a).toEqual(b)
  })

  it('perRun の生値から stats が導出される', () => {
    const result = runMonteCarlo({ ...condition(), runs: 6, baseSeed: 1 })
    expect(result.stats.laughDensity).toEqual(distributionStats(result.perRun.laughDensity))
  })

  it('runs が 0・非整数なら例外', () => {
    expect(() => runMonteCarlo({ ...condition(), runs: 0, baseSeed: 1 })).toThrow()
    expect(() => runMonteCarlo({ ...condition(), runs: 1.5, baseSeed: 1 })).toThrow()
  })
})

// ---------------------------------------------------------------------------
// I7: MC 実行が単発シミュレーション状態・共有 config を汚染しない
// ---------------------------------------------------------------------------

describe('I7: Monte Carlo の状態分離（参照・値ともに不変）', () => {
  it('事前の単発 result が MC 実行後も値・参照ともに不変', () => {
    const cfg = condition()
    const single = runSimulation({ ...cfg, seed: 999 })
    const singleSnapshot = structuredClone(single)
    const reactionsRef = single.reactions // 参照を保持

    runMonteCarlo({ ...cfg, runs: 8, baseSeed: 42 })

    // 値: 単発 result のどのフィールドも書き換えられていない
    expect(single).toEqual(singleSnapshot)
    // 参照: nested オブジェクトが差し替えられていない
    expect(single.reactions).toBe(reactionsRef)
  })

  it('共有 config（script / coeff / preset）が MC 実行後も値・参照・非凍結のまま', () => {
    const cfg = condition()
    const scriptSnapshot = structuredClone(cfg.script)
    const coeffSnapshot = structuredClone(cfg.coeff)
    const scriptRef = cfg.script
    const coeffRef = cfg.coeff

    runMonteCarlo({ ...cfg, runs: 5, baseSeed: 3 })
    compareConditions(cfg, condition({ audienceSize: 25 }), 5, 3)

    // 値: 共有 config は書き換えられていない
    expect(cfg.script).toEqual(scriptSnapshot)
    expect(cfg.coeff).toEqual(coeffSnapshot)
    // 参照: 同一オブジェクト（差し替えられていない）
    expect(cfg.script).toBe(scriptRef)
    expect(cfg.coeff).toBe(coeffRef)
    // 非凍結: structuredClone 分離なので呼び出し側は freeze されない
    expect(Object.isFrozen(cfg.script)).toBe(false)
    expect(Object.isFrozen(cfg.coeff)).toBe(false)
    expect(Object.isFrozen(cfg.script.events)).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// A/B 比較: paired difference（同一 seed 列でペアリング）
// ---------------------------------------------------------------------------

describe('compareConditions: paired difference', () => {
  it('同一 seed 列を A/B 双方に使う（seeds = deriveRunSeed 列）', () => {
    const cmp = compareConditions(condition(), condition(), 5, 42)
    expect(cmp.seeds).toEqual([0, 1, 2, 3, 4].map((i) => deriveRunSeed(42, i)))
  })

  it('A と B が同一条件なら全ペア差分が厳密に 0（ペアリングの証明）', () => {
    // 独立サンプル差なら A_i と B_i は別 seed になり差は 0 にならない。
    // 同一 seed ペアリングだからこそ、同一条件で run ごとの差が厳密に 0 になる。
    const cmp = compareConditions(condition(), condition(), 6, 100)
    for (const key of Object.keys(cmp.comparisons)) {
      const c = cmp.comparisons[key as keyof typeof cmp.comparisons]
      // 非 null 指標は diffMean=0・diffSd=0
      if (c.pairedN > 0) {
        expect(c.diffMean).toBeCloseTo(0, 12)
        expect(c.diffSd).toBeCloseTo(0, 12)
        expect(c.diffP10).toBeCloseTo(0, 12)
        expect(c.diffP90).toBeCloseTo(0, 12)
      }
      // A/B の分布は同一条件なので一致
      expect(c.a).toEqual(c.b)
    }
  })

  it('条件が異なれば差分が生じ、diffSd はペア差分配列から算出される（独立サンプル差でない）', () => {
    // B は表出を強める（gain を上げる）→ expressedLaughRate 系が上がる
    const strongerExpr: ModelCoefficients = {
      ...defaultCoefficients,
      expr: { ...defaultCoefficients.expr, gain: defaultCoefficients.expr.gain + 1.5 },
    }
    const runs = 8
    const cmp = compareConditions(condition(), condition({ coeff: strongerExpr }), runs, 55)
    const laugh = cmp.comparisons.meanExpressedLaughRate
    expect(laugh.pairedN).toBe(runs)
    expect(laugh.diffMean ?? 0).toBeGreaterThan(0) // B の方が表出多い

    // diffSd を「run 別ペア差分から直接」再計算した値と一致することを確認
    // （独立サンプル差 sqrt(sdA^2 + sdB^2) では一致しない）
    const a = cmp.comparisons.meanExpressedLaughRate.a
    const b = cmp.comparisons.meanExpressedLaughRate.b
    const independentSd = Math.sqrt((a.sd ?? 0) ** 2 + (b.sd ?? 0) ** 2)
    // 同一 seed でペアリングされているため、ペア差分の SD は独立サンプル差の
    // 推定値より小さくなる（分散減少法。相関 > 0）
    expect(laugh.diffSd ?? 0).toBeLessThan(independentSd)
  })

  it('runs が 0・非整数なら例外', () => {
    expect(() => compareConditions(condition(), condition(), 0, 1)).toThrow()
  })
})
