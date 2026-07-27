/**
 * Monte Carlo 実行フック（docs/ui_design.md §4、DV25 段階 2 で Worker 化）。
 *
 * ## 2 つの実行経路
 *
 * **Worker 経路（既定）**: 条件を Worker へ 1 度だけ送り、Worker は run ごとに指標だけを
 * 流し返す（`runDone`。1 run あたり約 322 バイト）。メインスレッドはそれを累積し、
 * 終端で `assembleMonteCarloResult` / `assembleComparison` により集計する。
 * 中断は `client.terminate()` で **Worker スレッドごと止める**。
 *
 * **フォールバック経路**: Worker 非対応環境では従来の
 * `runMonteCarloIncremental` / `compareConditionsIncremental` を使う。
 * こちらは `setTimeout(0)` でイベントループへ譲りながら回し、run と run の間で
 * `shouldAbort()` を見る（＝段階 2 以前と同じ挙動）。Worker が無い環境でも
 * 進捗表示と中断が機能することを保つために残している
 * （client の同期フォールバックをそのまま使うと、200 run を一気に回して
 * 進捗も中断も出せなくなるため。jsdom はこの経路を通るので既存テストが守っている）。
 *
 * どちらの経路でも戻り値は `{ result | comparison, aborted, completed }` で同一。
 * 集計結果が一致することは src/test/monteCarloWorker.test.ts で検証する。
 *
 * ## 中断の確実性（DV25 の完了条件）
 *
 * 従来は run と run の間でしかフラグを見られず、**実行中の 1 run（300 人で約 0.14〜2.2 秒）は
 * 止められなかった**うえ、ループ自体がメインスレッドを塞ぐため中断ボタンの反応も遅れた。
 * Worker 経路では `terminate()` がスレッドを即座に落とすため、run の途中でも止まる。
 * 完了済み run の指標はメインスレッド側に蓄積済みなので、
 * 既存の「中断しました（M / N run）」表示はそのまま成立する（完了分は失われない）。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { MonteCarloInput, RunCondition } from '../../simulation/monteCarlo'
import {
  assembleComparison,
  assembleMonteCarloResult,
  type CollectedRun,
} from '../../simulation/worker/assemble'
import {
  createSimulationWorkerClient,
  type SimulationWorkerClient,
} from '../../simulation/worker/client'
import type { WorkerResponse } from '../../simulation/worker/protocol'
import {
  compareConditionsIncremental,
  runMonteCarloIncremental,
  type IncrementalCompareOutput,
  type IncrementalRunOutput,
} from './monteCarloRun'

export interface RunProgress {
  completed: number
  total: number
}

export interface MonteCarloRunner {
  running: boolean
  progress: RunProgress | null
  /** 実 Worker で実行中なら true（フォールバック時は false）。表示・テスト用 */
  usingWorker: boolean
  runSingle: (input: MonteCarloInput) => Promise<IncrementalRunOutput | null>
  runCompare: (
    conditionA: RunCondition,
    conditionB: RunCondition,
    runs: number,
    baseSeed: number,
  ) => Promise<IncrementalCompareOutput | null>
  abort: () => void
}

/** テスト用にクライアント生成を差し替えられるようにする */
export interface MonteCarloRunnerOptions {
  createClient?: () => SimulationWorkerClient
}

export function useMonteCarloRunner(options: MonteCarloRunnerOptions = {}): MonteCarloRunner {
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState<RunProgress | null>(null)
  /** フォールバック経路用の中断フラグ（Worker 経路では terminate を使う） */
  const abortRef = useRef(false)
  const runningRef = useRef(false)
  // 単発シミュレーション用とは別インスタンスにする。共有すると、台本を編集したときの
  // 再実行（supersede の terminate）が MC の実行まで巻き添えで止めてしまう。
  // useState の遅延初期化でマウント時に 1 度だけ作る（遅延生成にすると
  // `usingWorker` が最初の実行まで確定せず、表示・判定に使えないため）。
  const [client] = useState<SimulationWorkerClient>(
    () => options.createClient?.() ?? createSimulationWorkerClient(),
  )

  const abort = useCallback(() => {
    abortRef.current = true
    client.terminate()
  }, [client])

  // アンマウント時（タブ切替で画面が外れる等）に実行中のものを止める。これがないと、
  // 実行中に離脱すると裏で回り続ける（S12 レビュー #5）。Worker 経路では
  // terminate() でスレッドごと落ちるため、従来のフラグ方式より確実に止まる。
  useEffect(() => {
    return () => {
      abortRef.current = true
      client.terminate()
    }
  }, [client])

  /** 実行の共通前処理。二重起動をガードし、進捗を初期化する */
  const begin = useCallback((total: number): boolean => {
    if (runningRef.current) return false
    runningRef.current = true
    abortRef.current = false
    setRunning(true)
    setProgress({ completed: 0, total })
    return true
  }, [])

  const end = useCallback((): void => {
    runningRef.current = false
    setRunning(false)
    setProgress(null)
  }, [])

  /** Worker 経路: run ごとの指標を受け取りながら累積し、終端で集計する */
  const streamRuns = useCallback(async (
    request: Parameters<SimulationWorkerClient['send']>[0],
    total: number,
  ): Promise<{ collected: CollectedRun[]; aborted: boolean }> => {
    const collected: CollectedRun[] = []
    const terminal: WorkerResponse = await client.send(request, (response) => {
      if (response.kind !== 'runDone') return
      collected.push({
        index: response.index,
        seed: response.seed,
        a: response.a,
        b: response.b,
      })
      setProgress({ completed: collected.length, total })
    })
    if (terminal.kind === 'failed') throw new Error(terminal.message)
    return { collected, aborted: terminal.kind === 'aborted' }
  }, [client])

  const runSingle = useCallback(
    async (input: MonteCarloInput): Promise<IncrementalRunOutput | null> => {
      if (!begin(input.runs)) return null
      try {
        if (!client.usingWorker) {
          return await runMonteCarloIncremental(input, {
            onProgress: (completed, total) => setProgress({ completed, total }),
            shouldAbort: () => abortRef.current,
          })
        }
        const { collected, aborted } = await streamRuns({ kind: 'monteCarlo', input }, input.runs)
        return {
          result: assembleMonteCarloResult(collected, input.baseSeed),
          aborted,
          completed: collected.length,
        }
      } finally {
        end()
      }
    },
    [begin, client, end, streamRuns],
  )

  const runCompare = useCallback(
    async (
      conditionA: RunCondition,
      conditionB: RunCondition,
      runs: number,
      baseSeed: number,
    ): Promise<IncrementalCompareOutput | null> => {
      if (!begin(runs)) return null
      try {
        if (!client.usingWorker) {
          return await compareConditionsIncremental(conditionA, conditionB, runs, baseSeed, {
            onProgress: (completed, total) => setProgress({ completed, total }),
            shouldAbort: () => abortRef.current,
          })
        }
        const { collected, aborted } = await streamRuns(
          { kind: 'compare', conditionA, conditionB, runs, baseSeed },
          runs,
        )
        return {
          comparison: assembleComparison(collected, baseSeed),
          aborted,
          completed: collected.length,
        }
      } finally {
        end()
      }
    },
    [begin, client, end, streamRuns],
  )

  return {
    running,
    progress,
    usingWorker: client.usingWorker,
    runSingle,
    runCompare,
    abort,
  }
}
