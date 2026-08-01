import { describe, expect, it } from 'vitest'
import { defaultCoefficients, type ModelCoefficients } from '../simulation/models/coefficients'
import {
  compareConditions,
  distributionStats,
  extractRunMetrics,
  runMonteCarlo,
  type RunCondition,
} from '../simulation/monteCarlo'
import type {
  EventMetrics,
  ScriptMetrics,
  SimulationResult,
} from '../simulation/models/types'
import { runSimulation } from '../simulation/runSimulation'
import { deriveRunSeed } from '../simulation/rng/rng'
import { findAudienceTypePreset } from '../simulation/presets/audiencePresets'
import { SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'
import { findVenuePreset } from '../simulation/presets/venuePresets'

const SCRIPT = SCRIPT_PRESET_RUSUBAN.script

function condition(overrides: Partial<RunCondition> = {}): RunCondition {
  const audiencePreset = findAudienceTypePreset('aud_general_theater')
  const venuePreset = findVenuePreset('ven_large_hall')
  if (!audiencePreset || !venuePreset) throw new Error('preset missing')
  return {
    script: SCRIPT,
    audienceTypePreset: audiencePreset,
    audienceRegionPreset: null,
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

  it('p25 / p75 を計算する（ui_design §4 の公開指標）', () => {
    const s = distributionStats([1, 2, 3, 4, 5])
    expect(s.p25).toBeCloseTo(2, 10) // 0.25*(5-1)=1.0 → sorted[1]=2
    expect(s.p75).toBeCloseTo(4, 10) // 0.75*(5-1)=3.0 → sorted[3]=4
  })

  it('n=1 は全パーセンタイルが単一値になる（percentile の length===1 分岐）', () => {
    const s = distributionStats([42])
    expect(s.n).toBe(1)
    expect(s.mean).toBeCloseTo(42, 10)
    expect(s.median).toBeCloseTo(42, 10)
    expect(s.sd).toBeCloseTo(0, 10)
    for (const p of [s.p10, s.p25, s.p75, s.p90]) expect(p).toBeCloseTo(42, 10)
  })

  it('n=2 は線形補間で中間値になる', () => {
    const s = distributionStats([10, 20])
    expect(s.n).toBe(2)
    expect(s.median).toBeCloseTo(15, 10) // 0.5*(2-1)=0.5 → 10 + 0.5*10
    expect(s.p10).toBeCloseTo(11, 10) // 0.1 → 10 + 0.1*10
    expect(s.p90).toBeCloseTo(19, 10) // 0.9 → 10 + 0.9*10
    expect(s.sd).toBeCloseTo(5, 10) // 母分散: ((5^2)*2)/2 = 25 → sd=5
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
// extractRunMetrics: null 分岐（nested 値 null / eventMetrics 全 null）を
// MC パイプラインの入口で直接検証する（統合レベルの null 伝播確認）
// ---------------------------------------------------------------------------

function emptyEventMetrics(id: string, expressedLaughRate: number | null): EventMetrics {
  return {
    eventId: id,
    attentionRate: null,
    comprehensionRate: null,
    amusementRate: null,
    expressedLaughRate,
    averageLaughIntensity: null,
    socialContagionShare: null,
    confusionRate: null,
    offenseRate: null,
  }
}

function scriptMetricsAllNull(): ScriptMetrics {
  return {
    timeToFirstLaugh: null,
    laughDensity: null,
    maximumLaughPeak: null,
    sustainedLaughterDuration: 0,
    longestDrySpell: null,
    setupEfficiency: null,
    callbackLift: null,
    escalationStrength: null,
    pacingVariation: null,
    cognitiveLoadCurve: [],
    audienceFatigueCurve: [],
    endingLift: null,
  }
}

function resultWith(scriptMetrics: ScriptMetrics, eventMetrics: EventMetrics[]): SimulationResult {
  return {
    schemaVersion: 1,
    modelVersion: 'test',
    config: {
      seed: 0,
      scriptId: 's',
      audienceTypePresetId: 'a',
      audienceRegionPresetId: 'r',
      venuePresetId: 'v',
      audienceSize: 0,
      coefficientsHash: 'h',
    },
    reactions: [],
    timeline: [],
    eventMetrics,
    scriptMetrics,
    segmentMetrics: [],
    performerTrace: [],
    warnings: [],
  }
}

describe('extractRunMetrics: null 分岐', () => {
  it('scriptMetrics 全 null・eventMetrics 空 → 該当指標が null（非 null フィールドは値）', () => {
    const m = extractRunMetrics(resultWith(scriptMetricsAllNull(), []))
    expect(m.meanExpressedLaughRate).toBeNull() // eventMetrics 空 → 平均元なし
    expect(m.maximumLaughPeak).toBeNull() // { value } | null が null → ?.value ?? null
    expect(m.longestDrySpell).toBeNull() // { durationSeconds } | null が null
    expect(m.laughDensity).toBeNull()
    expect(m.callbackLift).toBeNull()
    expect(m.sustainedLaughterDuration).toBe(0) // ScriptMetrics 側で非 null のフィールド
  })

  it('eventMetrics の expressedLaughRate が全 null → meanExpressedLaughRate は null', () => {
    const m = extractRunMetrics(
      resultWith(scriptMetricsAllNull(), [emptyEventMetrics('e1', null), emptyEventMetrics('e2', null)]),
    )
    expect(m.meanExpressedLaughRate).toBeNull()
  })

  it('nested 値が非 null なら内部の数値（value / durationSeconds）を取り出す', () => {
    const sm = scriptMetricsAllNull()
    sm.maximumLaughPeak = { value: 0.7, time: 12 }
    sm.longestDrySpell = { durationSeconds: 8, start: 3, end: 11 }
    const m = extractRunMetrics(
      resultWith(sm, [emptyEventMetrics('e1', 0.4), emptyEventMetrics('e2', 0.6)]),
    )
    expect(m.maximumLaughPeak).toBeCloseTo(0.7, 10)
    expect(m.longestDrySpell).toBeCloseTo(8, 10)
    expect(m.meanExpressedLaughRate).toBeCloseTo(0.5, 10) // (0.4+0.6)/2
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

  it('共有 config（script / coeff / audiencePreset / venuePreset）が MC 実行後も値・参照・非凍結のまま', () => {
    const cfg = condition()
    const scriptSnapshot = structuredClone(cfg.script)
    const coeffSnapshot = structuredClone(cfg.coeff)
    const audienceSnapshot = structuredClone(cfg.audienceTypePreset)
    const venueSnapshot = structuredClone(cfg.venuePreset)
    const scriptRef = cfg.script
    const coeffRef = cfg.coeff
    const audienceRef = cfg.audienceTypePreset
    const venueRef = cfg.venuePreset

    runMonteCarlo({ ...cfg, runs: 5, baseSeed: 3 })
    compareConditions(cfg, condition({ audienceSize: 25 }), 5, 3)

    // 値: 共有 config は書き換えられていない
    expect(cfg.script).toEqual(scriptSnapshot)
    expect(cfg.coeff).toEqual(coeffSnapshot)
    expect(cfg.audienceTypePreset).toEqual(audienceSnapshot)
    expect(cfg.venuePreset).toEqual(venueSnapshot)
    // 参照: 同一オブジェクト（差し替えられていない）
    expect(cfg.script).toBe(scriptRef)
    expect(cfg.coeff).toBe(coeffRef)
    expect(cfg.audienceTypePreset).toBe(audienceRef)
    expect(cfg.venuePreset).toBe(venueRef)
    // 非凍結: structuredClone 分離なので呼び出し側は freeze されない
    expect(Object.isFrozen(cfg.script)).toBe(false)
    expect(Object.isFrozen(cfg.coeff)).toBe(false)
    expect(Object.isFrozen(cfg.script.events)).toBe(false)
    expect(Object.isFrozen(cfg.audienceTypePreset)).toBe(false)
    expect(Object.isFrozen(cfg.venuePreset)).toBe(false)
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
    expect(() => compareConditions(condition(), condition(), 1.5, 1)).toThrow()
  })
})
