/**
 * プロパティベーステスト（P2-1、validation_plan §1 の不変条件 I1〜I10）。
 *
 * ランダム生成した **合法** input（arbitraries.ts）に対し、不変条件を検証する。
 * 手書きテスト（engine.test / pipeline.test / monteCarlo.test 等）は残したまま、
 * 広い入力空間でモデルの退化・想定外挙動を発見するのが目的（Web Worker 化の前の安全網）。
 *
 * 失敗時は fast-check が seed と反例（縮小済み）を出力する（既定設定）。CI での再現は
 * 出力された seed を fc.assert(..., { seed, path }) に渡して行う。
 * numRuns は重いプロパティ（I2 の 2 回実行、I7 の MC）ほど絞り、CI 時間を抑える。
 */
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { defaultCoefficients, type ModelCoefficients } from '../simulation/models/coefficients'
import { runMonteCarlo } from '../simulation/monteCarlo'
import { runSimulation, type RunSimulationInput } from '../simulation/runSimulation'
import type { SimulationConfig, SimulationResult } from '../simulation/models/types'
import { validateScript, validateSimulationConfig } from '../schemas'
import { resolveRunCondition } from '../features/monteCarlo/monteCarloRun'
import { arbConfig, arbConfigNonEmpty, arbScript, makeConfigArb } from './helpers/arbitraries'

/** 重いプロパティ（I2 / I7）用の小さめ config（size を絞って実行時間を短縮） */
const arbConfigTiny = makeConfigArb({ sizeMin: 1, sizeMax: 12 })

/** config を解決して単発 run を実行する（presetId は実在なので必ず解決できる） */
function runFromConfig(config: SimulationConfig, coeffOverride?: ModelCoefficients): SimulationResult {
  const resolved = resolveRunCondition(config)
  if (!resolved.ok) throw new Error(`resolve failed: ${resolved.error}`)
  const input: RunSimulationInput = {
    seed: config.seed,
    script: resolved.condition.script,
    audienceTypePreset: resolved.condition.audienceTypePreset,
    audienceRegionPreset: null,
    audienceSize: resolved.condition.audienceSize,
    venuePreset: resolved.condition.venuePreset,
    coeff: coeffOverride ?? resolved.condition.coeff,
  }
  return runSimulation(input)
}

// ---- I1: すべての数値が有限（NaN/Infinity 禁止）＋ 正規化フィールドは [0,1] ----

/** result 内のすべての number が有限であること（NaN/Infinity をどこにも許さない） */
function collectNonFinite(value: unknown, path: string, bad: string[]): void {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) bad.push(`${path}=${String(value)}`)
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => collectNonFinite(item, `${path}[${i}]`, bad))
    return
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) collectNonFinite(child, `${path}.${key}`, bad)
  }
}

const inUnit = (v: number | null | undefined): boolean => v == null || (v >= 0 && v <= 1)

/** I1 の [0,1] 制約: 確率・正規化値として定義されたフィールドのみを対象にする */
function collectOutOfUnit(result: SimulationResult, bad: string[]): void {
  for (const r of result.reactions) {
    const fields: [string, number][] = [
      ['comprehensionConfidence', r.comprehensionConfidence],
      ['appraisal', r.appraisal],
      ['amusement', r.amusement],
      ['offense', r.offense],
      ['surprise', r.surprise],
      ['empathy', r.empathy],
      ['laughProbability', r.laughProbability],
      ['laughIntensity', r.laughIntensity],
      ['socialContagionContribution', r.socialContagionContribution],
    ]
    for (const [name, v] of fields) if (!inUnit(v)) bad.push(`reaction.${name}=${v}`)
  }
  for (const t of result.timeline) {
    const fields: [string, number][] = [
      ['roomLaughterLevel', t.roomLaughterLevel],
      ['laughersFraction', t.laughersFraction],
      ['roomWarmth', t.roomWarmth],
      ['collectiveAttention', t.collectiveAttention],
      ['collectiveTension', t.collectiveTension],
      ['roomFatigue', t.roomFatigue],
    ]
    for (const [name, v] of fields) if (!inUnit(v)) bad.push(`timeline.${name}=${v}`)
  }
  for (const e of result.eventMetrics) {
    const rates: [string, number | null][] = [
      ['attentionRate', e.attentionRate],
      ['comprehensionRate', e.comprehensionRate],
      ['amusementRate', e.amusementRate],
      ['expressedLaughRate', e.expressedLaughRate],
      ['averageLaughIntensity', e.averageLaughIntensity],
      ['socialContagionShare', e.socialContagionShare],
      ['confusionRate', e.confusionRate],
      ['offenseRate', e.offenseRate],
    ]
    for (const [name, v] of rates) if (!inUnit(v)) bad.push(`eventMetric.${name}=${v}`)
  }
  const peak = result.scriptMetrics.maximumLaughPeak
  if (peak !== null && !inUnit(peak.value)) bad.push(`maximumLaughPeak.value=${peak.value}`)
  if (!inUnit(result.scriptMetrics.laughDensity)) bad.push(`laughDensity=${result.scriptMetrics.laughDensity}`)
  for (const s of result.segmentMetrics) {
    for (const [name, v] of [
      ['comprehensionRate', s.comprehensionRate],
      ['expressedLaughRate', s.expressedLaughRate],
      ['meanIntensity', s.meanIntensity],
    ] as [string, number | null][]) {
      if (!inUnit(v)) bad.push(`segment.${name}=${v}`)
    }
  }
}

describe('プロパティベース: 生成器の合法性（メタ）', () => {
  it('arbScript は必ずスキーマ検証（validateScript）を通る', () => {
    fc.assert(
      fc.property(arbScript, (script) => {
        const r = validateScript(script)
        if (!r.ok) throw new Error(`invalid script: ${JSON.stringify(r.errors)}`)
      }),
      { numRuns: 200 },
    )
  })

  it('arbConfig は必ずスキーマ検証（validateSimulationConfig）を通る', () => {
    fc.assert(
      fc.property(arbConfig, (config) => {
        const r = validateSimulationConfig(config)
        if (!r.ok) throw new Error(`invalid config: ${JSON.stringify(r.errors)}`)
      }),
      { numRuns: 200 },
    )
  })
})

describe('プロパティベース: 不変条件 I1〜I10', () => {
  it('I1: すべての数値が有限で、確率・正規化値は [0,1]', () => {
    fc.assert(
      fc.property(arbConfigNonEmpty, (config) => {
        const result = runFromConfig(config)
        const bad: string[] = []
        collectNonFinite(result, 'result', bad)
        collectOutOfUnit(result, bad)
        if (bad.length > 0) throw new Error(`I1 violation: ${bad.slice(0, 5).join(', ')}`)
      }),
      { numRuns: 60 },
    )
  })

  it('I2: 同一 config + seed で 2 回実行すると result が完全一致（決定性）', () => {
    fc.assert(
      fc.property(arbConfigTiny, (config) => {
        const a = runFromConfig(config)
        const b = runFromConfig(config)
        expect(b).toEqual(a)
      }),
      { numRuns: 15 },
    )
  })

  it('I3: laughed=false ⇒ laughIntensity=0 かつ noLaughReason が設定される', () => {
    const REASONS = new Set([
      'notAttending',
      'notPerceived',
      'notUnderstood',
      'understoodNotAmused',
      'offended',
      'suppressed',
      'fatigued',
    ])
    fc.assert(
      fc.property(arbConfigNonEmpty, (config) => {
        const result = runFromConfig(config)
        for (const r of result.reactions) {
          if (!r.laughed) {
            if (r.laughIntensity !== 0) throw new Error(`I3: laughIntensity=${r.laughIntensity} (laughed=false)`)
            if (r.noLaughReason === undefined || !REASONS.has(r.noLaughReason)) {
              throw new Error(`I3: noLaughReason=${String(r.noLaughReason)} (laughed=false)`)
            }
          }
        }
      }),
      { numRuns: 60 },
    )
  })

  it('I5: soc 係数=0 ⇒ 全反応で socialContagionContribution=0', () => {
    const socZero: ModelCoefficients = {
      ...defaultCoefficients,
      soc: { ...defaultCoefficients.soc, localWeight: 0, globalWeight: 0, trustWeight: 0 },
    }
    fc.assert(
      fc.property(arbConfigNonEmpty, (config) => {
        const result = runFromConfig(config, socZero)
        for (const r of result.reactions) {
          if (r.socialContagionContribution !== 0) {
            throw new Error(`I5: socialContagionContribution=${r.socialContagionContribution}`)
          }
        }
      }),
      { numRuns: 50 },
    )
  })

  it('I7: Monte Carlo 実行の前後で単発シミュレーションの状態が不変（値・参照）', () => {
    fc.assert(
      fc.property(arbConfigTiny, (config) => {
        const resolved = resolveRunCondition(config)
        if (!resolved.ok) throw new Error('resolve failed')
        const { condition } = resolved
        const conditionClone = structuredClone(condition)
        const before = runSimulation({ seed: config.seed, ...condition })
        // MC を実行（複数 run）
        runMonteCarlo({ ...condition, runs: 3, baseSeed: config.seed })
        const after = runSimulation({ seed: config.seed, ...condition })
        // 単発結果が MC 前後で不変（共有状態が汚染されていない）
        expect(after).toEqual(before)
        // 条件オブジェクト自体も mutate されていない
        expect(condition).toEqual(conditionClone)
      }),
      { numRuns: 10 },
    )
  })
})

// ---- 項目4: 不正入力に対するスキーマ検証の頑健性（クラッシュしない） ----

describe('プロパティベース: スキーマ検証の頑健性', () => {
  it('validateScript は任意の入力で例外を投げず ok:boolean を返す', () => {
    fc.assert(
      fc.property(fc.anything(), (input) => {
        const r = validateScript(input)
        expect(typeof r.ok).toBe('boolean')
      }),
      { numRuns: 300 },
    )
  })

  it('validateSimulationConfig は任意の入力で例外を投げず ok:boolean を返す', () => {
    fc.assert(
      fc.property(fc.anything(), (input) => {
        const r = validateSimulationConfig(input)
        expect(typeof r.ok).toBe('boolean')
      }),
      { numRuns: 300 },
    )
  })

  it('合法 config を 1 フィールド破壊しても例外を投げない（多くは ok:false）', () => {
    const corrupted = fc
      .record({
        base: arbConfig,
        key: fc.constantFrom(
          'schemaVersion',
          'seed',
          'script',
          'audienceSpec',
          'venuePresetId',
          'tickSeconds',
        ),
        junk: fc.anything(),
      })
      .map(({ base, key, junk }) => {
        const clone = structuredClone(base) as unknown as Record<string, unknown>
        clone[key] = junk
        return clone
      })
    fc.assert(
      fc.property(corrupted, (input) => {
        const r = validateSimulationConfig(input)
        expect(typeof r.ok).toBe('boolean')
      }),
      { numRuns: 150 },
    )
  })
})
