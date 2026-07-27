/**
 * Worker クライアントのテスト（DV25 段階 0）。
 *
 * jsdom には `Worker` が無いため、**同じ契約を実装したフェイク Worker を注入**して
 * 経路（id 対応付け・終端判定・terminate・異常終了）を検証する。
 * フェイクは `postMessage` で受けたリクエストを実 Worker と同じく `handleRequest()` に流し、
 * 応答を `structuredClone` して `onmessage` に返す（構造化クローン境界も再現する）。
 *
 * フォールバック経路（`spawn` が null を返す＝Worker 非対応）も同じ観点で検証する。
 */
import { describe, expect, it, vi } from 'vitest'
import { createSimulationWorkerClient } from '../simulation/worker/client'
import { handleRequest } from '../simulation/worker/handler'
import type { WorkerRequest, WorkerResponse } from '../simulation/worker/protocol'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { resolveRunCondition } from '../features/monteCarlo/monteCarloRun'

/** 実 Worker と同じ契約の最小フェイク（非同期・構造化クローン境界つき） */
class FakeWorker {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null
  onerror: ((event: unknown) => void) | null = null
  terminated = false
  /** terminate 後に配送されかけたメッセージ数（中断の実効性の確認用） */
  suppressedAfterTerminate = 0

  postMessage(request: WorkerRequest): void {
    // 実 Worker は別スレッドなので非同期。マイクロタスクで模す。
    void Promise.resolve().then(() => {
      handleRequest(structuredClone(request), (response) => {
        if (this.terminated) {
          this.suppressedAfterTerminate++
          return
        }
        this.onmessage?.({ data: structuredClone(response) } as MessageEvent<WorkerResponse>)
      })
    })
  }

  terminate(): void {
    this.terminated = true
  }
}

function clientWithFake(): { client: ReturnType<typeof createSimulationWorkerClient>; workers: FakeWorker[] } {
  const workers: FakeWorker[] = []
  const client = createSimulationWorkerClient(() => {
    const w = new FakeWorker()
    workers.push(w)
    return w as unknown as Worker
  })
  return { client, workers }
}

describe('Worker クライアント（Worker 利用時）', () => {
  it('simulate の応答を受け取り、usingWorker が true', async () => {
    const { client, workers } = clientWithFake()
    expect(client.usingWorker).toBe(true)
    const response = await client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    expect(response.kind).toBe('simulated')
    expect(workers).toHaveLength(1)
  })

  it('Worker は使い回される（リクエストごとに生成しない）', async () => {
    const { client, workers } = clientWithFake()
    await client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    await client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    expect(workers).toHaveLength(1)
  })

  it('中間メッセージ（runDone）が届き、終端で解決する', async () => {
    const { client } = clientWithFake()
    const cond = resolveRunCondition(makeDefaultConfig('ja'))
    if (!cond.ok) throw new Error('resolve failed')
    const seen: WorkerResponse[] = []
    const terminal = await client.send(
      { kind: 'monteCarlo', input: { ...cond.condition, runs: 3, baseSeed: 11 } },
      (r) => seen.push(r),
    )
    expect(seen.filter((r) => r.kind === 'runDone')).toHaveLength(3)
    expect(terminal.kind).toBe('completed')
  })

  it('リクエスト id が応答ごとに一意で、取り違えない', async () => {
    const { client } = clientWithFake()
    const [a, b] = await Promise.all([
      client.send({ kind: 'simulate', config: makeDefaultConfig('ja') }),
      client.send({ kind: 'simulate', config: makeDefaultConfig('ja') }),
    ])
    expect(a.id).not.toBe(b.id)
  })

  it('terminate は未解決の Promise を aborted で解決し、Worker を破棄する', async () => {
    const { client, workers } = clientWithFake()
    const pending = client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    client.terminate()
    const response = await pending
    // 異常終了（failed）と中断（aborted）は区別する。呼び出し側が
    // 「完了分で集計して中断表示」か「エラー表示」かを判断できるようにするため。
    expect(response.kind).toBe('aborted')
    expect(workers[0]?.terminated).toBe(true)
  })

  it('実行中に terminate したら、次の send では Worker が作り直される', async () => {
    const { client, workers } = clientWithFake()
    const pending = client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    client.terminate() // 実行中なので Worker ごと破棄される
    await pending
    await client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    expect(workers).toHaveLength(2)
    expect(workers[0]?.terminated).toBe(true)
    expect(workers[1]?.terminated).toBe(false)
  })

  it('実行中でなければ terminate は Worker を破棄しない（supersede の無駄な作り直しを避ける）', async () => {
    // 台本を 1 文字編集するたびに supersede（terminate → send）が走るため、
    // 実行中が無いときまで作り直すと Worker の再初期化コストを無駄に払うことになる。
    const { client, workers } = clientWithFake()
    await client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    client.terminate()
    client.terminate()
    await client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    expect(workers).toHaveLength(1)
    expect(workers[0]?.terminated).toBe(false)
  })

  it('terminate は実行途中の run 配送を止める（中断の実効性）', async () => {
    const { client, workers } = clientWithFake()
    const cond = resolveRunCondition(makeDefaultConfig('ja'))
    if (!cond.ok) throw new Error('resolve failed')
    const seen: WorkerResponse[] = []
    const pending = client.send(
      { kind: 'monteCarlo', input: { ...cond.condition, runs: 8, baseSeed: 3 } },
      (r) => {
        seen.push(r)
        if (seen.length === 2) client.terminate()
      },
    )
    const terminal = await pending
    expect(terminal.kind).toBe('aborted')
    // 2 件受け取った時点で止めたので、8 run 分は配送されていない
    expect(seen.filter((r) => r.kind === 'runDone').length).toBeLessThan(8)
    expect(workers[0]?.suppressedAfterTerminate).toBeGreaterThan(0)
  })

  it('Worker の異常終了は failed として解決される', async () => {
    const { client, workers } = clientWithFake()
    const pending = client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    workers[0]?.onerror?.({})
    const response = await pending
    expect(response.kind).toBe('failed')
  })
})

describe('Worker クライアント（フォールバック）', () => {
  it('Worker 非対応なら usingWorker が false になり、同期実行で同じ結果を返す', async () => {
    const client = createSimulationWorkerClient(() => null)
    const response = await client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    expect(client.usingWorker).toBe(false)
    expect(response.kind).toBe('simulated')
  })

  it('フォールバックでも中間メッセージが届く', async () => {
    const client = createSimulationWorkerClient(() => null)
    const cond = resolveRunCondition(makeDefaultConfig('ja'))
    if (!cond.ok) throw new Error('resolve failed')
    const seen: WorkerResponse[] = []
    const terminal = await client.send(
      { kind: 'monteCarlo', input: { ...cond.condition, runs: 2, baseSeed: 9 } },
      (r) => seen.push(r),
    )
    expect(seen.filter((r) => r.kind === 'runDone')).toHaveLength(2)
    expect(terminal.kind).toBe('completed')
  })

  it('Worker 生成が例外を投げてもフォールバックする（CSP 等）', async () => {
    const client = createSimulationWorkerClient(() => {
      throw new Error('blocked by CSP')
    })
    expect(client.usingWorker).toBe(false)
    const response = await client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    expect(response.kind).toBe('simulated')
  })

  it('jsdom（Worker 未定義）では既定 spawn がフォールバックを選ぶ', async () => {
    expect(typeof Worker).toBe('undefined')
    const client = createSimulationWorkerClient()
    const response = await client.send({ kind: 'simulate', config: makeDefaultConfig('ja') })
    expect(client.usingWorker).toBe(false)
    expect(response.kind).toBe('simulated')
    vi.clearAllMocks()
  })
})
