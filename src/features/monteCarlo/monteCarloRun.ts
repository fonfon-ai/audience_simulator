/**
 * Monte Carlo 画面（S12）の実行ドライバ（docs/ui_design.md §4）。
 *
 * 集計・統計・ペア差分のロジックは S8（src/simulation/monteCarlo.ts）に集約済み。本モジュールは
 * その **exported プリミティブ（deriveRunSeed / runSimulation / extractRunMetrics /
 * distributionStats）を組み合わせて、進捗バーと中断（ui_design §4）を可能にするために run 単位で
 * 駆動する**だけの薄い層である。runMonteCarlo / compareConditions は「全 run を一括同期実行」する
 * ため UI をブロックし進捗・中断を出せない。そこで同じ手順を run ごとに await でイベントループへ
 * 譲りながら回す。
 *
 * 忠実性は等価テスト（src/test/monteCarloRun.test.ts）で担保する: 中断せず最後まで回した結果は
 * runMonteCarlo / compareConditions と deepEqual になる（統計の実装は流用しているため一致必須）。
 */
import type { ModelCoefficients } from '../../simulation/models/coefficients'
import type { SimulationConfig } from '../../simulation/models/types'
import { hashCoefficients } from '../../simulation/metrics'
import {
  distributionStats,
  extractRunMetrics,
  MC_METRIC_KEYS,
  type ConditionComparison,
  type McMetricKey,
  type MonteCarloInput,
  type MonteCarloResult,
  type PairedMetricComparison,
  type RunCondition,
} from '../../simulation/monteCarlo'
import { findAudienceTypePreset } from '../../simulation/presets/audiencePresets'
import { findRegionPreset } from '../../simulation/presets/regionPresets'
import { findVenuePreset } from '../../simulation/presets/venuePresets'
import { resolveCoefficients } from '../../simulation/playback'
import { deriveRunSeed } from '../../simulation/rng/rng'
import { runSimulation } from '../../simulation/runSimulation'
import { activeDict } from '../../i18n/activeLocale'
import { audiencePresetDisplay, regionPresetDisplay, venuePresetDisplay } from '../setup/presetDisplay'

/** 条件の人間可読サマリ（A/B 表示・条件変更検知の表示用） */
export interface ConditionSummary {
  scriptTitle: string
  audienceTypePresetId: string
  audienceRegionPresetId: string | null
  audienceName: string
  audienceRegionName: string
  audienceSize: number
  venuePresetId: string
  venueName: string
  coeffHash: string
}

export type ResolveConditionResult =
  | { ok: true; condition: RunCondition; coeff: ModelCoefficients }
  | { ok: false; error: string }

/** SimulationConfig を RunCondition（プリセット解決済み）に変換する。 */
export function resolveRunCondition(config: SimulationConfig): ResolveConditionResult {
  const audienceTypePreset = findAudienceTypePreset(config.audienceSpec.typePresetId)
  if (audienceTypePreset === undefined) {
    return {
      ok: false,
      error: activeDict().monteCarlo.errors.unknownAudiencePreset(config.audienceSpec.typePresetId),
    }
  }
  // null は「未指定（文化を特定しない）」
  const regionId = config.audienceSpec.regionPresetId
  const audienceRegionPreset = regionId === null ? null : (findRegionPreset(regionId) ?? undefined)
  if (audienceRegionPreset === undefined) {
    return {
      ok: false,
      error: activeDict().monteCarlo.errors.unknownAudiencePreset(String(regionId)),
    }
  }
  const venuePreset = findVenuePreset(config.venuePresetId)
  if (venuePreset === undefined) {
    return { ok: false, error: activeDict().monteCarlo.errors.unknownVenuePreset(config.venuePresetId) }
  }
  const coeff = resolveCoefficients(config)
  return {
    ok: true,
    coeff,
    condition: {
      script: config.script,
      audienceTypePreset,
      audienceRegionPreset,
      audienceSize: config.audienceSpec.size,
      venuePreset,
      coeff,
    },
  }
}

/**
 * RunCondition のサマリを作る。
 * 観客・会場プリセットの表示名は言語切替に追従させる必要があるため、`condition.*.name`
 * （モデル側の日本語固定値）ではなく `activeDict()` 経由で辞書から引く（P2-5 レビュー、
 * RunConditionsPanel 修正時に Results / Monte Carlo 側が漏れていた指摘の是正）。
 */
export function summarizeCondition(condition: RunCondition): ConditionSummary {
  const t = activeDict()
  return {
    scriptTitle: condition.script.title,
    audienceTypePresetId: condition.audienceTypePreset.id,
    audienceRegionPresetId: condition.audienceRegionPreset?.id ?? null,
    audienceName: audiencePresetDisplay(t, condition.audienceTypePreset.id).name,
    audienceRegionName:
      condition.audienceRegionPreset === null
        ? t.setup.runConditions.regionUnspecifiedLabel
        : regionPresetDisplay(t, condition.audienceRegionPreset.id).name,
    audienceSize: condition.audienceSize,
    venuePresetId: condition.venuePreset.id,
    venueName: venuePresetDisplay(t, condition.venuePreset.id).name,
    coeffHash: hashCoefficients(condition.coeff),
  }
}

/** 決定的な文字列ハッシュ（FNV-1a 32bit hex）。UI 層の条件変更検知専用（モデル成果物ではない）。 */
function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

/**
 * 条件の指紋（script / 観客プリセット・人数 / 会場 / 係数）。base seed・実行回数は含めない
 * （それらは実行パラメータであり「条件」ではない）。プリセットは不変な定数のため id で同定する。
 * この指紋が結果表示後に現在の config と変われば「現在の条件と異なる結果です」を出す（ui_design §4）。
 */
export function conditionDigest(condition: RunCondition): string {
  return fnv1aHex(
    JSON.stringify({
      script: condition.script,
      audienceTypePresetId: condition.audienceTypePreset.id,
      audienceRegionPresetId: condition.audienceRegionPreset?.id ?? null,
      audienceSize: condition.audienceSize,
      venuePresetId: condition.venuePreset.id,
      coeff: condition.coeff,
    }),
  )
}

// ---------------------------------------------------------------------------
// 進捗・中断つきインクリメンタル実行
// ---------------------------------------------------------------------------

export interface IncrementalOptions {
  /** 各 run 完了時に (completed, total) で呼ばれる */
  onProgress?: (completed: number, total: number) => void
  /** true を返すと次 run 前に中断する */
  shouldAbort?: () => boolean
  /** この run 数ごとにイベントループへ譲る（0 で譲らない。既定 1） */
  yieldEvery?: number
}

export interface IncrementalRunOutput {
  result: MonteCarloResult
  aborted: boolean
  completed: number
}

export interface IncrementalCompareOutput {
  comparison: ConditionComparison
  aborted: boolean
  completed: number
}

const YIELD = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

function emptyPerRun(): Record<McMetricKey, (number | null)[]> {
  const out = {} as Record<McMetricKey, (number | null)[]>
  for (const key of MC_METRIC_KEYS) out[key] = []
  return out
}

function assertRuns(runs: number): void {
  if (!Number.isInteger(runs) || runs < 1) {
    throw new Error(`runs は 1 以上の整数である必要があります: ${String(runs)}`)
  }
}

async function maybeYield(completed: number, total: number, yieldEvery: number): Promise<void> {
  if (yieldEvery > 0 && completed % yieldEvery === 0 && completed < total) await YIELD()
}

/**
 * runMonteCarlo（S8）を進捗・中断つきで再構成する。中断しなければ結果は runMonteCarlo と一致。
 * config は run 前に structuredClone で一度だけ隔離し、呼び出し側の状態を汚さない（I7・DV18）。
 */
export async function runMonteCarloIncremental(
  input: MonteCarloInput,
  opts: IncrementalOptions = {},
): Promise<IncrementalRunOutput> {
  assertRuns(input.runs)
  const isolated = structuredClone(input)
  const yieldEvery = opts.yieldEvery ?? 1
  const seeds: number[] = []
  const perRun = emptyPerRun()
  let completed = 0
  let aborted = false

  for (let i = 0; i < input.runs; i++) {
    if (opts.shouldAbort?.() === true) {
      aborted = true
      break
    }
    const seed = deriveRunSeed(input.baseSeed, i)
    seeds.push(seed)
    const metrics = extractRunMetrics(runSimulation({ ...isolated, seed }))
    for (const key of MC_METRIC_KEYS) perRun[key].push(metrics[key])
    completed += 1
    opts.onProgress?.(completed, input.runs)
    // 逐次 await は意図的: run を 1 つずつ回してイベントループへ譲り、進捗更新と中断を可能にする。
    // Promise.all で並列化すると進捗・中断が成立せず（JS は単スレッドで真の並列にもならない）目的に反する。
    // eslint-disable-next-line no-await-in-loop
    await maybeYield(completed, input.runs, yieldEvery)
  }

  const stats = {} as MonteCarloResult['stats']
  for (const key of MC_METRIC_KEYS) stats[key] = distributionStats(perRun[key])
  return {
    result: { runs: completed, baseSeed: input.baseSeed, seeds, perRun, stats },
    aborted,
    completed,
  }
}

/**
 * compareConditions（S8）を進捗・中断つきで再構成する。同一 seed 列で A/B をペアリングし、
 * ペア差分（B_i − A_i）配列から直接 SD を出す（分散減少法。DV18）。中断しなければ compareConditions と一致。
 */
export async function compareConditionsIncremental(
  conditionA: RunCondition,
  conditionB: RunCondition,
  runs: number,
  baseSeed: number,
  opts: IncrementalOptions = {},
): Promise<IncrementalCompareOutput> {
  assertRuns(runs)
  const isoA = structuredClone(conditionA)
  const isoB = structuredClone(conditionB)
  const yieldEvery = opts.yieldEvery ?? 1
  const seeds: number[] = []
  const perRunA = emptyPerRun()
  const perRunB = emptyPerRun()
  const perRunDiff = emptyPerRun()
  let completed = 0
  let aborted = false

  for (let i = 0; i < runs; i++) {
    if (opts.shouldAbort?.() === true) {
      aborted = true
      break
    }
    const seed = deriveRunSeed(baseSeed, i)
    seeds.push(seed)
    const a = extractRunMetrics(runSimulation({ ...isoA, seed }))
    const b = extractRunMetrics(runSimulation({ ...isoB, seed }))
    for (const key of MC_METRIC_KEYS) {
      perRunA[key].push(a[key])
      perRunB[key].push(b[key])
      const av = a[key]
      const bv = b[key]
      perRunDiff[key].push(av !== null && bv !== null ? bv - av : null)
    }
    completed += 1
    opts.onProgress?.(completed, runs)
    // 逐次 await は意図的（進捗更新・中断のため）。runMonteCarloIncremental と同理由。
    // eslint-disable-next-line no-await-in-loop
    await maybeYield(completed, runs, yieldEvery)
  }

  const comparisons = {} as Record<McMetricKey, PairedMetricComparison>
  for (const key of MC_METRIC_KEYS) {
    const diffStats = distributionStats(perRunDiff[key])
    comparisons[key] = {
      metric: key,
      a: distributionStats(perRunA[key]),
      b: distributionStats(perRunB[key]),
      pairedN: diffStats.n,
      diffMean: diffStats.mean,
      diffSd: diffStats.sd,
      diffP10: diffStats.p10,
      diffP90: diffStats.p90,
    }
  }

  return { comparison: { runs: completed, baseSeed, seeds, comparisons }, aborted, completed }
}
