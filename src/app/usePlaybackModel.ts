/**
 * 再生モデルを Worker 経由で構築するフック（DV25 段階 1 / Phase 2 Worker 化）。
 *
 * Simulation 画面と Results 画面が共通で使う。従来は両画面とも `useMemo` の中で
 * `buildPlaybackModelFromConfig()` を同期実行しており、300 人 × 200 イベントでは
 * **描画のたびにメインスレッドを約 2.5 秒ブロック**していた（実測。DV25）。
 *
 * 設計:
 *
 * - 重い実行（generate → engine → metrics）だけを Worker へ出し、返ってきた `PlaybackCore`
 *   から `derivePlaybackModel()` でメインスレッド側の派生構造（Map 等）を組み立てる。
 * - **supersede（先行実行の破棄）**: 台本を 1 文字編集するたびに config が変わるため、
 *   古い実行を捨てて最新だけを走らせる。Worker は単一スレッドなので、単に応答を無視する
 *   だけでは古い実行が終わるまで新しい実行が始まらない。`terminate()` で実行中のものを
 *   即座に止めてから次を投げる（実行中が無ければ Worker は使い回される。client.ts 参照）。
 * - **フォールバック**: Worker 非対応環境では同じ `handleRequest()` がメインスレッドで
 *   同期実行される（client.ts）。結果は同一（workerHandler.test.ts で検証済み）。
 *   ただし Promise で受けるため、フォールバックでも状態遷移は非同期になる
 *   （経路によって挙動が分岐しないよう、あえて単一の非同期パスに統一している）。
 *
 * 画面は 1 つずつしかマウントされない（App.tsx の `<ActiveScreen />`）ため、
 * Worker はモジュールスコープで 1 つ共有する。Monte Carlo は別クライアント（別 Worker）を
 * 使うので、シミュレーションの再実行が MC の実行を止めることはない。
 */
import { useEffect, useRef, useState } from 'react'
import {
  derivePlaybackModel,
  deriveInputFromConfig,
  type PlaybackModel,
} from '../simulation/playback'
import {
  createSimulationWorkerClient,
  type SimulationWorkerClient,
} from '../simulation/worker/client'
import type { SimulationConfig } from '../simulation/models/types'

let sharedClient: SimulationWorkerClient | null = null

/** 単発シミュレーション用の共有クライアント（遅延生成）。 */
function getPlaybackClient(): SimulationWorkerClient {
  sharedClient ??= createSimulationWorkerClient()
  return sharedClient
}

/** テスト用: 共有クライアントを差し替える（null で既定に戻す）。 */
export function setPlaybackClientForTesting(client: SimulationWorkerClient | null): void {
  sharedClient = client
}

export interface PlaybackModelState {
  model: PlaybackModel | null
  /** 実行に失敗した場合のメッセージ（未知プリセット等） */
  error: string | null
  /** 実行中（初回・再実行とも） */
  computing: boolean
}

/**
 * @param config 実行する設定
 * @param enabled false のときは実行しない（検証エラー時など）
 */
export function usePlaybackModel(config: SimulationConfig, enabled: boolean): PlaybackModelState {
  const [state, setState] = useState<PlaybackModelState>({
    model: null,
    error: null,
    computing: enabled,
  })
  /** 最新リクエストの通し番号。古い応答を捨てるために使う */
  const latest = useRef(0)

  useEffect(() => {
    if (!enabled) {
      latest.current += 1 // 実行中のものがあれば、その応答は捨てる
      setState({ model: null, error: null, computing: false })
      return
    }

    const seq = (latest.current += 1)
    setState((prev) => ({ ...prev, computing: true }))

    const client = getPlaybackClient()
    // 先行実行を捨ててから投げる（Worker は単一スレッドのため、待たせると最新が遅れる）
    client.terminate()

    void client.send({ kind: 'simulate', config }).then((response) => {
      if (seq !== latest.current) return // supersede 済み・アンマウント済み
      if (response.kind === 'simulated') {
        setState({
          model: derivePlaybackModel(response.core, deriveInputFromConfig(config)),
          error: null,
          computing: false,
        })
        return
      }
      if (response.kind === 'failed') {
        // terminate による中断（supersede）は上の seq 判定で弾かれるため、ここに来るのは実エラー
        setState({ model: null, error: response.message, computing: false })
      }
    })

    return () => {
      latest.current += 1
    }
  }, [config, enabled])

  return state
}
