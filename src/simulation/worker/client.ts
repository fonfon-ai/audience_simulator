/**
 * メインスレッド側の Worker クライアント（DV25 / Phase 2 Worker 化）。
 *
 * 役割:
 * - Worker の遅延生成・使い回し・`terminate()` による破棄と再生成
 * - リクエスト id による応答の対応付け（設定変更で古い実行が残っても取り違えない）
 * - **Worker 非対応環境へのフォールバック**
 *
 * フォールバック（完了条件の 3 番目）: `typeof Worker === 'undefined'` か、Worker 生成が
 * 例外を投げた場合は、同じ `handleRequest()` を**メインスレッドで同期実行**する。
 * 結果は Worker 経路と同一（`src/test/workerHandler.test.ts` で検証）だが、当然ながら
 * ブロッキングは解消されない。実運用で到達するのは Worker を無効化した特殊環境のみで、
 * 現代ブラウザはすべて module worker に対応している。
 *
 * 副次的な利点として、**jsdom には Worker が無いため既存テストは自動的にこの経路を通る**。
 * そのため UI 側を Worker 化しても既存テストは書き換えなしで意味を保つ。
 */
import { handleRequest } from './handler'
import {
  isTerminal,
  type WorkerRequest,
  type WorkerRequestPayload,
  type WorkerResponse,
} from './protocol'

/** 実行中リクエストの購読者。中間メッセージ（runDone）も含めて全応答を受け取る。 */
type Subscriber = (response: WorkerResponse) => void

export interface SimulationWorkerClient {
  /** true なら実 Worker、false ならメインスレッド同期実行（フォールバック） */
  readonly usingWorker: boolean
  /**
   * リクエストを送り、終端メッセージが来るまで `onResponse` を呼び続ける。
   * 戻り値は終端メッセージで解決する Promise。
   */
  send(request: WorkerRequestPayload, onResponse?: Subscriber): Promise<WorkerResponse>
  /**
   * 実行中のリクエストを Worker ごと即座に停止する（中断）。
   * 未解決の Promise は `aborted` で解決される（異常終了 `failed` とは区別する）。
   * 次回 send で Worker は再生成される。
   */
  terminate(): void
}

/** Worker を生成する。非対応・生成失敗時は null（呼び出し側がフォールバックする）。 */
function spawnWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null
  try {
    return new Worker(new URL('./simulation.worker.ts', import.meta.url), { type: 'module' })
  } catch {
    // CSP 等で生成できない環境。同期フォールバックへ倒す。
    return null
  }
}

export function createSimulationWorkerClient(
  spawn: () => Worker | null = spawnWorker,
): SimulationWorkerClient {
  let worker: Worker | null = null
  /** spawn が null を返す/例外を投げるまでは true。false になったら以後は同期フォールバック。 */
  let supported = true
  let nextId = 1
  const subscribers = new Map<number, { onResponse?: Subscriber; settle: (r: WorkerResponse) => void }>()

  function detach(): void {
    if (worker === null) return
    worker.onmessage = null
    worker.onerror = null
    worker.terminate()
    worker = null
  }

  function ensureWorker(): Worker | null {
    if (!supported) return null
    if (worker !== null) return worker
    let created: Worker | null = null
    try {
      created = spawn()
    } catch {
      // 生成自体が例外を投げる環境（CSP 等）も未対応として扱い、同期フォールバックへ倒す
      created = null
    }
    if (created === null) {
      supported = false
      return null
    }
    created.onmessage = (event: MessageEvent<WorkerResponse>): void => {
      const response = event.data
      const entry = subscribers.get(response.id)
      if (entry === undefined) return // terminate 済み・supersede 済みの応答は捨てる
      entry.onResponse?.(response)
      if (isTerminal(response)) {
        subscribers.delete(response.id)
        entry.settle(response)
      }
    }
    created.onerror = (): void => {
      // Worker 自体が落ちた場合は全リクエストを失敗として解決し、次回は作り直す
      const message = 'シミュレーション Worker が異常終了しました'
      for (const [id, entry] of subscribers) entry.settle({ kind: 'failed', id, message })
      subscribers.clear()
      detach()
    }
    worker = created
    return created
  }

  // 生成可否をここで確定させ、`usingWorker` を副作用のない単純な参照にする。
  // 併せて Worker チャンクを先に読み込ませ、最初のシミュレーションを待たせない。
  ensureWorker()

  return {
    get usingWorker(): boolean {
      return supported
    },

    send(request, onResponse): Promise<WorkerResponse> {
      const id = nextId++
      const full = { ...request, id } as WorkerRequest
      const active = ensureWorker()

      if (active === null) {
        // フォールバック: 同じ handler をメインスレッドで同期実行する
        let terminal: WorkerResponse = { kind: 'failed', id, message: '応答がありませんでした' }
        handleRequest(full, (response) => {
          onResponse?.(response)
          if (isTerminal(response)) terminal = response
        })
        return Promise.resolve(terminal)
      }

      return new Promise<WorkerResponse>((resolve) => {
        subscribers.set(id, { onResponse, settle: resolve })
        active.postMessage(full)
      })
    },

    terminate(): void {
      // 実行中のものが無ければ Worker は破棄しない。設定を 1 文字編集するたびに
      // supersede（terminate → send）が走るため、毎回作り直すと Worker の再初期化
      // コストを無駄に払うことになる。実行中が無い＝Worker は待機中なので使い回せる。
      const hadPending = subscribers.size > 0
      for (const [id, entry] of subscribers) {
        entry.settle({ kind: 'aborted', id })
      }
      subscribers.clear()
      if (hadPending) detach()
    },
  }
}
