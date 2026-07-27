/**
 * メインスレッド ↔ シミュレーション Worker のメッセージ契約（DV25 / Phase 2 Worker 化）。
 *
 * 設計の要点:
 *
 * - **リクエストは 1 件につき「終端メッセージ」がちょうど 1 通**返る。
 *   `simulate` は `simulated`、Monte Carlo 系は `runDone` を 0 回以上流したあと `completed`。
 *   どのリクエストも失敗時は `failed` が終端になる。
 * - **Monte Carlo は run ごとの指標だけを流す**（`runDone`）。1 run あたり約 322 バイトなので
 *   転送コストは実質ゼロで、メインスレッド側が累積する。この設計により
 *   `worker.terminate()` を実行途中に呼んでも**完了済み run の結果は失われない**
 *   （現行の「run と run の間でしか中断できない」実装より確実。ui_design.md §4 の中断 UX）。
 * - **すべて構造化クローン可能な純データ**（関数・クラスインスタンス・Symbol を含まない）。
 *   `PlaybackModel` が持つ `Map` 等の派生構造は境界を跨がせず、メインスレッド側で
 *   `derivePlaybackModel()` により再構築する（playback.ts 参照）。
 *
 * 決定性（不変条件 I2）: 構造化クローンは IEEE-754 の数値を厳密に保存するため、この境界を
 * 跨いでも結果は変わらない。これは机上の議論に留めず `src/test/workerHandler.test.ts` で
 * 「境界を通した経路 == 通さない経路」を機械的に検証する。
 */
import type { McMetricKey, MonteCarloInput, RunCondition } from '../monteCarlo'
import type { SimulationConfig } from '../models/types'
import type { PlaybackCore } from '../playback'

/** run 単位のスカラー指標（extractRunMetrics の戻り値と同型） */
export type RunMetrics = Record<McMetricKey, number | null>

export type WorkerRequest =
  /** 単発シミュレーション（Simulation / Results 画面） */
  | { kind: 'simulate'; id: number; config: SimulationConfig }
  /** 分布（単一条件）。run ごとに runDone を流す */
  | { kind: 'monteCarlo'; id: number; input: MonteCarloInput }
  /** A/B 比較。同一 seed 列でペアリングし、run ごとに a/b 両方を流す */
  | {
      kind: 'compare'
      id: number
      conditionA: RunCondition
      conditionB: RunCondition
      runs: number
      baseSeed: number
    }

/**
 * `id` を除いたリクエスト（id はクライアントが採番するため呼び出し側は指定しない）。
 * 素の `Omit<WorkerRequest, 'id'>` はユニオンに分配されず共通キーだけに潰れてしまうため、
 * 条件型で分配する（`kind` ごとの固有プロパティを保つ）。
 */
export type WorkerRequestPayload = WorkerRequest extends infer T
  ? T extends WorkerRequest
    ? Omit<T, 'id'>
    : never
  : never

export type WorkerResponse =
  /** simulate の終端 */
  | { kind: 'simulated'; id: number; core: PlaybackCore }
  /** Monte Carlo の中間（run 1 件ぶん）。compare のときのみ b が非 null */
  | { kind: 'runDone'; id: number; index: number; seed: number; a: RunMetrics; b: RunMetrics | null }
  /** Monte Carlo の終端 */
  | { kind: 'completed'; id: number }
  /**
   * 中断による終端。**Worker からは送られず、`terminate()` を受けたクライアントが生成する**
   * （Worker はスレッドごと止まるので自分では何も送れない）。
   * 異常終了（`failed`）と区別できるようにすることで、呼び出し側は
   * 「完了済み run だけで集計して中断表示にする」か「エラー表示にする」かを判断できる。
   */
  | { kind: 'aborted'; id: number }
  /** 全リクエスト共通の異常終端 */
  | { kind: 'failed'; id: number; message: string }

/** 終端メッセージ（これを受け取ったらそのリクエストは完了） */
export function isTerminal(response: WorkerResponse): boolean {
  return response.kind !== 'runDone'
}
