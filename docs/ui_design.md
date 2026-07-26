# CAS UI設計

Status: Draft v0.1。MVPの4画面 + 共通要素。デスクトップ優先・モバイル閲覧可（UGS同様iPhone Safari対応）。

## 0. 全体構成

- 上部タブナビゲーション: **Setup / Simulation / Results / Monte Carlo / About**
- 画面遷移してもSimulationConfigと実行状態はアプリ全体のストア（React state、単一reducer）に保持
- 全画面共通フッター: 「本アプリは仮説モデルによるシミュレーターであり、ネタの面白さを判定するものではありません」＋ modelVersion
- すべての指標名の横にⓘ。クリックで「意味 / 計算方法 / 前提となる仮定 / 解釈上の注意」の4項目ポップオーバー（定義はsimulation_model.mdから生成した辞書を参照）
- 危険操作（Reset、設定削除、import上書き）は確認ダイアログ

## 1. Setup画面

3カラム（狭幅では縦積み）:

**左: 実行条件**
- 台本タイトル・ジャンル（format）
- 観客人数（0〜300、0はテスト・デモ用として許可し警告表示）
- Seed（数値入力 + 🎲ランダム生成）
- 観客プリセット（8種、選択で説明文表示）
- 会場プリセット（6種、同上）
- 「Resetで反映」バッジ: 観客・会場・台本系の変更は再生成が必要なことをUGS方式で明示

**中央: 台本エディタ**
- ScriptEventの表形式リスト（startTime / duration / performer / eventType / text）
- 行クリックで詳細ドロワー: featureVector 17スライダー・delivery 8スライダー（各項目にⓘ）、targetEventIdsのセレクタ（callback等のみ有効。参照可能なのは自分より前のイベントのみ）
- 行の追加・複製・削除・時刻順ソート
- タイムラインバー表示（イベント密度の俯瞰）
- バリデーションエラーはインライン表示（保存はできるが実行不可）

**右: 保存とデータ**
- 台本プリセット読込（完全オリジナルのサンプル3本以上: 漫才/コント/落語調 各1）
  - P2-3 以降、一覧は表示言語に一致する台本のみを出す（A23）。「3本以上」は**言語ごとに**評価する。
    P2-4 時点で ja 4 本（漫才3/コント1）・en 2 本（スタンダップ1/コント1）。落語調は今後追加。
- JSON import（ファイル/貼り付け。スキーマ検証エラーはパスと理由を列挙して全拒否）
- JSON export
- localStorageスロット保存/読込/削除（残容量表示、超過時は保存失敗を明示し古いスロット削除を案内）
- 著作権注意書き常設: 「著作権のある台本を入力して公開・共有しないでください。入力内容は外部送信されません（保存先はこのブラウザのlocalStorageのみ）」

## 2. Simulation画面

**上部コントロールバー**: Start / Pause / Step(1 tick) / Reset ・ 再生速度（0.5x/1x/2x/4x）・ 現在時刻 `mm:ss / mm:ss` ・ 進行バー

**中央左: 会場ビュー（SVG）**
- 座席グリッド。1席=1観客の円
- 塗り: 笑い強度のヒートマップ（白→暖色、強度で半径もわずかに拡大）
- 表示トグル: 「理解できなかった観客を表示」（❓マーカー重畳）/「不快反応」/「注意逸れ」
- ステージ帯に現在の発話イベント（performer名 + text + eventType バッジ）
- 色以外の冗長表現（マーカー形状）でアクセシビリティ確保
- 観客クリック → インスペクター

**中央右: 時系列パネル**
- 会場笑い量の折れ線（現在時刻カーソル付き、イベント開始位置に目盛り）
- roomWarmth / collectiveAttention / collectiveTension / roomFatigue の小型スパークライン4本

**下部左: イベントログ**
- 例: 「[02:14] joke『…』: 表出 62% / 理解 88%。前列で強い笑い、後方はつられ笑いが中心」
- フィルタ: 全て / 笑い発生 / 理解低下 / 不快 / 演者状態変化

**下部右: 観客インスペクター**
- traits要約、state各値のバー、直近イベントのAudienceReaction（understood → amusement → laughed の分岐と primaryReason / noLaughReason を日本語で）
- 「この人はなぜ笑わなかったか」を1文で表示（4区別の文言をそのまま使用）

## 3. Results画面

実行完了後に有効化。ヘッダに実行条件（seed / プリセット / 人数 / modelVersion / coefficientsハッシュ）と「この結果は現在の設定と一致しています/一致していません」の整合表示。

- **イベント別反応表**: 局所性能8指標。列ヘッダⓘ、confusionRate・offenseRateが高い行をハイライト
- **笑い量時系列**: Simulation画面と同一データの静的グラフ + longestDrySpell区間の網掛け表示（中だるみ）
- **台本構成指標カード**: timeToFirstLaugh〜endingLift。callbackLiftには「反実仮想比較による推定」ⓘ
- **理解率と表出笑い率の差**: イベント別に comprehensionRate と expressedLaughRate を重ね棒で表示し、乖離（理解されたが笑いにならない区間）を可視化
- **観客層別比較**: セグメント軸を切替えるグループ棒グラフ。n併記、n<5に「参考値」バッジ
- **笑わなかった理由の内訳**: NoLaughReason 7分類の積み上げ（全体 + イベント選択時）
- **Export**: result JSON（完全）/ CSV（eventMetrics・segmentMetrics）

## 4. Monte Carlo画面

- 入力: 実行回数（1〜200）/ base seed / 実行ボタン、進捗バー（run単位、中断可）
- 出力（成功率という語を使わない）:
  - 主要指標（laughDensity, timeToFirstLaugh, meanExpressedLaughRate, endingLift 等）の **平均・中央値・標準偏差・p10/p25/p75/p90** の表
  - 各指標のヒストグラム（分布として見せる）
  - 個別run一覧（seed / 主要指標、クリックでそのseedをSetupに転送して単発再現可能）
- **条件A/B比較**: 現在の設定をAとして凍結 → 設定を変更してBを定義 → 同一seed列で両条件をN回実行 → 指標ごとに「A / B / 差分（B−A）/ 差のばらつき（run別差分のSDとp10-p90幅）」を表示。「統計的検定は行っていません。差分は不確実性の幅とあわせて解釈してください」を常設
- **条件変更警告**: 結果表示後に設定・seed・係数が変わると「現在の条件と異なる結果です」バナー（UGS踏襲）
- Monte Carloは単発シミュレーション状態を一時停止するのみで書き換えない（テストで担保）

## 5. About画面

目的、モデルの仮定と限界（simulation_model.md §10の転記）、プライバシー説明（外部送信なし・localStorage・削除方法）、ライセンス、モデルバージョン履歴、免責。

## 6. 実装方針

- グラフはまずSVG手書き（折れ線・棒・ヒストグラム程度なら依存不要、UGS踏襲）。Results/MCで工数超過が見えたら軽量ライブラリ導入を実装計画の判断点で再評価
- 状態管理は useReducer + Context（外部ライブラリなし）。sim実行ループは `requestAnimationFrame` ベースで速度倍率を吸収
- 文言は辞書ファイル（ja.ts）に集約し、Phase 3の英語化に備える（P2-2で実装。キー体系・スコープ・'en'追加手順は docs/i18n.md 参照）
- XSS対策: textは常にReactのテキストノード。`dangerouslySetInnerHTML` 全面禁止（lintで検出）
