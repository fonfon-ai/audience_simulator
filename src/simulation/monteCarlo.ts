/**
 * Monte Carlo 実行と条件 A/B 比較（docs/product_spec.md F12/F13、docs/ui_design.md §4）。
 *
 * 状態分離（不変条件 I7、オーナー指摘 2026-07-12・docs/deviations.md DV18）:
 * runSimulation は入力純粋（script/preset/coeff を読むだけで mutate せず、内部で毎 run
 * 新しい agents / venueState を生成）だが、UI の単発シミュレーション状態との**参照共有を
 * 構造的に断つ**ため、MC は入力 config を **structuredClone で一度だけ複製**し、全 run を
 * クローンに対して実行する（完全分離。deepFreeze は呼び出し側の isFrozen を書き換える
 * 副作用があるため不採用）。
 *
 * 乱数（docs/assumptions.md A9）: run i の seed は deriveRunSeed(baseSeed, i)
 * = hash(baseSeed, i)。baseSeed+i より隣接 run 間の相関に強い。
 *
 * 条件 A/B 比較（docs/ui_design.md §4）: **同一 seed 列でペアリングした差分**
 * （paired difference）。A run i と B run i が同じ seed を使うため差分の分散が小さくなる
 * （分散減少法）。差分の SD は**ペア差分配列から直接**算出し、独立サンプルの差
 * （sqrt(sdA^2 + sdB^2)）としては計算しない。
 */
import { deriveRunSeed } from './rng/rng'
import type { ModelCoefficients } from './models/coefficients'
import type {
  AudiencePreset,
  Script,
  ScriptMetrics,
  SimulationResult,
  VenuePreset,
} from './models/types'
import { runSimulation } from './runSimulation'

/** MC で集計する run 単位のスカラー指標（ui_design §4 の主要指標を含む） */
export const MC_METRIC_KEYS = [
  'meanExpressedLaughRate',
  'laughDensity',
  'timeToFirstLaugh',
  'maximumLaughPeak',
  'sustainedLaughterDuration',
  'longestDrySpell',
  'setupEfficiency',
  'callbackLift',
  'escalationStrength',
  'pacingVariation',
  'endingLift',
] as const

export type McMetricKey = (typeof MC_METRIC_KEYS)[number]

/**
 * SimulationResult から各指標を取り出す抽出器。型注釈 Record<McMetricKey, ...> により
 * **全 McMetricKey の抽出器が揃っていることをビルド時に強制**する（キー漏れ = 型エラー）。
 */
const METRIC_EXTRACTORS: Record<McMetricKey, (result: SimulationResult) => number | null> = {
  meanExpressedLaughRate: (result) => {
    const rates = result.eventMetrics
      .map((m) => m.expressedLaughRate)
      .filter((v): v is number => v !== null)
    return rates.length > 0 ? rates.reduce((sum, v) => sum + v, 0) / rates.length : null
  },
  laughDensity: (result) => result.scriptMetrics.laughDensity,
  timeToFirstLaugh: (result) => result.scriptMetrics.timeToFirstLaugh,
  maximumLaughPeak: (result) => result.scriptMetrics.maximumLaughPeak?.value ?? null,
  sustainedLaughterDuration: (result) => result.scriptMetrics.sustainedLaughterDuration,
  longestDrySpell: (result) => result.scriptMetrics.longestDrySpell?.durationSeconds ?? null,
  setupEfficiency: (result) => result.scriptMetrics.setupEfficiency,
  callbackLift: (result) => result.scriptMetrics.callbackLift,
  escalationStrength: (result) => result.scriptMetrics.escalationStrength,
  pacingVariation: (result) => result.scriptMetrics.pacingVariation,
  endingLift: (result) => result.scriptMetrics.endingLift,
}

/** ScriptMetrics のうち number | null 型のスカラー指標キー */
type ScriptMetricScalarKey = {
  [K in keyof ScriptMetrics]: ScriptMetrics[K] extends number | null ? K : never
}[keyof ScriptMetrics]

/**
 * 型レベル網羅性チェック: ScriptMetrics のスカラー指標（number|null）がすべて MC 集計
 * （McMetricKey）に含まれることをビルド時に保証する。ScriptMetrics に新スカラー指標を
 * 追加して MC_METRIC_KEYS への登録を忘れると、右辺の型が never になり本宣言が型エラーに
 * なる（= MC 集計からの漏れをビルド時に検出）。
 */
export const MC_COVERS_ALL_SCRIPT_SCALARS: ScriptMetricScalarKey extends McMetricKey
  ? true
  : never = true

/** MC_METRIC_KEYS の各キーに fn を適用して Record を明示ループで組む */
function mapMetricKeys<T>(fn: (key: McMetricKey) => T): Record<McMetricKey, T> {
  const out: Partial<Record<McMetricKey, T>> = {}
  for (const key of MC_METRIC_KEYS) {
    out[key] = fn(key)
  }
  // 全 McMetricKey を漏れなく設定済み（MC_METRIC_KEYS を全走査したため）
  return out as Record<McMetricKey, T>
}

/** SimulationResult から run 単位のスカラー指標を取り出す（分母 0 等は null） */
export function extractRunMetrics(result: SimulationResult): Record<McMetricKey, number | null> {
  return mapMetricKeys((key) => METRIC_EXTRACTORS[key](result))
}

/** 分布統計（null は非標本として除外し、n に有効標本数を記録する） */
export interface DistributionStats {
  /** 非 null 標本数 */
  n: number
  mean: number | null
  median: number | null
  sd: number | null
  p10: number | null
  p25: number | null
  p75: number | null
  p90: number | null
}

/** ソート済み昇順配列の分位点（線形補間） */
function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 1) return sorted[0] as number
  const idx = p * (sorted.length - 1)
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  const loVal = sorted[lo] as number
  if (lo === hi) return loVal
  const hiVal = sorted[hi] as number
  return loVal + (hiVal - loVal) * (idx - lo)
}

/** number|null の配列から分布統計を計算する（null は除外） */
export function distributionStats(values: readonly (number | null)[]): DistributionStats {
  const samples = values.filter((v): v is number => v !== null)
  const n = samples.length
  if (n === 0) {
    return { n: 0, mean: null, median: null, sd: null, p10: null, p25: null, p75: null, p90: null }
  }
  const mean = samples.reduce((sum, v) => sum + v, 0) / n
  const variance = samples.reduce((sum, v) => sum + (v - mean) ** 2, 0) / n
  const sorted = [...samples].sort((a, b) => a - b)
  return {
    n,
    mean,
    median: percentile(sorted, 0.5),
    sd: Math.sqrt(variance),
    p10: percentile(sorted, 0.1),
    p25: percentile(sorted, 0.25),
    p75: percentile(sorted, 0.75),
    p90: percentile(sorted, 0.9),
  }
}

/** 単発 run の実行条件（seed 以外。seed は MC が run ごとに導出する） */
export interface RunCondition {
  script: Script
  audiencePreset: AudiencePreset
  audienceSize: number
  venuePreset: VenuePreset
  coeff: ModelCoefficients
}

export interface MonteCarloInput extends RunCondition {
  /** 実行回数（1〜200。上限は UI で強制。docs/assumptions.md A4） */
  runs: number
  baseSeed: number
}

export interface MonteCarloResult {
  runs: number
  baseSeed: number
  /** run ごとの seed（deriveRunSeed(baseSeed, i)） */
  seeds: number[]
  /** run ごとの生値（ヒストグラム・個別 run 一覧用） */
  perRun: Record<McMetricKey, (number | null)[]>
  /** 指標ごとの分布統計 */
  stats: Record<McMetricKey, DistributionStats>
}

/** config を一度だけ複製して完全分離する（I7・DV18） */
function isolateCondition(condition: RunCondition): RunCondition {
  return {
    script: structuredClone(condition.script),
    audiencePreset: structuredClone(condition.audiencePreset),
    audienceSize: condition.audienceSize,
    venuePreset: structuredClone(condition.venuePreset),
    coeff: structuredClone(condition.coeff),
  }
}

export function runMonteCarlo(input: MonteCarloInput): MonteCarloResult {
  if (!Number.isInteger(input.runs) || input.runs < 1) {
    throw new Error(`runs は 1 以上の整数である必要があります: ${String(input.runs)}`)
  }
  const isolated = isolateCondition(input)
  const seeds: number[] = []
  const perRun = mapMetricKeys<(number | null)[]>(() => [])

  for (let i = 0; i < input.runs; i++) {
    const seed = deriveRunSeed(input.baseSeed, i)
    seeds.push(seed)
    const metrics = extractRunMetrics(runSimulation({ ...isolated, seed }))
    for (const key of MC_METRIC_KEYS) perRun[key].push(metrics[key])
  }

  const stats = mapMetricKeys((key) => distributionStats(perRun[key]))
  return { runs: input.runs, baseSeed: input.baseSeed, seeds, perRun, stats }
}

/** 条件 A/B のペア差分比較（1 指標分） */
export interface PairedMetricComparison {
  metric: McMetricKey
  a: DistributionStats
  b: DistributionStats
  /** ペア差分（B_i − A_i）の有効標本数（両者非 null の run 数） */
  pairedN: number
  diffMean: number | null
  /** ペア差分配列から直接算出した SD（分散減少法。独立サンプル差ではない） */
  diffSd: number | null
  diffP10: number | null
  diffP90: number | null
}

export interface ConditionComparison {
  runs: number
  baseSeed: number
  seeds: number[]
  comparisons: Record<McMetricKey, PairedMetricComparison>
}

/**
 * 条件 A/B 比較（同一 seed 列でペアリング）。
 * A run i と B run i は同じ seed = deriveRunSeed(baseSeed, i) を使う。
 */
export function compareConditions(
  conditionA: RunCondition,
  conditionB: RunCondition,
  runs: number,
  baseSeed: number,
): ConditionComparison {
  if (!Number.isInteger(runs) || runs < 1) {
    throw new Error(`runs は 1 以上の整数である必要があります: ${String(runs)}`)
  }
  const isoA = isolateCondition(conditionA)
  const isoB = isolateCondition(conditionB)
  const seeds: number[] = []
  const perRunA = mapMetricKeys<(number | null)[]>(() => [])
  const perRunB = mapMetricKeys<(number | null)[]>(() => [])
  const perRunDiff = mapMetricKeys<(number | null)[]>(() => [])

  for (let i = 0; i < runs; i++) {
    const seed = deriveRunSeed(baseSeed, i)
    seeds.push(seed)
    const a = extractRunMetrics(runSimulation({ ...isoA, seed }))
    const b = extractRunMetrics(runSimulation({ ...isoB, seed }))
    for (const key of MC_METRIC_KEYS) {
      perRunA[key].push(a[key])
      perRunB[key].push(b[key])
      const av = a[key]
      const bv = b[key]
      // ペア差分は両者非 null のときのみ（欠損ペアは除外）
      perRunDiff[key].push(av !== null && bv !== null ? bv - av : null)
    }
  }

  const comparisons = mapMetricKeys<PairedMetricComparison>((key) => {
    const diffStats = distributionStats(perRunDiff[key])
    return {
      metric: key,
      a: distributionStats(perRunA[key]),
      b: distributionStats(perRunB[key]),
      pairedN: diffStats.n,
      diffMean: diffStats.mean,
      diffSd: diffStats.sd,
      diffP10: diffStats.p10,
      diffP90: diffStats.p90,
    }
  })

  return { runs, baseSeed, seeds, comparisons }
}
