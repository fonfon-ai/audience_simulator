# CAS Web Worker 化（DV25 / Phase 2）

Status: **単発シミュレーション・Monte Carlo とも Worker 実行に移行済み**（DV25 クローズ）。
product_spec.md §6 の非機能要件「300 人 × 200 イベントの 1 run が主スレッドで 1 秒未満」に対し、
**主スレッドの占有をほぼ解消**することで応えた（計算量そのものは変わらない）。

## 1. 全体構成

```
src/simulation/worker/
  protocol.ts            — メッセージ契約（WorkerRequest / WorkerResponse）
  handler.ts             — 処理本体。Worker API を参照しない純関数 handleRequest()
  core.ts                — config → PlaybackCore（重い実行結果）
  assemble.ts            — run 単位の指標 → MonteCarloResult / ConditionComparison
  client.ts              — メイン側クライアント（生成・id 対応付け・terminate・フォールバック）
  simulation.worker.ts   — self.onmessage に handleRequest を配線するだけのアダプタ
src/app/usePlaybackModel.ts               — 単発シミュレーション用フック（Simulation / Results）
src/features/monteCarlo/useMonteCarloRunner.ts — Monte Carlo 用フック
```

**Worker のソースを `src/simulation/` 配下に置くのは意図的**。`Math.random` 禁止は
`.oxlintrc.json` の override と `src/test/noMathRandom.test.ts` の走査がどちらも
`src/simulation/**` を対象にしているため、この配置なら**設定変更なしで両方の防御が効く**。
`src/workers/` 等へ置くと両方すり抜ける（実際に probe を置いて確認済み）。

## 2. メッセージ契約

1 リクエストにつき**終端メッセージがちょうど 1 通**返る。

| リクエスト | 中間 | 終端 |
|---|---|---|
| `simulate` | — | `simulated`（`PlaybackCore`） |
| `monteCarlo` / `compare` | `runDone` × N | `completed` |
| （すべて） | — | `failed`（異常）/ `aborted`（中断） |

- **Monte Carlo は run ごとの指標だけを流す**（実測 446 バイト / run）。集計はメイン側が行う。
  これが中断の確実性の根拠になっている（§4）。
- **`PlaybackModel` の派生構造（`Map` 等）は境界を跨がせない**。`PlaybackCore`
  （`result` + `agents`）だけを送り、受信側で `derivePlaybackModel()` が再構築する。
- `aborted` は **Worker からは送られない**。`terminate()` を受けたクライアントが生成する
  （Worker はスレッドごと止まるので自分では何も送れない）。異常終了と区別することで、
  呼び出し側が「完了分で集計して中断表示」か「エラー表示」かを判断できる。

## 3. 決定性（I2 / I9）

構造化クローンは IEEE-754 の数値を厳密に保存するため、境界を跨いでも結果は変わらない。
これを机上の議論に留めず、**`structuredClone` を往復させた経路と通さない経路の完全一致**を
機械的に検証している（`src/test/workerHandler.test.ts`）。

- I2: `PlaybackModel` 丸ごとの `toEqual` 比較を PBT（fast-check）で実施。
  生成器は `properties.test.ts` の `arbConfigTiny` と同条件。
- I9: `reactions` / `eventMetrics` / `timeline` / `schedules` の**並び**まで比較。
- 検出力の実証: Worker 経路の結果に `1e-12` を加算すると 3 件のテストが落ちることを確認済み。

**I7（状態分離）についての注意**: Worker 経路では postMessage の構造化クローンにより
Worker はメインスレッドのオブジェクトに触れられないため、**I7 は構造的に保証される**
（＝ Worker 経路の I7 テストは handler を壊しても落ちない）。I7 が実際に壊れうるのは
**フォールバック経路**（生オブジェクトが `handleRequest` に渡る）なので、検出力を持つのは
そちら側のテストと、`handleRequest` の非破壊性を境界を通さず直接確かめるテストである。

## 4. 中断（terminate）

従来は run と run の間でしか中断フラグを見られず、**実行中の 1 run は止められなかった**うえ、
ループ自体が主スレッドを塞ぐため中断ボタンの反応も遅れた。

Worker 経路では:

- `worker.terminate()` がスレッドを即座に落とすため、**run の途中でも止まる**
- 完了済み run の指標は届いた時点でメイン側に蓄積済みなので、**完了分は失われない**
- したがって既存の「中断しました（M / N run）」UX（ui_design §4）はそのまま成立する

テストでは「3 run 進んだ時点で中断した結果」が「最初から 3 run だけ回した結果」と
厳密に一致することを確認している。

## 5. フォールバック

`typeof Worker === 'undefined'` か Worker 生成が例外を投げる環境（CSP 等）では、
同じ `handleRequest()` を**メインスレッドで同期実行**する。現代ブラウザはすべて
module worker に対応しているため、実運用で到達するのは Worker を無効化した特殊環境のみ。

副次的な利点として、**jsdom には Worker が無いため既存テストは自動的にこの経路を通る**。
そのため UI を Worker 化しても既存テストは書き換えなしで意味を保った
（段階 0 では既存テストの変更が 1 件も発生していない）。

**Monte Carlo のフォールバックだけは例外**で、`runMonteCarloIncremental` /
`compareConditionsIncremental`（`setTimeout(0)` で譲りながら回す従来実装）を残している。
client の同期フォールバックをそのまま使うと 200 run を一気に回して進捗も中断も出せなくなり、
Worker 非対応環境で UX が退行するため。両経路の集計結果が一致することはテストで確認している。

## 6. 実測（この開発機。ハードウェアが違うと絶対値は変わる）

参考: S13 の bench（`scripts/bench.mts`）では 300 人 × 200 イベントが median 約 1016ms
だったが、**同じスクリプトを本機で実行すると median 約 1757ms**（約 1.7 倍遅い機械）。
したがって以下は**同一機での前後比**として読むこと。

### 単発シミュレーション（300 人 × 200 イベント）

| 区間 | 実測 | 実行場所 |
|---|---|---|
| `runPlaybackCore` | 1,468 ms | **Worker スレッド** |
| `structuredClone` 往復 | 342 ms | 受信側のみ主スレッドを塞ぐ |
| `derivePlaybackModel` | 21 ms | 主スレッド |
| （従来の同期実行） | 1,490 ms | 主スレッド（全部） |

→ 主スレッドの停止は **1,490 ms → 概ね 190〜360 ms**。

### Monte Carlo（200 run × 300 人）

| 項目 | 実測 |
|---|---|
| 段階 2 前の主スレッド占有 | **16,761 ms** |
| Worker 側の計算 | 14,059 ms |
| 主スレッド側（境界 + 累積 + 集計） | **3 ms** |
| ストリーム総量 | 87.1 KB（446 バイト / run） |
| `setTimeout(0)` 撤廃による wall-clock 短縮 | 約 2,702 ms |

→ 主スレッドの占有は **16,761 ms → 3 ms**（ほぼ解消）。

## 7. 既知の制約・トレードオフ

- **バンドルの重複**: フォールバックを主スレッドに残す以上、シミュレーションエンジンは
  main チャンクと worker チャンクの両方に含まれる（worker チャンク約 119 kB）。
  DV31（500 kB 警告）と併せて、言語別コード分割の検討時に扱う。
- **計算量は減っていない**: Worker 化は主スレッドを空けるだけで、総 CPU 時間は同じ。
  規模上限での「待ち時間そのもの」を縮めたい場合は、係数計算の最適化か
  複数 Worker への分割（MC は run 単位で並列化可能）が別途必要。
- **実ブラウザでの体感確認は未実施**: 上記はすべて Node 上の区間測定で、
  実ブラウザの `postMessage` 実測ではない。
