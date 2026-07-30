# Comedy Audience Simulator (CAS)

Hypothesis-driven audience reaction simulation

漫才・コント・ピン芸・落語などの台本（時間軸上のイベント列）に対し、属性・心理状態・ユーモア嗜好の異なる観客エージェント集団が時間進行とともにどう反応するかを、ブラウザ内で再現可能に観察・比較するシミュレーターです。

**公開URL: https://fonfon-ai.github.io/audience_simulator/**

## 現在の状態

**MVP 実装完了（S1〜S13）。** 5 画面（Setup / Simulation / Results / Monte Carlo / About）すべてが機能し、GitHub Pages で公開中です。実装ステップの全体像は [docs/implementation_plan.md](docs/implementation_plan.md) を参照してください。

- Setup: 台本編集・観客/会場プリセット選択・係数調整・JSON import/export・localStorage スロット
- Simulation: 座席ヒートマップ・時系列・イベントログ・観客インスペクタ（再生／ステップ）
- Results: 三層指標（イベント別 / 台本構成 / 観客層別）・各指標の ⓘ 4 項目辞書
- Monte Carlo: 複数 run の分布集計・条件 A/B のペア差分比較（進捗／中断つき）
- About: 目的・モデルの限界・セキュリティ／プライバシー／著作権／倫理・免責

## 重要な注意（仮説モデルについて）

本アプリは **仮説モデル** によるシミュレーターです。

- すべての式・係数は未検証の仮説（恣意的初期値・未校正）であり、**実際の観客反応を保証・予測するものではありません**
- ネタの面白さを断定する採点機ではありません
- 属性（年齢帯・性別など）ごとの反応差はプリセット上の仮定の帰結であり、実在集団の性質の記述ではありません

詳細は [docs/simulation_model.md](docs/simulation_model.md) §10「モデルの既知の限界」およびアプリ内 About を参照してください。

## セットアップ

前提: Node.js 20 以上（開発は Node 24 で確認）

```bash
git clone <repository-url>
cd audience_simulator
npm ci
```

備考: devDependencies の `@emnapi/core` / `@emnapi/runtime` は、Windows で生成した
package-lock.json に wasm32 向け optional 依存（`@rolldown/binding-wasm32-wasi` の依存）が
記録されず CI の `npm ci` が失敗する npm の既知問題
（[npm/cli#4828](https://github.com/npm/cli/issues/4828)）への回避策として明示追加している。
**upstream（npm / rolldown 側）の修正が本プロジェクトの環境に行き渡り次第、削除予定。**

## 開発コマンド

| コマンド | 内容 |
| --- | --- |
| `npm run dev` | 開発サーバー起動（http://localhost:5173/audience_simulator/） |
| `npm run lint` | oxlint による静的検査 |
| `npm run typecheck` | TypeScript 型検査（`tsc -b`） |
| `npm run test` | テスト実行（Vitest、単発） |
| `npm run test:watch` | テスト実行（watch モード） |
| `npm run build` | 型検査 + 本番ビルド（`dist/` へ出力） |
| `npm run preview` | ビルド結果のローカル確認 |

開発の基本フロー: `npm run dev` で編集 → `npm run lint && npm run typecheck && npm run test` で確認 → `npm run build` で本番ビルド検証。

## テスト

```bash
npm run test
```

現時点で **360 テスト / 27 ファイル**（すべて green）。主な内容:

- React アプリ・各画面の smoke / 挙動テスト（5 タブ表示・タブ切替、Setup / Simulation / Results / Monte Carlo / About）
- seed 付き乱数生成器の再現性（同一 seed → 同一数列）・ストリーム独立性・統計スモーク
- Monte Carlo の run seed 導出 `deriveRunSeed(baseSeed, i)`・分布統計・A/B ペア差分（S8 との等価性 deepEqual）
- `src/simulation` 配下に `Math.random` が直接書かれていないことの機械検査
  （oxlint の `no-restricted-properties` と Vitest の全ファイル走査で二重担保）
- JSON import 検証（zod）の不正 JSON テスト群（型不一致 / 範囲外 / ID 重複 / 参照切れ / 未来参照 / 規模上限 ほか）
- 観客生成（分布・seed 再現・座席充填と近傍の決定性・プリセットのスキーマ適合と JSON 往復）
- 反応パイプライン（各 Stage の式・不変条件 I1〜I4・「笑わなかった理由」分類・単調性）
- engine（決定性 I2 / 評価順不変 I9 / traits 凍結 I10 / 会場笑い量 I6 / 伝播 0・最大の非退化 /
  演者フィードバック clamp I8 / callback 反実仮想 / R9 退化チェック）
- 三層指標の値レベル・golden 指紋・同梱サンプル台本の検証と笑い発生

## 性能（実測）

`npx vite-node scripts/bench.mts` による単発 run（[scripts/bench.mts](scripts/bench.mts)）の実測値（Node 24 / 開発機、warmup 後の median）:

| 規模 | 実測（median） | 備考 |
| --- | --- | --- |
| 300 人 × 200 イベント（規模上限） | **約 1016 ms**（min 700 / max 1082, n=15） | product_spec §6 目標「< 1000ms」の**境界**。詳細は下記 |
| 100 人 × 100 イベント | 約 84 ms | |
| 300 人 × 20 イベント（サンプル規模の人数上限） | 約 37 ms | |
| 60 人 × 20 イベント（既定サンプル規模） | 約 7 ms | |
| 5 人 × 10 イベント（最小） | 約 0.5 ms | |

**非機能要件（[product_spec.md](docs/product_spec.md) §6）との対応**: 現実的な利用規模（同梱サンプル台本は 20〜37 イベント、既定 60 人）では目標を 1〜2 桁下回る。一方、**規模上限（300 人 × 200 イベント）は目標 1000ms の境界**にあり、開発機の測定では median が僅かに超過した（600,000 agent-event の全計算を主スレッドで実行するため）。product_spec §6 はこの場合の対応として「達成できない場合は Phase 2 の Web Worker 化を前倒し」と定めており、これを **Phase 2 で実施した**（[docs/deviations.md](docs/deviations.md) DV25 クローズ）。

**Phase 2: Web Worker 化（実施済み）**: 単発シミュレーションと Monte Carlo の実行を Web Worker へ移し、**主スレッドの占有をほぼ解消**した。上表は単発 run の計算時間そのもの（Worker 化しても総 CPU 時間は変わらない）で、変わったのは「その間 UI が固まるかどうか」である。同一機での前後比:

| 対象 | 主スレッド占有（前） | 主スレッド占有（後） |
| --- | --- | --- |
| 単発 300 人 × 200 イベント | 1,490 ms | 概ね 190〜360 ms |
| Monte Carlo 200 run × 300 人 | 16,761 ms | 3 ms |

Monte Carlo の中断は `worker.terminate()` によりスレッドごと停止するため、**run の実行途中でも効く**（完了分の集計は失われない）。Worker 非対応環境では同じ処理を主スレッドで実行するフォールバックへ倒れる。設計・メッセージ契約・決定性（I2/I9）の検証方法は [docs/worker.md](docs/worker.md) を参照。

## ビルド

```bash
npm run build
```

`tsc -b`（型検査）と `vite build` が実行され、`dist/` に静的ファイルが出力されます。

## GitHub Pages 公開（デプロイフロー）

main ブランチへの push で GitHub Actions（[.github/workflows/pages.yml](.github/workflows/pages.yml)、ワークフロー名 `CI / Deploy to GitHub Pages`）が起動し、
`npm ci` → lint → test → build がすべて成功した場合のみ GitHub Pages へデプロイされます（失敗時はデプロイされません）。

初回のみ、GitHub リポジトリ側で以下の設定が必要です:

1. GitHub 上にリポジトリを作成し、`git remote add origin <url>` して push
2. リポジトリの Settings → Pages → Build and deployment → Source を **GitHub Actions** に設定

**リポジトリ名を変更する場合**: [vite.config.ts](vite.config.ts) の `BASE_PATH` 定数（1 か所）を
`'/<リポジトリ名>/'` に書き換えてください。

## プライバシー

入力（台本・設定）は外部に送信されず、保存はブラウザの localStorage のみです。詳細は [PRIVACY.md](PRIVACY.md) およびアプリ内 About を参照してください。

## 設計資料（docs/）

本リポジトリの正式な設計資料です。実装と矛盾が見つかった場合は黙って無視せず [docs/deviations.md](docs/deviations.md) に記録します（唯一の正はリポジトリ内 docs/）。

| ファイル | 内容 |
| --- | --- |
| [docs/product_spec.md](docs/product_spec.md) | プロダクト仕様（一文定義・設計原則・機能一覧・非機能/セキュリティ要件・成功条件） |
| [docs/domain_model.md](docs/domain_model.md) | ドメインモデル（台本・観客・会場・反応の型定義と整合性ルール） |
| [docs/simulation_model.md](docs/simulation_model.md) | シミュレーションモデル仕様（10 段反応パイプライン・乱数設計・指標定義・係数） |
| [docs/ui_design.md](docs/ui_design.md) | UI 設計（5 画面 + 共通要素） |
| [docs/validation_plan.md](docs/validation_plan.md) | 検証・テスト計画（不変条件 I1〜I10・傾向テスト・性能テスト） |
| [docs/implementation_plan.md](docs/implementation_plan.md) | 実装計画（技術構成・MVP ステップ S1〜S13・判断点・リスク登録簿） |
| [docs/assumptions.md](docs/assumptions.md) | 仮定一覧（A1〜A22） |
| [docs/design_review.md](docs/design_review.md) | 設計自己レビュー（矛盾・過剰設計・係数根拠の点検） |
| [docs/ugs_analysis.md](docs/ugs_analysis.md) | 先行プロジェクト UGS の調査と再利用方針 |
| [docs/i18n.md](docs/i18n.md) | i18n（辞書のキー体系・ロケール追加手順・翻訳漏れ検出） |
| [docs/worker.md](docs/worker.md) | Web Worker 化（メッセージ契約・決定性の検証・中断・フォールバック・実測） |
| [docs/deviations.md](docs/deviations.md) | 設計書と実装の差異記録（DV1〜DV33） |

## ロードマップ

[docs/implementation_plan.md](docs/implementation_plan.md) §4 の MVP 実装ステップ:

- [x] S1: リポジトリ雛形（Vite + React + TS strict + oxlint + Vitest + CI → Pages）
- [x] S2: rng.ts + types.ts + coefficients.ts
- [x] S3: schemas/（zod スキーマ・整合性ルール 8 項目・パス付きエラー列挙）
- [x] S4: generate/ + presets（観客 8 種・会場 6 種、seed 付き生成・座席/近傍）
- [x] S5: pipeline Stage1〜6 + Stage8（社会項なしの個人反応。単調性テスト green）
- [x] S6: pipeline Stage7〜10 + engine + venue 更新 + 演者フィードバック（R9 退化チェック通過）
- [x] S7: metrics 三層（局所 8 / 台本構成 12 / 観客適合 6 軸）+ callbackLift 反実仮想 + runSimulation
- [x] S8: monteCarlo（分布統計・A/B ペア差分・状態分離 I7）
- [x] S9: Setup 画面（台本編集・プリセット・係数・JSON import/export・localStorage）
- [x] S10: Simulation 画面（座席ヒートマップ・時系列・ログ・インスペクタ）
- [x] S11: Results 画面（三層指標・ⓘ 4 項目辞書）
- [x] S12: Monte Carlo 画面（分布集計・A/B 比較・条件変更警告）
- [x] S13: About・プライバシー・README 整備、性能ベンチ、UI スタイリング、リリース整備

MVP 以降は Phase 2、Phase 3（係数校正・感度分析など）を予定しています（[docs/product_spec.md](docs/product_spec.md) §5）。

Phase 2 の進捗:

- [x] fast-check によるプロパティベーステスト（不変条件 I1〜I10）
- [x] i18n 基盤と英語 UI（[docs/i18n.md](docs/i18n.md)）
- [x] 英語オリジナル台本の同梱（ja 4 本 / en 2 本）
- [x] Web Worker 化（[docs/worker.md](docs/worker.md)、DV25 クローズ）
- [x] バンドルのコード分割（画面の遅延読み込み・Worker からの辞書除去、DV31 クローズ）
- [x] PWA 対応（manifest + Service Worker、オフライン起動。DV36）

## ライセンス

MIT License（[LICENSE](LICENSE)）
