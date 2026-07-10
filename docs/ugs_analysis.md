# UGS調査結果とCASへの再利用方針

対象: https://github.com/fonfon-ai/UGS / https://fonfon-ai.github.io/UGS/
調査日: 2026-07-11
調査方法: README全文、package.json、リポジトリ構成の確認（公開Web経由）

## 1. UGSの構造

### 技術構成（package.json より確認）

| 項目 | 内容 |
| --- | --- |
| フレームワーク | React 19 + TypeScript 6 |
| ビルド | Vite 8（`base: '/UGS/'` でPages対応） |
| テスト | Vitest 4（`src/simulation/*.test.ts`） |
| Lint | oxlint（ESLintではない点に注意） |
| 依存 | react / react-dom のみ。チャート・状態管理・UIライブラリなし |
| デプロイ | GitHub Actions（`.github/workflows/pages.yml`）で main push 時に lint / test / build → Pages |
| PWA | vite-plugin-pwa 不使用。`public/` 配下の手書き manifest + Service Worker と推定 |

### ソース構成

```
src/
  App.tsx                  画面状態管理（Start/Pause/Reset/Step、パラメータ）
  simulation/
    types.ts               型定義
    random.ts              seed固定の疑似乱数生成器
    model.ts               初期エージェント生成（seedから再現）
    presets.ts             シナリオプリセット + デフォルトパラメータ
    engine.ts              1tickごとの状態遷移（UI非依存）
    summary.ts             終了サマリー集計
    monteCarlo.ts          Monte Carlo実行・介入比較
    interventions.ts       介入シナリオ定義（パラメータ補正）
  components/              描画のみ（SVG Canvas、パネル群）
```

### 設計上の特徴

1. **ロジックとUIの完全分離**: `engine.ts` / `model.ts` はUIに依存せず、単体テスト可能。描画はSVGコンポーネントが状態を読むだけ。
2. **seed一元管理**: 生成（model.ts）と遷移（engine.ts）が同一のseed付きRNGを使う。Monte Carloは base seed + run index。
3. **プリセット2層構造**: 「場の初期条件を決めるプリセット」と「同じ場への介入（パラメータ補正）」を明確に区別し、比較の意味を壊さない。
4. **観察指標の3手段**: 単発seed（過程理解）/ Monte Carlo（傾向）/ 介入あり・なし比較（差分）という利用順序をREADMEで明示。
5. **断定回避の一貫した文体**: 「モデル上の仮説的近似であり現実を断定しない」「統計的検定は行っていない、解釈は利用者に委ねる」を繰り返し明示。
6. **反映タイミングの明示**: パラメータごとに「即時反映」「Resetで反映」バッジを付け、UIと内部状態の乖離を防ぐ。
7. **理由ログ**: 状態変化を日本語文章で記録し、種類別フィルタを提供。
8. **結果と条件の整合性警告**: 集計結果表示後に条件を変えると「現在の条件と異なる結果です」と警告。

## 2. CASに再利用する設計思想

| UGSの思想 | CASでの適用 |
| --- | --- |
| simulation/ と components/ の分離 | 同一方針。`src/sim/`（純ロジック）と `src/ui/` に分離 |
| seed付きRNG一元化 | 同一方針。ただしCASはRNG消費順序が壊れやすい（エージェント×イベントの二重ループ）ため、RNGをストリーム分割（agent別サブシード）する改良を加える |
| 即時反映 / Resetで反映の区別 | 同一方針。台本・観客生成系はReset反映、再生速度・表示系は即時反映 |
| 理由ログ + フィルタ | 同一方針。CASでは「観客側の理由（noLaughReason）」がログの中心になる |
| プリセット + 条件比較 | 観客プリセット × 会場プリセット × 台本プリセットの直交3軸に拡張。UGSの「介入」に相当するのはMVPでは「条件A/B比較」として一般化 |
| Monte Carloは単発状態と独立 | 同一方針。テスト項目にも明記 |
| 結果と条件の不整合警告 | 同一方針 |
| 断定しない文体・仮定の明示 | 同一方針。CASは「面白さ採点機」と誤解されやすいため、UGS以上に強く前面に出す |
| lint / test / build → Pages | 同一方針（oxlint採用も踏襲） |
| PWA（手書きSW） | 踏襲するがPhase 2に回す（後述） |

## 3. 再利用すべきでない部分

1. **空間モデル**: UGSは2D空間上の移動（接近・離脱）が本質。CASの観客は着席しており移動しない。座席グリッド + 近傍グラフで足り、力学的な位置更新ロジックは持ち込まない。
2. **エージェント状態機械の形**: UGSは「未定→接近→参加/離脱」という一方向の状態機械。CASの観客状態は連続量（attention, mood等）の時系列であり、離散状態機械を主構造にしない。
3. **単一ファイルengine**: UGSは `engine.ts` にルールを集約しているが、CASの反応プロセスは10段のパイプラインで、1ファイルでは肥大化する。段ごとにモジュール分割する。
4. **コードの直接複製**: 型・ロジックはドメインが異なるためすべて新規に書く。複製候補はRNG実装の考え方とCI workflowの構成程度に留める。
5. **依存ゼロ主義の厳格な踏襲**: UGSはチャートもSVG手書きだが、CASは時系列グラフ・分布表示が多い。手書きSVGを基本としつつ、Results/Monte Carloのグラフが複雑化する場合は軽量チャート導入を許容する（実装計画で判断点を明記）。

## 4. UGSから学ぶ「落とし穴」の先回り

- UGSのMonte Carloは統計的検定を持たず、その旨を明記して利用者に委ねている。CASも同様の姿勢を取るが、パーセンタイルと標準偏差の表示を仕様に含めることで「分布として見る」ことを最初からUIに埋め込む。
- UGSの介入効果説明には「効きやすい指標は目安であり保証しない」という注記がある。CASの係数説明にも同型の注記テンプレートを用意する（simulation_model.md参照）。
- UGSはtick 400で強制終了する上限を持つ。CASは台本のdurationSecondsが自然な終端になるため強制上限は不要だが、反応の余韻（ending後の残余tick）を仕様として明示する必要がある。
