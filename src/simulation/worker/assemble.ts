/**
 * Worker から流れてくる run 単位の指標（`runDone`）を、既存の集計結果型へ組み立て直す
 * （DV25 / Phase 2 Worker 化）。
 *
 * ここがメインスレッド側にあることが**中断の確実性**の要になっている:
 * 完了した run の指標は届いた時点でメインスレッド側に蓄積されるため、
 * `worker.terminate()` を実行途中のどのタイミングで呼んでも、完了済みぶんの集計は成立する。
 * （現行実装は run と run の間でしか中断できず、実行中の 1 run＝300 人で約 2.2 秒は
 * 止められなかった。実測値は DV25 参照。）
 *
 * 集計そのものは `distributionStats`（monteCarlo.ts）をそのまま使うため、
 * 中断せず最後まで回した結果は `runMonteCarlo` / `compareConditions` と一致する。
 * この一致は src/test/workerHandler.test.ts で機械的に検証する。
 */
import {
  distributionStats,
  MC_METRIC_KEYS,
  type ConditionComparison,
  type McMetricKey,
  type MonteCarloResult,
  type PairedMetricComparison,
} from '../monteCarlo'
import type { RunMetrics } from './protocol'

/** 受信済みの run（seed と指標）。index 昇順で積む。 */
export interface CollectedRun {
  index: number
  seed: number
  a: RunMetrics
  b: RunMetrics | null
}

function emptyPerRun(): Record<McMetricKey, (number | null)[]> {
  const out = {} as Record<McMetricKey, (number | null)[]>
  for (const key of MC_METRIC_KEYS) out[key] = []
  return out
}

/** 単一条件の分布結果へ組み立てる（runMonteCarlo と同じ形）。 */
export function assembleMonteCarloResult(
  runs: readonly CollectedRun[],
  baseSeed: number,
): MonteCarloResult {
  const perRun = emptyPerRun()
  const seeds: number[] = []
  for (const run of runs) {
    seeds.push(run.seed)
    for (const key of MC_METRIC_KEYS) perRun[key].push(run.a[key])
  }
  const stats = {} as MonteCarloResult['stats']
  for (const key of MC_METRIC_KEYS) stats[key] = distributionStats(perRun[key])
  return { runs: runs.length, baseSeed, seeds, perRun, stats }
}

/**
 * A/B 比較結果へ組み立てる（compareConditions と同じ形）。
 * ペア差分は両者非 null のときのみ算出し、SD はペア差分配列から直接出す（分散減少法。DV18）。
 */
export function assembleComparison(
  runs: readonly CollectedRun[],
  baseSeed: number,
): ConditionComparison {
  const perRunA = emptyPerRun()
  const perRunB = emptyPerRun()
  const perRunDiff = emptyPerRun()
  const seeds: number[] = []

  for (const run of runs) {
    seeds.push(run.seed)
    const b = run.b
    for (const key of MC_METRIC_KEYS) {
      const av = run.a[key]
      const bv = b === null ? null : b[key]
      perRunA[key].push(av)
      perRunB[key].push(bv)
      perRunDiff[key].push(av !== null && bv !== null ? bv - av : null)
    }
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

  return { runs: runs.length, baseSeed, seeds, comparisons }
}
