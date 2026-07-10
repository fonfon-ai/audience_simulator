# CAS 実装計画

Status: Draft v0.1

## 1. 推奨技術構成

| 項目 | 選定 | 理由 |
| --- | --- | --- |
| フレームワーク | React 19 + TypeScript（strict） | UGS踏襲。エコシステム・作者の既存知見 |
| ビルド | Vite（`base: '/CAS/'`） | UGS踏襲。Pagesのサブパス対応 |
| テスト | Vitest（+ Phase 2でfast-check） | UGS踏襲 |
| Lint | oxlint + カスタムルール（sim内Math.random禁止、dangerouslySetInnerHTML禁止） | UGS踏襲 + 本プロジェクト固有の禁止事項の機械化 |
| スキーマ検証 | zod（唯一の追加ランタイム依存候補） | JSON import検証の手書きは保守コスト高。バンドル増は許容範囲。依存ゼロを優先するなら手書きバリデータに変更可（判断点D1） |
| チャート | SVG手書き | UGS踏襲。判断点D2で再評価 |
| 状態管理 | useReducer + Context | 依存追加なしで足りる規模 |
| デプロイ | GitHub Actions → GitHub Pages（lint/test/build成功時のみ） | UGS踏襲 |
| PWA | 手書きmanifest + SW（Phase 2） | UGS踏襲 |

## 2. リポジトリ構成（新規・独立リポジトリ CAS）

```
CAS/
  docs/                      本設計文書一式（リポジトリに同梱して維持）
  public/                    manifest等（Phase 2）
  src/
    sim/                     ← 純ロジック。Reactを一切importしない
      types.ts               ドメイン型
      coefficients.ts        ModelCoefficients（modelVersion含む）
      rng.ts                 seed付きRNG + ストリーム分割
      generate/              観客生成・プリセット→Agent実体化
      pipeline/              Stage1〜10を段ごとにモジュール分割
        attention.ts / perception.ts / comprehension.ts / expectation.ts
        appraisal.ts / amusement.ts / social.ts / expression.ts
        feedback.ts / stateUpdate.ts
      engine.ts              tickループ（pipelineの合成のみ、式を持たない）
      metrics/               event / script / segment 各集計
      monteCarlo.ts
      validate/              zodスキーマ + 整合性ルール
      presets/               audience 8種 / venue 6種 / script サンプル
    ui/
      screens/               Setup / Simulation / Results / MonteCarlo / About
      components/            VenueView(SVG) / charts / Inspector / EventLog / …
      store.ts               reducer + Context
      i18n/ja.ts             文言辞書（ⓘ説明文含む）
    App.tsx / main.tsx
  .github/workflows/pages.yml
  LICENSE (MIT) / README.md / PRIVACY.md
```

engine.tsを「合成のみ」にし式をpipeline各段に置くのは、UGSの単一engine方式からの意図的変更（ugs_analysis.md §3-3）。

## 3. フェーズ定義

### MVP（product_spec.md F1〜F14簡易 + F19最低限）

含む: 4画面、8+6プリセット、オリジナルサンプル台本3本、3層指標、条件A/B比較、JSON import/export + zod検証、localStorage保存、演者フィードバック簡易版、決定性・不変条件テスト、CI→Pagesデプロイ、About/プライバシー/著作権注意。
含まない: PWA、プロパティベーステスト、Worker、テキストからの雛形生成、校正、英語UI。

### Phase 2

演者フィードバック精緻化（timingStabilityの表出、stress→delivery揺らぎ）、fast-check導入、Web Worker化（MC並列）、PWA、台本テキスト→イベント雛形のルールベース支援、CSP metaタグ適用、E2Eスモーク（Playwright）検討。

### Phase 3

係数校正モード（実測反応データJSON import→最適化はブラウザ内の単純グリッド/CMA-ES系から検討）、感度分析UI、会場音響・視認性モデル、英語UI。

## 4. MVP実装ステップ（各ステップはCIグリーンで完結）

| Step | 内容 | 完了条件 |
| --- | --- | --- |
| S1 | リポジトリ雛形: Vite+React+TS+oxlint+Vitest+CI workflow+LICENSE | 空アプリがPagesに自動デプロイされる |
| S2 | rng.ts + types.ts + coefficients.ts | RNG統計スモーク・ストリーム独立性テスト green |
| S3 | validate/（zodスキーマ・整合性ルール） | 不正JSONテスト群 green |
| S4 | generate/ + presets（観客・会場） | 「全員同一属性」「seed再現」テスト green |
| S5 | pipeline Stage1〜6（社会項なしの個人反応） | 単調性テスト（comprehensibility/inhibition）green |
| S6 | pipeline Stage7〜10 + engine.ts + venue更新 | 伝播0/最大テスト、I1〜I10 green |
| S7 | metrics/ 三層 + callbackLift反実仮想 | 空台本・0人・指標定義テスト green |
| S8 | monteCarlo.ts | I7、分布統計テスト green |
| S9 | UI: Setup（エディタ・import/export・保存） | 手動確認 + スモークテスト |
| S10 | UI: Simulation（VenueView・時系列・ログ・インスペクター） | 300人で30fps相当の描画（間引き可） |
| S11 | UI: Results + export | 指標ⓘ辞書完備 |
| S12 | UI: Monte Carlo + A/B比較 + 条件警告 | 比較の凍結/警告テスト |
| S13 | About/プライバシー/README整備、性能ベンチ、リリースv0.1.0 | product_spec §8成功条件の確認 |

依存関係: S2→S3→S4→S5→S6→S7→S8 は直列。S9以降はS4完了時点から並行着手可（モック結果で開発）。

## 5. 判断点（Decision Points）

| ID | 判断 | 期限 | 既定 |
| --- | --- | --- | --- |
| D1 | zod採用 vs 手書きバリデータ | S3着手時 | zod採用（バンドル+約13KB gzipを許容） |
| D2 | チャートライブラリ導入 | S11着手時 | 手書きSVG続行。ヒストグラム+重ね棒で工数超過なら再評価 |
| D3 | Worker前倒し | S10性能計測後 | 予算内なら Phase 2 |
| D4 | tickSecondsの可変化 | MVP中は固定0.25 | 固定 |

## 6. リスク登録簿

| リスク | 影響 | 緩和策 |
| --- | --- | --- |
| 【技術・最大】観客×イベント×tickの計算とSVG描画で主スレッドが詰まる（特にMC実行とモバイル） | UI凍結、モバイルで実用不可 | 反応計算はイベント開始tickのみ・持続は減衰式で軽量化 / 描画は状態差分のみ更新・強度の量子化 / 予算超過即Worker化（D3）/ 上限値（300人・200run）をUIで強制 |
| 【研究・最大】根拠のない係数の出力が「予測」として信じられる・共有される | 誤用、属性ステレオタイプの再生産 | 全画面フッター免責 / ⓘに「恣意的初期値」明記 / 単一総合点を出さない設計 / セグメント差は「プリセットの仮定の帰結」と表示 / export JSONにもmodelVersionと免責文字列を埋め込む |
| featureVector 17次元の手入力が重く利用されない | Setup離脱 | eventType選択時に典型値を自動プリセット（編集可）/ サンプル台本を出発点にする導線 |
| 係数間の相互作用で意図しない退化（常時笑う/全く笑わない） | モデル信頼性 | 傾向テスト（validation_plan §3）を係数変更のガードにする / contagionCeiling等の構造的上限 |
| callbackLift反実仮想の実装が複雑化 | 工数超過 | 該当イベントのStage4〜6のみ純関数再評価に限定。困難ならMVPは「callbackイベント平均 vs joke平均」の単純比較に降格（ⓘで定義差を明示） |
| zod/依存追加によるビルド・保守負担 | 小 | D1で明示判断、依存は最大1つに制限 |
| localStorage容量・破損 | 保存機能不全 | 超過検出・スロット管理・importでの復旧経路 |
| GitHub PagesでCSPヘッダ不可 | セキュリティ強化の限界 | metaタグCSPの限界をdocsに明記、外部リソース読み込みゼロ設計で実質リスク低減 |

## 7. 次に実行すべき1タスク

**S1: リポジトリ雛形の構築**（Vite + React + TS strict + oxlint + Vitest + `.github/workflows/pages.yml` + MIT LICENSE + README骨子）。空の「Hello CAS」ページがlint/test/build成功時のみPagesへ自動デプロイされる状態を作る。以降の全ステップの検証基盤になるため最初に固める。
