/**
 * シミュレーション Worker のエントリポイント（DV25 / Phase 2 Worker 化）。
 *
 * **意図的にロジックを持たない数行のアダプタ**にしてある。処理本体は `handler.ts` の
 * `handleRequest()` にあり、そちらは Worker API を参照しない純関数なので vitest から
 * 直接テストできる（jsdom は Worker 未実装のため。handler.ts の docstring 参照）。
 * 未テストで残るのはこのファイルの配線だけになる。
 *
 * 中断はこの中では扱わない。呼び出し側が `worker.terminate()` でスレッドごと止める
 * （実行途中の run も即座に停止する）。
 */
import { handleRequest } from './handler'
import type { WorkerRequest, WorkerResponse } from './protocol'

/**
 * Worker グローバルのうち本ファイルが使う部分だけの最小型。
 * TS の "WebWorker" lib は DOM lib と `self` 等の宣言が衝突するため、
 * lib を足さずに構造的に型付けする（tsconfig.app.json は DOM を要求する SPA 本体と共用）。
 */
interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
  postMessage(message: WorkerResponse): void
}

const ctx = self as unknown as WorkerScope

ctx.onmessage = (event: MessageEvent<WorkerRequest>): void => {
  handleRequest(event.data, (response: WorkerResponse) => {
    ctx.postMessage(response)
  })
}
