# Comedy Audience Simulator (CAS)

Hypothesis-driven audience reaction simulation

漫才・コント・ピン芸・落語などの台本（時間軸上のイベント列）に対し、属性・心理状態・ユーモア嗜好の異なる観客エージェント集団が時間進行とともにどう反応するかを、ブラウザ内で再現可能に観察・比較するシミュレーターです。

## 現在の状態

**MVP 実装中です（S1「リポジトリ雛形」〜 S7「三層指標（EventMetrics / ScriptMetrics / SegmentMetrics）」完了）。**
画面は 5 タブ（Setup / Simulation / Results / Monte Carlo / About）の仮実装のみで、シミュレーション本体は未実装です。実装ステップの全体像は [docs/implementation_plan.md](docs/implementation_plan.md) を参照してください。

## 重要な注意（仮説モデルについて）

本アプリは **仮説モデル** によるシミュレーターです。

- すべての式・係数は未検証の仮説であり、**実際の観客反応を保証・予測するものではありません**
- ネタの面白さを断定する採点機ではありません
- 属性（年齢帯・性別など）ごとの反応差はプリセット上の仮定の帰結であり、実在集団の性質の記述ではありません

詳細は [docs/simulation_model.md](docs/simulation_model.md) §10「モデルの既知の限界」を参照してください。

## セットアップ

前提: Node.js 20 以上（開発は Node 24 で確認）

```bash
git clone <repository-url>
cd comedy-audience-simulator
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
| `npm run dev` | 開発サーバー起動（http://localhost:5173/comedy-audience-simulator/） |
| `npm run lint` | oxlint による静的検査 |
| `npm run typecheck` | TypeScript 型検査（`tsc -b`） |
| `npm run test` | テスト実行（Vitest、単発） |
| `npm run test:watch` | テスト実行（watch モード） |
| `npm run build` | 型検査 + 本番ビルド（`dist/` へ出力） |
| `npm run preview` | ビルド結果のローカル確認 |

## テスト

```bash
npm run test
```

現時点のテスト:

- React アプリの smoke test（5 タブ・タイトル・共通フッターの表示、タブ切り替え）
- seed 付き乱数生成器の再現性テスト（同一 seed → 同一数列、異なる seed → 異なる数列）
- ストリーム分割の独立性テスト・統計スモークテスト（平均・分散・ヒストグラム）
- Monte Carlo 用 run seed 導出（`hash(baseSeed, i)`）のテスト
- `src/simulation` 配下に `Math.random` が直接書かれていないことの機械検査
  （oxlint の `no-restricted-properties` ルールと Vitest の全ファイル走査で二重に担保）
- JSON import 検証（zod）の不正 JSON テスト群
  （型不一致 / 範囲外 / ID 重複 / 参照切れ / 未来参照 / 規模上限 / 部分 import なし / 警告）
- zod スキーマの出力型とドメイン型（types.ts）の一致の型レベルテスト
- 観客生成のテスト（全分布 sd=0 で全員同一属性 / seed 再現 / 人数変更で既存 agent 不変 /
  座席充填と近傍の決定性 / プリセット 8+6 種のスキーマ適合と JSON 往復）
- 反応パイプラインのテスト（各 Stage の式・不変条件 I1〜I4・「笑わなかった理由」の分類・
  単調性テスト: comprehensibility→理解率 / inhibition→表出率・suppressed 比率、32 固定 seed 平均）
- engine のテスト（決定性 I2 / 評価順不変 I9 / traits 凍結 I10 / 会場笑い量 I6 /
  伝播 0・最大の非退化 / 演者フィードバックの clamp I8 / callback 反実仮想 /
  R9 退化チェック: 標準プリセット×サンプル台本で expressedLaughRate 0.05〜0.8）

## ビルド

```bash
npm run build
```

`tsc -b`（型検査）と `vite build` が実行され、`dist/` に静的ファイルが出力されます。

## GitHub Pages 公開

main ブランチへの push で GitHub Actions（[.github/workflows/pages.yml](.github/workflows/pages.yml)）が起動し、
`npm ci` → lint → test → build がすべて成功した場合のみ GitHub Pages へデプロイされます。

初回のみ、GitHub リポジトリ側で以下の設定が必要です:

1. GitHub 上にリポジトリを作成し、`git remote add origin <url>` して push
2. リポジトリの Settings → Pages → Build and deployment → Source を **GitHub Actions** に設定

**リポジトリ名を変更する場合**: [vite.config.ts](vite.config.ts) の `BASE_PATH` 定数（1 か所）を
`'/<リポジトリ名>/'` に書き換えてください。

## 設計資料（docs/）

本リポジトリの正式な設計資料です。実装と矛盾が見つかった場合は黙って無視せず [docs/deviations.md](docs/deviations.md) に記録します。

| ファイル | 内容 |
| --- | --- |
| [docs/product_spec.md](docs/product_spec.md) | プロダクト仕様（一文定義・設計原則・機能一覧・非機能/セキュリティ要件） |
| [docs/domain_model.md](docs/domain_model.md) | ドメインモデル（台本・観客・会場・反応の型定義と整合性ルール） |
| [docs/simulation_model.md](docs/simulation_model.md) | シミュレーションモデル仕様（10 段反応パイプライン・乱数設計・指標定義・係数） |
| [docs/ui_design.md](docs/ui_design.md) | UI 設計（5 画面 + 共通要素） |
| [docs/validation_plan.md](docs/validation_plan.md) | 検証・テスト計画（不変条件 I1〜I10・傾向テスト・性能テスト） |
| [docs/implementation_plan.md](docs/implementation_plan.md) | 実装計画（技術構成・MVP ステップ S1〜S13・判断点・リスク登録簿） |
| [docs/assumptions.md](docs/assumptions.md) | 仮定一覧（A1〜A18） |
| [docs/design_review.md](docs/design_review.md) | 設計自己レビュー（矛盾・過剰設計・係数根拠の点検） |
| [docs/ugs_analysis.md](docs/ugs_analysis.md) | 先行プロジェクト UGS の調査と再利用方針 |
| [docs/deviations.md](docs/deviations.md) | 設計書と実装の差異記録（実装開始後に追記） |

## ロードマップ

[docs/implementation_plan.md](docs/implementation_plan.md) §4 の MVP 実装ステップに従います。

- [x] S1: リポジトリ雛形（Vite + React + TS strict + oxlint + Vitest + CI → Pages）
- [x] S2: rng.ts + types.ts + coefficients.ts
- [x] S3: schemas/（zod スキーマ・整合性ルール 8 項目・パス付きエラー列挙）
- [x] S4: generate/ + presets（観客 8 種・会場 6 種、seed 付き生成・座席/近傍）
- [x] S5: pipeline Stage1〜6 + Stage8（社会項なしの個人反応。単調性テスト green）
- [x] S6: pipeline Stage7〜10 + engine + venue 更新 + 演者フィードバック（R9 退化チェック通過）
- [x] S7: metrics 三層（局所 8 / 台本構成 12 / 観客適合 6 軸）+ callbackLift 反実仮想 + runSimulation
- [ ] S8: monteCarlo
- [ ] S9〜S12: UI（Setup / Simulation / Results / Monte Carlo）
- [ ] S13: About・プライバシー・README 整備、リリース v0.1.0

MVP 以降は Phase 2（PWA・fast-check・Web Worker 化など）、Phase 3（係数校正・感度分析・英語 UI など）を予定しています（[docs/product_spec.md](docs/product_spec.md) §5）。

## ライセンス

MIT License（[LICENSE](LICENSE)）
