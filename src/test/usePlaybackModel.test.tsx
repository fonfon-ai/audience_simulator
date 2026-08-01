/**
 * usePlaybackModel のテスト（DV25 段階 1）。
 *
 * 段階 1 で Simulation / Results 画面の実行が非同期になったため、
 * フック側の状態遷移・supersede（先行実行の破棄）・エラー処理を直接検証する。
 * 実 Worker は jsdom に無いので、**同じ契約のフェイク Worker を注入したクライアント**を
 * `setPlaybackClientForTesting()` で差し替えて確認する。
 */
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { ReactElement } from 'react'
import { setPlaybackClientForTesting, usePlaybackModel } from '../app/usePlaybackModel'
import { createSimulationWorkerClient } from '../simulation/worker/client'
import { handleRequest } from '../simulation/worker/handler'
import type { WorkerRequest, WorkerResponse } from '../simulation/worker/protocol'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { buildPlaybackModelFromConfig } from '../simulation/playback'
import type { SimulationConfig } from '../simulation/models/types'

/** 応答を任意のタイミングまで保留できるフェイク Worker（supersede の検証用） */
class ControllableWorker {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null
  onerror: ((event: unknown) => void) | null = null
  terminated = false
  private queued: (() => void)[] = []
  /** 受け取ったリクエスト（supersede で何回投げ直されたかの確認用） */
  readonly received: WorkerRequest[] = []

  constructor(private readonly manual: boolean) {}

  postMessage(request: WorkerRequest): void {
    this.received.push(request)
    const deliver = (): void => {
      handleRequest(structuredClone(request), (response) => {
        if (this.terminated) return
        this.onmessage?.({ data: structuredClone(response) } as MessageEvent<WorkerResponse>)
      })
    }
    if (this.manual) this.queued.push(deliver)
    else void Promise.resolve().then(deliver)
  }

  /** 保留していた応答を流す */
  flush(): void {
    const pending = this.queued
    this.queued = []
    for (const deliver of pending) deliver()
  }

  terminate(): void {
    this.terminated = true
    this.queued = []
  }
}

function installClient(manual = false): ControllableWorker[] {
  const workers: ControllableWorker[] = []
  setPlaybackClientForTesting(
    createSimulationWorkerClient(() => {
      const w = new ControllableWorker(manual)
      workers.push(w)
      return w as unknown as Worker
    }),
  )
  return workers
}

afterEach(() => {
  setPlaybackClientForTesting(null)
})

function Probe({ config, enabled = true }: { config: SimulationConfig; enabled?: boolean }): ReactElement {
  const { model, error, computing } = usePlaybackModel(config, enabled)
  return (
    <div>
      <span data-testid="computing">{String(computing)}</span>
      <span data-testid="error">{error ?? ''}</span>
      <span data-testid="agents">{model === null ? '' : String(model.agents.length)}</span>
      <span data-testid="title">{model === null ? '' : model.result.config.scriptId}</span>
    </div>
  )
}

describe('usePlaybackModel', () => {
  it('computing → ready へ遷移し、非 Worker 経路と同じモデルを返す', async () => {
    installClient()
    const config = makeDefaultConfig('ja')
    config.audienceSpec.size = 8
    render(<Probe config={config} />)

    // 初期は実行中
    expect(screen.getByTestId('computing')).toHaveTextContent('true')

    await waitFor(() => expect(screen.getByTestId('computing')).toHaveTextContent('false'))
    const direct = buildPlaybackModelFromConfig(config)
    if (!direct.ok || direct.model === undefined) throw new Error('direct build failed')
    expect(screen.getByTestId('agents')).toHaveTextContent(String(direct.model.agents.length))
    expect(screen.getByTestId('error')).toHaveTextContent('')
  })

  it('enabled=false のときは実行せず、computing も false', async () => {
    const workers = installClient()
    render(<Probe config={makeDefaultConfig('ja')} enabled={false} />)
    await waitFor(() => expect(screen.getByTestId('computing')).toHaveTextContent('false'))
    expect(screen.getByTestId('agents')).toHaveTextContent('')
    expect(workers[0]?.received ?? []).toHaveLength(0)
  })

  it('未知プリセットは error として表示される', async () => {
    installClient()
    const config = makeDefaultConfig('ja')
    config.audienceSpec.typePresetId = 'aud_nope'
    render(<Probe config={config} />)
    await waitFor(() => expect(screen.getByTestId('error')).toHaveTextContent('aud_nope'))
    expect(screen.getByTestId('computing')).toHaveTextContent('false')
  })

  it('config が変わると再実行し、最新の結果だけを反映する（supersede）', async () => {
    const workers = installClient(true) // 応答を手動で流す
    const first = makeDefaultConfig('ja')
    first.audienceSpec.size = 4
    const view = render(<Probe config={first} />)

    const second = makeDefaultConfig('ja')
    second.audienceSpec.size = 9
    view.rerender(<Probe config={second} />)

    // 保留していた応答（1 件目・2 件目）をまとめて流す
    for (const w of workers) w.flush()

    await waitFor(() => expect(screen.getByTestId('computing')).toHaveTextContent('false'))
    // 反映されるのは最新の config の結果（9 人）だけ
    expect(screen.getByTestId('agents')).toHaveTextContent('9')
  })

  it('実行中に config が変わると terminate され、古い実行は破棄される', async () => {
    const workers = installClient(true)
    const first = makeDefaultConfig('ja')
    const view = render(<Probe config={first} />)
    expect(workers[0]?.received).toHaveLength(1)

    const second = makeDefaultConfig('ja')
    second.audienceSpec.size = 7
    view.rerender(<Probe config={second} />)

    // 1 つ目の Worker は実行中に terminate され、2 つ目が作られる
    expect(workers[0]?.terminated).toBe(true)
    expect(workers.length).toBeGreaterThan(1)

    for (const w of workers) w.flush()
    await waitFor(() => expect(screen.getByTestId('agents')).toHaveTextContent('7'))
  })

  it('アンマウント後に応答が来ても setState しない（警告・リーク防止）', async () => {
    const workers = installClient(true)
    const view = render(<Probe config={makeDefaultConfig('ja')} />)
    view.unmount()
    // アンマウント後に応答を流す
    for (const w of workers) w.flush()
    await waitFor(() => expect(workers[0]?.received.length).toBeGreaterThan(0))
    // ここで例外・警告が出ないこと自体が検証（seq ガードで捨てられる）
  })

  it('Worker 非対応環境（フォールバック）でも同じ結果になる', async () => {
    setPlaybackClientForTesting(createSimulationWorkerClient(() => null))
    const config = makeDefaultConfig('ja')
    config.audienceSpec.size = 6
    render(<Probe config={config} />)
    await waitFor(() => expect(screen.getByTestId('computing')).toHaveTextContent('false'))
    const direct = buildPlaybackModelFromConfig(config)
    if (!direct.ok || direct.model === undefined) throw new Error('direct build failed')
    expect(screen.getByTestId('agents')).toHaveTextContent(String(direct.model.agents.length))
  })
})
