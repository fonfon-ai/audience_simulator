# CAS 設計自己レビュー

対象: docs/ 一式（Draft v0.1）。観点: 矛盾 / 過剰設計 / 根拠のない係数 / 実装リスク。
各指摘に処置（Resolved: 文書修正済み / Accepted: リスク受容 / Deferred: 実装時判断）を付す。

## 1. 矛盾・不整合の検出

**R1. Stage 1スキップとStage 7の例外**
「attended不成立なら以降スキップ、ただしStage 7の受動的伝播にだけは進む」は制御フローとして例外的で、pipelineを段直列と説明したこととの緊張がある。→ **Accepted（明文化済み）**: 「ぼんやりしていても爆笑には気づく」は観察したい現象そのものなので残す。実装ではpipelineに `shortCircuit` フラグを渡す明示的な仕様とし、テストで「notAttending者のつられ笑い」を固定ケース化する。

**R2. 反応は開始tickのみ評価（A2）と reactionDelay の関係**
評価は開始tickだが表出はdelay後、という時間差の実装が曖昧だった。→ **Resolved（本文書で確定）**: 評価結果は即時に確定し、`laughStart = eventStart + reactionDelay` からduration分を会場笑い量へ加算するスケジュールとして登録する。社会項が参照するのは「実際に鳴っている笑い」であり、確定済み未表出の反応は参照しない。

**R3. expressedLaughRateの分母**
simulation_model §8で「分母は観客総数、averageのみ表出者数」としたが、0人時のnull規約（A10）との整合を明記していなかった。→ **Resolved**: 分母0はすべてnull。validation_planの0人テストで検証。

**R4. 「離脱傾向」の要求とA11**
要求仕様の観客適合には「離脱傾向」があるが、CASは物理離脱を持たない。→ **Resolved**: segmentMetricsの `disengagement`（終盤のattention+engagement低下幅）として定義済み。UI文言も「離脱」でなく「集中低下」を使い誤解を防ぐ。

## 2. 過剰設計の疑い

**R5. featureVector 17次元 × delivery 8次元の手入力**
最大の過剰設計リスク。真面目に全スライダーを触る利用者はほぼいない。→ **Accepted + 緩和**: eventType選択で典型値を自動充填し、「よく効く5項目」（incongruity/surprise/comprehensibility/aggression/wordplay）を上段に、残りを折りたたみに。次元削減はしない（モデルの表現力と要求仕様を優先）が、Phase 2の雛形生成で入力コストをさらに下げる。

**R6. RNGストリーム分割**
UGSは単一ストリームで成立している。分割は本当に必要か。→ **Accepted**: CASは反実仮想再計算（callbackLift）と「neighborシャッフル不変」テスト（I5関連）を持ち、これらはストリーム独立性がないと成立しない。実装コストは小さい（キー付きハッシュのみ）。

**R7. callbackLiftの反実仮想**
MVPで最も凝った指標であり、工数超過の可能性。→ **Deferred**: implementation_planに降格案（単純比較への切替、ⓘで定義差明示）を明記済み。S7で1日を超えるなら降格する。

**R8. 指標総数（局所8 + 構成12 + セグメント4×6軸）**
多すぎて利用者が読み切れない懸念。→ **Accepted + 緩和**: Results画面は「まず読む4枚のカード」（timeToFirstLaugh / laughDensity / longestDrySpell / endingLift）を最上段に置き、残りは展開式にする（ui_design.mdの実装時詳細）。指標自体は要求仕様どおり全て算出する。

## 3. 根拠のない係数のレビュー

**R9. defaultCoefficients全般**
wPref=0.45等の全数値に実証的根拠はない。→ **Accepted（設計原則で対処済み）**: (a) JSDocで「恣意的初期値」明記、(b) 傾向テスト（validation_plan §3）は係数の**符号と単調性**のみを固定し数値には依存させない、(c) modelVersionで追跡、(d) Phase 3の校正差し替え点として隔離。ただし実装時に**デフォルト係数での退化チェック**（標準プリセット×サンプル台本で expressedLaughRate が0.05〜0.8の常識的範囲に入るか）をS6完了条件へ追加する。

**R10. contagionCeiling=0.35、maxContagionIntensity式**
アンチカスケードの中核だが値は勘。→ **Accepted**: 値ではなく「ceilingが存在すること」を不変条件I5系テストで守る。感度分析（Phase 3 F21）の最優先対象に指定。

**R11. sigmoidのgain=3.0 / bias=1.4**
表出率の全体水準を支配する最敏感パラメータ。→ **Deferred**: S6で標準シナリオの表出率分布を見て手動調整する前提とし、調整履歴をcoefficients.tsのコメントに残す。

## 4. 実装リスクの再点検

**R12. 性能見積りの甘さ**
300人×200イベントで反応評価は6万回だが、社会項のneighbor参照と会場笑い量のtick更新（3600tick）が支配的になりうる。→ **Resolved（設計に反映）**: 会場笑い量は「アクティブな笑いスケジュールのリスト」を差分更新し、全観客走査を毎tick行わない。S6にマイクロベンチを組み込み、D3（Worker前倒し）の判断材料にする。

**R13. React再レンダリング**
tickごとに300席のSVGを更新するとdiffコストが高い。→ **Deferred（S10）**: 表示は4tick（1秒）ごとの間引き更新+強度の量子化（8段階）を既定とし、Step実行時のみ全精度描画。

**R14. zodのバンドル・スキーマ二重管理**
TS型とzodスキーマの乖離リスク。→ **Resolved**: zodスキーマを正としてTS型を `z.infer` で導出する方針をimplementation_plan D1の採用条件に含める。

**R15. GitHub Pages上のmetaタグCSP**
`frame-ancestors` 等が効かない・報告機能なしなど限界が大きい。→ **Accepted**: 外部リソースゼロ + XSS入口（innerHTML）のlint禁止が実質的防御。CSPは補助と位置づけ、PRIVACY/セキュリティ文書に限界を明記。

**R16. UGS調査の深さ**
engine.ts等の実装詳細は未読（README・package.json・構成のみ）。設計思想の抽出には十分だが、RNG実装やSW実装の細部は推定を含む。→ **Accepted**: CASはコードを複製しない方針のため影響は軽微。S1〜S2着手時にUGSの該当2ファイルを実装者が直接参照して確認する、とimplementation_planの前提に追記する。

## 5. 総合判定

設計間の致命的矛盾は検出されず（R1〜R4はいずれも明文化で解消可能）。最大の残存リスクは R5（入力コスト）と R9〜R11（係数の恣意性）であり、いずれも「断定しない表示」「係数の隔離と追跡」「符号のみを守るテスト」という構造的対策で受容可能と判断する。MVP着手を承認できる状態。
