/**
 * Monte Carlo 実行フック（docs/ui_design.md §4）。
 * インクリメンタルランナー（monteCarloRun）を React 状態（実行中 / 進捗 / 中断）で包む。
 * 進捗は run 単位に更新し、中断は abort() で次 run 前に停止する。二重起動はガードする。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { MonteCarloInput, RunCondition } from '../../simulation/monteCarlo'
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
  runSingle: (input: MonteCarloInput) => Promise<IncrementalRunOutput | null>
  runCompare: (
    conditionA: RunCondition,
    conditionB: RunCondition,
    runs: number,
    baseSeed: number,
  ) => Promise<IncrementalCompareOutput | null>
  abort: () => void
}

export function useMonteCarloRunner(): MonteCarloRunner {
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState<RunProgress | null>(null)
  const abortRef = useRef(false)
  const runningRef = useRef(false)

  const abort = useCallback(() => {
    abortRef.current = true
  }, [])

  // アンマウント時（タブ切替で画面が外れる等）に実行中ループを中断する。これがないと、実行中に
  // 離脱すると 200 run のループが止められないまま裏で回り続け（中断ボタンも無い）、再マウント時の
  // 二重起動ガードとも噛み合わない（S12 レビュー #5）。完了分は永続 store に確定され、戻ると
  // 「中断（M/N run）」として表示される。
  useEffect(() => {
    return () => {
      abortRef.current = true
    }
  }, [])

  const runSingle = useCallback(
    async (input: MonteCarloInput): Promise<IncrementalRunOutput | null> => {
      if (runningRef.current) return null
      runningRef.current = true
      abortRef.current = false
      setRunning(true)
      setProgress({ completed: 0, total: input.runs })
      try {
        return await runMonteCarloIncremental(input, {
          onProgress: (completed, total) => setProgress({ completed, total }),
          shouldAbort: () => abortRef.current,
        })
      } finally {
        runningRef.current = false
        setRunning(false)
        setProgress(null)
      }
    },
    [],
  )

  const runCompare = useCallback(
    async (
      conditionA: RunCondition,
      conditionB: RunCondition,
      runs: number,
      baseSeed: number,
    ): Promise<IncrementalCompareOutput | null> => {
      if (runningRef.current) return null
      runningRef.current = true
      abortRef.current = false
      setRunning(true)
      setProgress({ completed: 0, total: runs })
      try {
        return await compareConditionsIncremental(conditionA, conditionB, runs, baseSeed, {
          onProgress: (completed, total) => setProgress({ completed, total }),
          shouldAbort: () => abortRef.current,
        })
      } finally {
        runningRef.current = false
        setRunning(false)
        setProgress(null)
      }
    },
    [],
  )

  return { running, progress, runSingle, runCompare, abort }
}
