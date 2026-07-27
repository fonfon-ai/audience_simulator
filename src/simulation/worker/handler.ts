/**
 * Worker のリクエスト処理本体（DV25 / Phase 2 Worker 化）。
 *
 * **Worker API（self / postMessage / importScripts）を一切参照しない純粋なモジュール**にしてある。
 * `simulation.worker.ts` はこの `handleRequest()` を `self.onmessage` に配線するだけの数行の
 * アダプタで、ロジックはすべてここに集約する。理由:
 *
 * - jsdom は `Worker` を実装しておらず（実測: `typeof window.Worker === 'undefined'`）、
 *   vitest から実 Worker を動かすには追加依存（@vitest/web-worker）が要る。本リポジトリは
 *   依存最小の方針（i18n も自前実装。docs/i18n.md §2）なので、**ロジックを純関数に切り出して
 *   直接テストし、境界は `structuredClone()` で明示的に再現する**方式を採る。
 *   これにより未テストで残るのはアダプタの数行だけになる。
 * - 結果として、不変条件 I2（決定性）の検証は「実 Worker が要る」話ではなくなり、
 *   `structuredClone` を通した経路と通さない経路の一致を機械的に比較できる
 *   （src/test/workerHandler.test.ts）。
 *
 * 進捗と中断: Monte Carlo は run ごとに `runDone`（約 322 バイト）を emit する。
 * 中断は Worker 側にフラグを持たせず、呼び出し側の `worker.terminate()` に委ねる
 * （実行途中の run も即座に止まる。完了済み run の指標はメインスレッド側に累積済みなので
 * 失われない）。そのため本モジュールに中断用の分岐は存在しない。
 */
import { deriveRunSeed } from '../rng/rng'
import { extractRunMetrics, type MonteCarloInput, type RunCondition } from '../monteCarlo'
import { buildPlaybackCoreFromConfig } from './core'
import { runSimulation } from '../runSimulation'
import type { WorkerRequest, WorkerResponse } from './protocol'

/** 1 リクエストを処理し、0 個以上の中間メッセージと 1 個の終端メッセージを emit する。 */
export function handleRequest(
  request: WorkerRequest,
  emit: (response: WorkerResponse) => void,
): void {
  const { id } = request
  try {
    switch (request.kind) {
      case 'simulate': {
        const built = buildPlaybackCoreFromConfig(request.config)
        if (!built.ok) {
          emit({ kind: 'failed', id, message: built.error })
          return
        }
        emit({ kind: 'simulated', id, core: built.core })
        return
      }
      case 'monteCarlo': {
        runMonteCarloStream(request.input, id, emit)
        emit({ kind: 'completed', id })
        return
      }
      case 'compare': {
        compareStream(request.conditionA, request.conditionB, request.runs, request.baseSeed, id, emit)
        emit({ kind: 'completed', id })
        return
      }
    }
  } catch (err) {
    emit({ kind: 'failed', id, message: err instanceof Error ? err.message : String(err) })
  }
}

function assertRuns(runs: number): void {
  if (!Number.isInteger(runs) || runs < 1) {
    throw new Error(`runs は 1 以上の整数である必要があります: ${String(runs)}`)
  }
}

/**
 * 単一条件の Monte Carlo。runMonteCarlo（monteCarlo.ts）と**同じ手順**で回す:
 * 条件を structuredClone で一度だけ隔離し（I7 / DV18）、seed は deriveRunSeed(baseSeed, i)（A9）。
 * 違いは「集計せずに run ごとの指標を流す」点だけで、集計は受信側が行う。
 */
function runMonteCarloStream(
  input: MonteCarloInput,
  id: number,
  emit: (response: WorkerResponse) => void,
): void {
  assertRuns(input.runs)
  const isolated = structuredClone(input)
  for (let index = 0; index < input.runs; index++) {
    const seed = deriveRunSeed(input.baseSeed, index)
    const a = extractRunMetrics(runSimulation({ ...isolated, seed }))
    emit({ kind: 'runDone', id, index, seed, a, b: null })
  }
}

/** A/B 比較。compareConditions（monteCarlo.ts）と同じく同一 seed 列でペアリングする。 */
function compareStream(
  conditionA: RunCondition,
  conditionB: RunCondition,
  runs: number,
  baseSeed: number,
  id: number,
  emit: (response: WorkerResponse) => void,
): void {
  assertRuns(runs)
  const isoA = structuredClone(conditionA)
  const isoB = structuredClone(conditionB)
  for (let index = 0; index < runs; index++) {
    const seed = deriveRunSeed(baseSeed, index)
    const a = extractRunMetrics(runSimulation({ ...isoA, seed }))
    const b = extractRunMetrics(runSimulation({ ...isoB, seed }))
    emit({ kind: 'runDone', id, index, seed, a, b })
  }
}
