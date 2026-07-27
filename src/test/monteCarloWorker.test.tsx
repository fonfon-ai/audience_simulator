/**
 * Monte Carlo の Worker 化の検証（DV25 段階 2）。
 *
 * 段階 1 と同じ水準で検証する:
 * - `structuredClone` 境界を通した経路と、通さない既存実装の**完全一致**
 * - 不変条件 I7（MC 前後で単発シミュレーションの状態が不変）が Worker 経由でも維持されること
 * - A/B 比較の paired difference（同一 seed 列でのペアリング）が崩れないこと
 * - `terminate()` による中断が、完了分を失わずに「中断（M/N run）」を成立させること
 *
 * jsdom には `Worker` が無いので、実 Worker と同じ契約のフェイクを注入して
 * `useMonteCarloRunner` の **Worker 経路**を通す（既定のフォールバック経路とは別に検証する）。
 */
import { act, renderHook, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { useMonteCarloRunner } from '../features/monteCarlo/useMonteCarloRunner'
import { createSimulationWorkerClient } from '../simulation/worker/client'
import { handleRequest } from '../simulation/worker/handler'
import type { WorkerRequest, WorkerResponse } from '../simulation/worker/protocol'
import { compareConditions, runMonteCarlo, type RunCondition } from '../simulation/monteCarlo'
import { resolveRunCondition } from '../features/monteCarlo/monteCarloRun'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { buildPlaybackModelFromConfig } from '../simulation/playback'
import { arbConfig } from './helpers/arbitraries'

/**
 * 実 Worker と同じ契約のフェイク。`postMessage` の構造化クローン境界を再現する。
 *
 * `manual=true` のときは応答を配送せずに溜め、`step(n)` で明示的に流す。
 * 中断のテストは「何 run 進んだ時点で止めるか」を決め打ちできないと flake になるため
 * （タイマー配送だと waitFor が拾う前にストリームが終わりうる）、手動配送で決定的にする。
 */
class StreamingFakeWorker {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null
  onerror: ((event: unknown) => void) | null = null
  terminated = false
  /** terminate 後に配送されずに捨てられた応答の数 */
  suppressed = 0
  private queue: WorkerResponse[] = []

  constructor(private readonly manual: boolean) {}

  postMessage(request: WorkerRequest): void {
    handleRequest(structuredClone(request), (response) => this.queue.push(structuredClone(response)))
    if (!this.manual) setTimeout(() => this.step(this.queue.length), 0)
  }

  /** 溜めてある応答を先頭から n 件配送する */
  step(n = 1): void {
    for (let i = 0; i < n; i++) {
      const next = this.queue.shift()
      if (next === undefined) return
      if (this.terminated) {
        this.suppressed += 1
        continue
      }
      this.onmessage?.({ data: next } as MessageEvent<WorkerResponse>)
    }
  }

  /** 未配送の応答数 */
  get remaining(): number {
    return this.queue.length
  }

  terminate(): void {
    this.terminated = true
  }
}

function workerRunner(manual = false) {
  const workers: StreamingFakeWorker[] = []
  /**
   * 進捗はレンダーごとにしか観測できず、実行が速いと waitFor が拾う前に
   * null へ戻る。取りこぼさないよう毎レンダーの値を記録する。
   */
  const progressLog: (number | null)[] = []
  const view = renderHook(() => {
    const runner = useMonteCarloRunner({
      createClient: () =>
        createSimulationWorkerClient(() => {
          const w = new StreamingFakeWorker(manual)
          workers.push(w)
          return w as unknown as Worker
        }),
    })
    progressLog.push(runner.progress?.completed ?? null)
    return runner
  })
  return { view, workers, progressLog }
}

function conditionOf(mutate: (c: ReturnType<typeof makeDefaultConfig>) => void = () => {}): RunCondition {
  const config = makeDefaultConfig('ja')
  config.audienceSpec.size = 6
  mutate(config)
  const resolved = resolveRunCondition(config)
  if (!resolved.ok) throw new Error(resolved.error)
  return resolved.condition
}

// ---- 1. 既存実装との完全一致 ---------------------------------------------

describe('MC Worker 経路: 既存実装との一致', () => {
  it('runSingle の結果が runMonteCarlo と完全一致する', async () => {
    const { view } = workerRunner()
    const condition = conditionOf()
    const input = { ...condition, runs: 5, baseSeed: 20260727 }

    const out = await act(async () => view.result.current.runSingle(input))
    expect(out).not.toBeNull()
    expect(out?.aborted).toBe(false)
    expect(out?.completed).toBe(5)
    expect(out?.result).toEqual(runMonteCarlo(input))
  })

  it('runCompare の結果が compareConditions と完全一致する', async () => {
    const { view } = workerRunner()
    const a = conditionOf()
    const b = conditionOf((c) => {
      c.audienceSpec.size = 11
    })

    const out = await act(async () => view.result.current.runCompare(a, b, 4, 777))
    expect(out?.aborted).toBe(false)
    expect(out?.comparison).toEqual(compareConditions(a, b, 4, 777))
  })
})

// ---- 2. A/B 比較の paired difference ---------------------------------------

describe('MC Worker 経路: A/B の paired difference（同一 seed 列）', () => {
  it('A と B が同じ seed 列でペアリングされる', async () => {
    const { view } = workerRunner()
    const a = conditionOf()
    const b = conditionOf((c) => {
      c.audienceSpec.size = 13
    })
    const out = await act(async () => view.result.current.runCompare(a, b, 5, 4242))
    if (out == null) throw new Error('no output')

    // seeds は compareConditions と同一（deriveRunSeed(baseSeed, i)）
    const direct = compareConditions(a, b, 5, 4242)
    expect(out.comparison.seeds).toEqual(direct.seeds)
    expect(new Set(out.comparison.seeds).size).toBe(5) // 重複なし
  })

  it('ペア差分が「B の値 − A の値」として成立している（分散減少法が崩れない）', async () => {
    const { view } = workerRunner()
    const a = conditionOf()
    const b = conditionOf((c) => {
      c.audienceSpec.size = 20
    })
    const out = await act(async () => view.result.current.runCompare(a, b, 6, 99))
    if (out == null) throw new Error('no output')

    for (const [, cmp] of Object.entries(out.comparison.comparisons)) {
      if (cmp.diffMean === null || cmp.a.mean === null || cmp.b.mean === null) continue
      // 全 run でペアが揃っているなら diffMean == b.mean - a.mean が厳密に成り立つ
      if (cmp.pairedN === cmp.a.n && cmp.pairedN === cmp.b.n) {
        expect(cmp.diffMean).toBeCloseTo(cmp.b.mean - cmp.a.mean, 10)
      }
    }
  })

  it('A/B が同一条件なら全ペア差分が 0（同一 seed でペアリングされている証拠）', async () => {
    const { view } = workerRunner()
    const same = conditionOf()
    const out = await act(async () => view.result.current.runCompare(same, same, 4, 31337))
    if (out == null) throw new Error('no output')

    for (const [key, cmp] of Object.entries(out.comparison.comparisons)) {
      if (cmp.diffMean !== null) expect(cmp.diffMean, key).toBe(0)
      if (cmp.diffSd !== null) expect(cmp.diffSd, key).toBe(0)
    }
  })
})

// ---- 3. I7: MC 前後で単発シミュレーションの状態が不変 ----------------------

describe('MC Worker 経路: I7（状態分離）', () => {
  it('Worker 経由の MC 実行前後で、呼び出し側の condition が値として不変', async () => {
    const { view } = workerRunner()
    const condition = conditionOf()
    const snapshot = structuredClone(condition)

    await act(async () => view.result.current.runSingle({ ...condition, runs: 3, baseSeed: 5 }))

    expect(condition).toEqual(snapshot)
  })

  /**
   * 上のテストは Worker 経路では**構造的に落ちない**（postMessage の構造化クローンにより
   * Worker はメインスレッドのオブジェクトに触れないため）。I7 が実際に壊れうるのは
   * **フォールバック経路**で、そこでは handleRequest が呼び出し側の生オブジェクトを受け取る。
   * したがって I7 の検出力を持つのはこちらのテストである。
   */
  it('フォールバック経路でも MC 実行前後で condition が不変（handler が入力を mutate しない）', async () => {
    const view = renderHook(() => useMonteCarloRunner())
    expect(view.result.current.usingWorker).toBe(false)

    const condition = conditionOf()
    const snapshot = structuredClone(condition)
    await act(async () => view.result.current.runSingle({ ...condition, runs: 3, baseSeed: 5 }))
    expect(condition).toEqual(snapshot)
  })

  it('フォールバック経路でも MC 前後で単発シミュレーション結果が完全一致（PBT）', async () => {
    await fc.assert(
      fc.asyncProperty(arbConfig, async (config) => {
        const resolved = resolveRunCondition(config)
        if (!resolved.ok) return
        const before = buildPlaybackModelFromConfig(config)
        if (!before.ok || before.model === undefined) return

        const view = renderHook(() => useMonteCarloRunner())
        await act(async () =>
          view.result.current.runSingle({ ...resolved.condition, runs: 2, baseSeed: 7 }),
        )
        view.unmount()

        const after = buildPlaybackModelFromConfig(config)
        if (!after.ok || after.model === undefined) throw new Error('after build failed')
        expect(after.model.result).toEqual(before.model.result)
      }),
      { numRuns: 6 },
    )
  })

  it('Worker 経由の MC 実行前後で、単発シミュレーション結果が完全一致（PBT）', async () => {
    // 既存 properties.test.ts の I7 と同じ趣旨を、Worker 経路に対して検証する
    await fc.assert(
      fc.asyncProperty(arbConfig, async (config) => {
        const resolved = resolveRunCondition(config)
        if (!resolved.ok) return
        const before = buildPlaybackModelFromConfig(config)
        if (!before.ok || before.model === undefined) return

        const { view } = workerRunner()
        await act(async () =>
          view.result.current.runSingle({ ...resolved.condition, runs: 2, baseSeed: 7 }),
        )
        view.unmount()

        const after = buildPlaybackModelFromConfig(config)
        if (!after.ok || after.model === undefined) throw new Error('after build failed')
        expect(after.model.result).toEqual(before.model.result)
      }),
      { numRuns: 6 },
    )
  })
})

// ---- 4. terminate による中断（中断 UX の維持と確実性） ---------------------

describe('MC Worker 経路: terminate による中断', () => {
  /** 手動配送で「ちょうど n run 進んだ状態」を作ってから中断する */
  async function runAndAbortAfter(runs: number, stopAfter: number, baseSeed: number) {
    const { view, workers, progressLog } = workerRunner(true)
    const condition = conditionOf()
    let pending!: ReturnType<typeof view.result.current.runSingle>
    act(() => {
      pending = view.result.current.runSingle({ ...condition, runs, baseSeed })
    })
    // 応答は溜まっているだけなので、ここで初めて stopAfter 件だけ流す
    await act(async () => {
      workers[0]?.step(stopAfter)
    })
    act(() => view.result.current.abort())
    const result = await pending
    return { view, workers, progressLog, condition, result }
  }

  it('中断すると完了分だけで集計され、aborted=true になる（中断（M/N run）UX）', async () => {
    const { condition, result } = await runAndAbortAfter(10, 3, 1234)
    if (result === null) throw new Error('no output')

    expect(result.aborted).toBe(true)
    expect(result.completed).toBe(3)
    // 完了分は失われず、「最初から 3 run だけ回した結果」と厳密に一致する
    expect(result.result).toEqual(runMonteCarlo({ ...condition, runs: 3, baseSeed: 1234 }))
  })

  it('中断は Worker スレッドを実際に落とし、以降の run 配送を止める', async () => {
    const { workers } = await runAndAbortAfter(12, 2, 8)
    const worker = workers[0]
    expect(worker?.terminated).toBe(true)
    // 残りの応答は溜まったまま。無理に流しても配送されず捨てられる
    expect(worker?.remaining ?? 0).toBeGreaterThan(0)
    const before = worker?.suppressed ?? 0
    worker?.step(99)
    expect((worker?.suppressed ?? 0) - before).toBeGreaterThan(0)
  })

  it('中断後は running/progress が解除され、再実行できる', async () => {
    const { view, workers, condition } = await runAndAbortAfter(10, 2, 2)
    await waitFor(() => expect(view.result.current.running).toBe(false))
    expect(view.result.current.progress).toBeNull()

    // 中断した Worker は破棄され、次の実行では新しい Worker が作られて最後まで回る
    let again!: ReturnType<typeof view.result.current.runSingle>
    act(() => {
      again = view.result.current.runSingle({ ...condition, runs: 3, baseSeed: 2 })
    })
    expect(workers).toHaveLength(2) // 作り直されている
    await act(async () => {
      workers[1]?.step(99)
    })
    const out = await again
    expect(out?.aborted).toBe(false)
    expect(out?.completed).toBe(3)
    expect(out?.result).toEqual(runMonteCarlo({ ...condition, runs: 3, baseSeed: 2 }))
  })

  it('進捗が run ごとに 1 ずつ増える（run 単位でメインスレッドへ届いている）', async () => {
    const { view, workers, progressLog } = workerRunner(true)
    const condition = conditionOf()
    let pending!: ReturnType<typeof view.result.current.runSingle>
    act(() => {
      pending = view.result.current.runSingle({ ...condition, runs: 4, baseSeed: 3 })
    })
    // 1 件ずつ流して、そのつど進捗が 1 ずつ増えることを確かめる。
    // 逐次 await は意図的（1 件配送 → 進捗確認 を順に行うのが検証内容そのもの）。
    for (let i = 1; i <= 4; i++) {
      // eslint-disable-next-line no-await-in-loop
      await act(async () => {
        workers[0]?.step(1)
      })
      expect(view.result.current.progress).toEqual({ completed: i, total: 4 })
    }
    await act(async () => {
      workers[0]?.step(1) // completed（終端）
    })
    const out = await pending
    expect(out?.completed).toBe(4)
    // 先頭の 0 は実行開始時の初期化ぶん（begin で setProgress({completed:0,...})）
    expect(progressLog.filter((n): n is number => n !== null)).toEqual([0, 1, 2, 3, 4])
  })
})

// ---- 5. フォールバック経路との一致 -----------------------------------------

describe('MC: Worker 経路とフォールバック経路の一致', () => {
  it('同一入力に対して両経路の集計結果が完全一致する', async () => {
    const condition = conditionOf()
    const input = { ...condition, runs: 5, baseSeed: 555 }

    const { view: workerView } = workerRunner()
    const viaWorker = await act(async () => workerView.result.current.runSingle(input))

    // createClient を渡さない = 既定 spawn = jsdom では Worker 非対応 = フォールバック経路
    const fallbackView = renderHook(() => useMonteCarloRunner())
    const viaFallback = await act(async () => fallbackView.result.current.runSingle(input))

    expect(workerView.result.current.usingWorker).toBe(true)
    expect(fallbackView.result.current.usingWorker).toBe(false)
    expect(viaWorker?.result).toEqual(viaFallback?.result)
  })
})
