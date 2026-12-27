# 設計書と実装の差異記録（Deviation Log）

設計書（docs/ 一式、Draft v0.1）と実装の間に見つかった矛盾・差異を記録する。
設計書は黙って無視せず、必ずここに「内容 / 判断 / 影響」を残す。

**正文の運用（2026-07-11 オーナー裁定）**: 唯一の正はリポジトリ内 docs/ である
（Downloads の原本は破棄対象）。設計書自体の誤りと裁定されたものは deviations.md への
記録に加えて設計書本体を直接修正し、修正箇所に `fixed: DVn` の印を残す。

記録日はすべて 2026-07-11（S1〜S2 実装時）。

## DV1. リポジトリ名とベースパス

- **設計書**: implementation_plan.md §1〜§2 はリポジトリ名 `CAS`、Vite `base: '/CAS/'` を規定。
- **実装**: プロジェクト指示によりリポジトリ名は `audience_simulator`（当初 `comedy-audience-simulator`、2026-07-19 に改名）、`base: '/audience_simulator/'`。
- **判断**: プロジェクト指示を優先。base は vite.config.ts の `BASE_PATH` 定数 1 か所で変更可能にし、リポジトリ名確定時の変更コストを最小化した。
- **影響**: 軽微。Pages URL が変わるのみ。

## DV2. ディレクトリ構成（src/sim → src/simulation ほか）

- **設計書**: implementation_plan.md §2 は `src/sim/`（純ロジック）+ `src/ui/`（screens/ components/ store/ i18n/）を規定。
- **実装**: プロジェクト指示の構成を採用:
  - `src/sim/` → `src/simulation/`（`engine/` `models/` `rng/` `metrics/` `presets/`）
  - `src/sim/types.ts` `coefficients.ts` → `src/simulation/models/`
  - `src/sim/validate/` → `src/schemas/`（zod スキーマ置き場）
  - `src/ui/screens/` → `src/features/`（画面単位）
  - `src/ui/components/` → `src/components/`
  - `src/App.tsx` → `src/app/App.tsx`
  - `src/sim/generate/` `pipeline/` `monteCarlo.ts` は S4〜S8 で `src/simulation/` 配下に作成予定
- **判断**: 「UI とシミュレーションロジックの分離」「engine は合成のみ・式は段ごとにモジュール分割」という設計意図は完全に維持。ディレクトリ名のみの差異。
- **影響**: 以後のステップ（S3〜）では設計書のパス表記を本表で読み替える。

## DV3. ScriptEvent.performerId の型（設計書内部の不整合）【裁定済み 2026-07-11】

- **設計書**: domain_model.md §1 は型を `performerId: string` としつつ、コメントで「silence は null 許容」と規定しており、型と注記が矛盾。
- **裁定**: 設計書側の誤り。`performerId: string | null` が正。domain_model.md §1 の型を修正し、§7 整合性ルールに「8. null は eventType='silence' の場合のみ許可」を追加した（fixed: DV3）。
- **実装**: types.ts は `string | null`。S3 の zod スキーマで整合性ルール 1 + 8（silence 以外は non-null かつ performers 内に存在、silence のみ null 許容）を強制する。

## DV4. StateCoefficients の EMA 時定数が未規定

- **設計書**: simulation_model.md §9 は `state: { fatiguePerEvent: 0.015, /* 各EMA時定数… */ }` と省略表記。
- **実装**: S2 時点では規定済みの `fatiguePerEvent` のみ定義。mood / expectation / laughterReadiness などの EMA 時定数は S5〜S6（pipeline / engine 実装）で追加し、その際 modelVersion を上げる。
- **影響**: なし（コーディング規約どおり modelVersion で追跡）。

## DV5. TimelinePoint / AudiencePresetParams / SimulationConfigDigest の詳細

- **設計書**: domain_model.md §5〜§6 でフィールド構成が部分的にしか規定されていない（「seed, presetIds, size, scriptId, hash」「各 trait の分布指定」など）。
- **実装**: types.ts に暫定定義を置き、JSDoc に「S4 / S6〜S7 で確定する暫定定義」と明記した。
- **影響**: 該当ステップ着手時に本ログへ確定内容を追記する。
- **追記（S4、2026-07-11）**: AudiencePresetParams のキー構成を S4 で**確定**した（数値 trait は NumericDistribution、ageBand / gender はカテゴリ重み、performerFamiliarity は単一分布 = A19）。直列化形式は src/schemas/presets.ts の audiencePresetSchema / venuePresetSchema が正。TimelinePoint / SimulationConfigDigest は引き続き S6〜S7 で確定。

## DV6. PRIVACY.md は未作成（S13 で作成予定）

- **設計書**: implementation_plan.md §2 はリポジトリ直下に `PRIVACY.md` を置く構成。
- **実装**: S1 時点では未作成。プライバシー説明は S13（About・プライバシー整備）で About 画面と合わせて作成する。
- **影響**: なし（現時点で外部送信・保存機能が存在しないため）。

## DV7. Math.random 禁止の lint ルール

- **設計書**: simulation_model.md §2 は「oxlint の no-restricted-globals 相当ルール + テストで担保」。
- **実装**: oxlint 1.73 の `no-restricted-properties`（`Math` オブジェクトの `random` プロパティ制限、`src/simulation/**` のみ対象）で実現。`no-restricted-globals` で `Math` 全体を禁止すると `Math.min` 等も使えなくなるため、より適合するルールを選択。加えて Vitest（src/test/noMathRandom.test.ts）が simulation 配下全ファイルを走査する。
- **影響**: なし（設計意図どおり機械化を達成）。

## DV8. RNG のシード拡張の実装詳細

- **設計書**: simulation_model.md §2「splitmix64 でシードを拡張した mulberry32 系」「`rng(seed, streamKey)` でサブストリームを作る」。
- **実装**: streamKey を FNV-1a 64bit でハッシュし、seed と XOR した値を splitmix64 で 2 ステップ拡張して mulberry32 の 32bit 初期状態を導出（`createRng(seed, streamKey)`）。BigInt 演算はストリーム生成時のみで、tick ループ内では発生しない。Monte Carlo の run seed は `deriveRunSeed(baseSeed, i)`（splitmix64 混合）で導出（assumptions.md A9 どおり）。
- **影響**: なし（設計の意図＝ストリーム独立性・再現性・非相関を満たすことをテストで担保）。

## DV9. 演者フィードバックの補正対象 pauseBefore / pauseAfter（設計書間の不一致）【裁定済み 2026-07-11】

- **設計書**: domain_model.md §1 Delivery は演者フィードバックの補正対象を「tempo / pauseBefore / confidence / emotionalIntensity」と規定（assumptions.md A8 も同じ）。一方 simulation_model.md §7 は「ウケ時に tempoAdjustment を+側へ微調整、**pauseAfter** をわずかに伸ばす（笑い待ち）」と pauseAfter を挙げており、設計書間で不一致。
- **裁定**: **pauseAfter が正**（表現したい現象は「ウケたときの笑い待ち」＝パンチライン後の間）。domain_model.md の pauseBefore は誤記。補正対象は **tempo / pauseAfter / confidence / emotionalIntensity** の 4 つで確定。
- **実装**: domain_model.md §1 と assumptions.md A8 を修正（fixed: DV9）。simulation_model.md §7 は元から正しく変更なし。types.ts の Delivery JSDoc を確定内容に更新。S6 はこの確定仕様で実装する。

## DV10. 初期 AudienceState / VenueState の値が設計書未規定（S4、2026-07-11）

- **設計書**: domain_model.md §2〜§3 は状態フィールドの定義のみで、開演時の初期値を規定していない。simulation_model.md §5 は初期 performerTrust を「f(basePopularity × performerFamiliarity)」とするが f は未規定。
- **実装**: src/simulation/generate/initialState.ts に**名前付き定数**として暫定初期値を集約（mood 0.5 中立は設計書どおり。他は恣意的な暫定値と JSDoc に明記）。f は恒等（積を clamp(0,1)）を暫定採用。
- **影響**: S5〜S6（pipeline / engine 実装）で挙動を見て確定し、必要なら ModelCoefficients への集約と modelVersion 更新を行う（DV4 と同じ扱い）。確定時に本ログへ追記する。
- **確定（S6、2026-07-12）**: R9 退化チェック（expressedLaughRate 0.232、範囲内）を初期値のまま通過したため、現行値を **MVP の確定値**とする。ModelCoefficients への集約は係数の肥大を避けて見送り（named constants のまま）。演者の初期状態（createInitialPerformerState）も同じ扱い。Phase 3 の校正で再検討。

## DV11. audienceSpec.size と会場 capacity の突き合わせ検証の所在（S4、2026-07-11）

- **設計書**: 整合性ルール 5 は size 0〜300 のみ。size ≤ capacity の検証はどの層にも規定がない。
- **実装**: S3 のスキーマ層は venuePresetId の解決（プリセット実体の参照）を行わないため検証できない。S4 の generateAudience() が size > capacity で例外を投げる（A20 実装 note）。
- **影響**: S9（Setup 画面）でプリセット解決後の検証として UI 層に昇格させるか判断する。エラーメッセージの出所が UI でなく生成層になる点に注意。警告メッセージの形式変更 TODO は GitHub issue #1 に記録。

## DV12. S5 スコープと完了条件の不整合 — expression（Stage 8）の前倒し実装（S5、2026-07-12）

- **設計書**: implementation_plan.md §4 は S5 のスコープを「pipeline Stage1〜6（社会項なしの個人反応）」、完了条件を「単調性テスト（comprehensibility/**inhibition**）green」と規定する。しかし inhibition は Stage 8（表出）でのみ効くため、Stage1〜6 だけでは inhibition の単調性（expressedLaughRate 非増加・suppressed 比率非減少）を検証できない。
- **実装**: expression.ts（Stage 8）を **socialBoost=0・contagionPart=0 の社会項なしの形で S5 に前倒し実装**した。「社会項なしの個人反応」という S5 の意図と完了条件の両方を満たす解釈。Stage 7（social.ts）の出力配線・つられ笑い強度上限・「notAttending でも受動的伝播に進む」（R1）は S6 で実装する。
- **影響**: S6 のスコープから Stage 8 の新規実装が減り、Stage 7 配線と会場更新に集中できる。

## DV13. simulation_model.md §3 の未規定な関数形・定数の暫定確定（S5、2026-07-12）

設計書に形が書かれていない項を以下のとおり暫定確定した。すべて S6 の退化チェック
（design_review.md R9: 標準プリセット×サンプル台本で expressedLaughRate が 0.05〜0.8）で
再調整の対象とし、変更時は modelVersion を上げる。係数は 0.2.0 で追加（恣意的初期値）。

| 項 | 設計書の記述 | 暫定確定（実装） |
| --- | --- | --- |
| seatFactor | 「行番号による減衰（MVPでは線形）」 | 前列 1.0 → 最後列 C.perc.backRowFactor(0.7) の線形減衰 |
| appraisalGate | 「単調増加の飽和関数」 | a / (a + C.amu.gateBias(0.3)) |
| noveltyTerm | noveltyTerm(F.novelty, T.noveltySeeking) | 1 + C.amu.noveltyWeight(0.2) × F.novelty × (T.noveltySeeking − 0.5) × 2 |
| deliveryLift | §5「C.amu.deliveryBoost×(D.emotionalIntensity + D.pauseAfter×timing項)」 | 1 + C.amu.deliveryBoost × ((D.emotionalIntensity−0.5) + (D.pauseAfter−0.5))。timing 項（演者 timingStability）は S6 で配線 |
| laughDuration の base(C) | base(C) | C.expr.durationBase(1.5 秒) |
| jitter(rng) | jitter(rng) | ±C.expr.delayJitter(0.15 秒) の一様乱数。reactionDelay は下限 0.05 秒 |
| callback 複数参照 | 未規定 | understood なトレースの strength の最大値 |
| prefFit の分母 0 | 未規定 | prefFit = 0（8 キーの特徴量がすべて 0 のとき） |
| 'fatigued' の判定 | 「fatigue主因の減衰」 | understood かつ amusement < θ かつ 疲労減衰なしなら θ 以上だった場合 |

## DV14. callbackLift 反実仮想の再評価範囲の確定（S5、2026-07-12）

- **設計書**: simulation_model.md §8 の「同一seed・同一乱数ストリームで該当イベントのみ再評価する決定的計算」（A13 も同旨）は、Stage 1〜8 の全段再評価とも読める。しかし実装のストリーム消費数はイベント結果に依存する（notAttending=1 / notPerceived=2 / 完走=5）ため、イベント時点のストリームオフセットは run 全体の再生なしに再構成できず、全段再評価の解釈は実装不能。
- **確定**: 反実仮想は implementation_plan.md の記述どおり **rng を消費しない Stage 4〜6（expectation / appraisal / amusement）のみの純関数再評価に限定**する（callbackBonus=0 として再計算）。Stage 4〜6 が Rng を受け取らない純関数であることは S5 実装で構造的に保証済み。simulation_model.md §8 に注記を追記した（fixed: DV14）。
- **裁定（2026-07-12）**: これは当初定義からの逸脱ではない。§8 の callbackLift 定義「同一特徴量で callbackBonus=0 とした反実仮想再計算」はまさに Stage 4〜6 の範囲であり、本発見は元定義が Stage 4〜6 限定を意図していたことの**追認**。design_review R7 で懸念していた「単純比較への降格」は不要だった。
- **方式決定（S6）**: 状態スナップショットは保存せず、engine がイベント評価直後（Stage 10 の状態更新前）に **インラインで二重評価**する（pipeline/counterfactual.ts、rng 非消費・決定的）。結果は EngineRunResult.callbackCounterfactuals に記録し S7 の callbackLift 算出に使う。

## DV15. Stage 7〜10・会場更新・演者フィードバックの未規定な関数形の暫定確定（S6、2026-07-12）

DV13 と同じ扱い（すべて恣意的初期値・変更時は modelVersion 更新）。係数は 0.3.0 で追加。

| 項 | 設計書の記述 | 暫定確定（実装） |
| --- | --- | --- |
| sat(x)（会場項の飽和） | 「飽和関数を通す」 | x / (x + C.soc.saturationBias(0.3)) |
| contagionPart | maxContagionIntensity = 0.3 + 0.5×amusement | min(socialBoost, base + scale×amusement)。base/scale は係数化 |
| 笑いの持続 | 「表出が持続・減衰」 | laughDuration にわたり強度が線形減衰（laughSchedule.ts） |
| roomWarmth | 「笑い量のEMAで上昇、無反応区間で低下」 | target = baselineWarmth + (1−baselineWarmth)×sat(笑い量) への EMA（baselineWarmth が床） |
| socialPermissionToLaugh | 「表出者比率のEMA」 | 記述どおり（表出者比率へ EMA、permissionTau） |
| collectiveTension | 「tensionBuildで上昇、笑いで解放」 | +venue.tensionGain×ΣtensionBuild −venue.tensionRelease×笑い量×dt |
| roomFatigue | 「経過時間と累積笑い量で単調増加」 | +(fatigueTimeRate + fatigueLaughRate×笑い量)×dt |
| mood 更新 | 「amusementで上昇、offenseで低下（EMA）」 | target = clamp01(0.5 + amusement − offense) への EMA（moodAlpha） |
| expectation 更新 | 「直近の笑い密度から更新」 | venue.recentLaughterLevel への EMA（expectationAlpha、tick ごと） |
| tension（個人） | 「tensionBuildで加算、reliefで減算」 | +state.tensionGain×tensionBuild −reliefDrop×reliefPotential×laughIntensity |
| laughterReadiness | 「笑った直後に上昇、数秒で減衰」 | +readinessBoost×intensity、半減期 readinessHalfLife の指数減衰 |
| memory 減衰 | 「時間減衰」 | 半減期 memoryHalfLife、memoryMinStrength 未満で破棄 |
| attention 回復/低下 | 「silence/transitionで回復、長いexpositionで低下」 | イベント単位で ±（attentionRecover / attentionDrop）。「長い」の持続時間比例は S7 以降で再検討 |
| 演者の反応スコア | 「直近3イベントの会場反応スコア」 | 直近 feedbackWindow イベントの expressedLaughRate 平均。ウケ ≥ ukeThreshold / スベり ≤ flopThreshold |
| delivery 補正の導出 | 「tempoAdjustment を+側へ、pauseAfter をわずかに伸ばす」等 | tempo += tempoAdjustment + 揺らぎ（(1−timingStability)×instabilityJitter、performer ストリーム）、pauseAfter・emotionalIntensity += (momentum−0.5)×momentumCouple、confidence += (state.confidence−0.5)×confidenceCouple。すべて原値 ±maxDeliveryShift（I8） |
| 演者状態の初期値 | 未規定 | createInitialPerformerState（confidence 0.6 / timingStability 0.7 / stress 0.2 / momentum 0.5。DV10 と同じ扱い） |

## DV17. 三層指標の暫定定義と roomLaughThreshold 較正（S7、2026-07-12）

### roomLaughThreshold の較正（0.15 → 0.02、modelVersion 0.3.2）

S7 で標準シナリオ（一般劇場客×大ホール×サンプル台本、120/300 人ほか）の
timeline.roomLaughterLevel を実測したところ、**ピークが約 0.06** で初期閾値 0.15 を
一度も超えず、room 笑い量ベースの ScriptMetrics（timeToFirstLaugh / laughDensity /
sustainedLaughterDuration / longestDrySpell）が全退化した。currentLaughLevel は
「全観客の平均表出強度（0=無音, 1=全員最大）」というスケールで、0.15 は約 15% が
同時に強く笑う量に相当し過大。ピークの約 1/3・murmur（中央値≈0.008）と強い瞬間
（0.03〜0.06）の間の **0.02** へ較正した（複数プリセットで laughDensity が 0.02〜0.04 の
非退化域に入る）。**メトリクス専用係数でシミュレーション動特性には不使用**（engine の
反応・会場状態は不変。golden も反応側は不変）。恣意的初期値であることは変わらず
Phase 3 感度分析の対象（R10）。R9/R11 の「土台を固めてから積む」原則の踏襲。

### 指標の暫定定義（設計書 §8 が未規定・曖昧な項）

| 指標 | 暫定定義 |
| --- | --- |
| socialContagionShare | 分母は**表出者数**（「表出者のうち contribution>0.5 の比率」の定義どおり。§8 の「分母は観客総数」の一般則の例外。averageLaughIntensity と同扱い） |
| attentionRate | 1 −（noLaughReason='notAttending' または secondaryReasons に 'notAttending' を含む数）/ size。受動的伝播（notAttending だが表出）も「非注意」に数える |
| confusionRate / offenseRate | noLaughReason が 'notUnderstood' / 'offended' の比率（reason 分類に一致）。offended は offense ≥ C.metric.offenseFloor を要する（DV37） |
| setupEfficiency | Σ(joke 系イベントの amusement) / Σ(setup 系イベントの duration)。joke 系 = joke/tsukkomi/callback/reveal/escalation/actOut、setup 系 = setup/premise/exposition。setup 総時間 0 は null |
| escalationStrength | escalation イベント列（時刻順）の平均 laughIntensity の勾配 (last − first)/(n−1)。escalation が 2 件未満なら null |
| pacingVariation | roomLaughterLevel の標準偏差（「laugh カーブの分散指標」）。timeline 空は null |
| endingLift | 終盤 20%（time ≥ durationSeconds×0.8）の平均 roomLaughterLevel ÷ 全体平均。全体平均 0 は null |
| cognitiveLoadCurve / audienceFatigueCurve | engine が tick ごとに算出する平均 comprehensionLoad / fatigue（EngineRunResult.stateCurves。engine に挙動中立な出力追加） |
| segment: comedyExposure / performerFamiliarity 軸 | 母集団の三分位で low/mid/high に分割（3 人未満は 'all' 単一） |
| segment: humorPreference / genrePreference 軸 | 各 agent の支配的（argmax）キー |
| segment: disengagement | 終盤 20% イベントの非注意率 − 序盤 20% イベントの非注意率（A11 の「集中低下」の反応ベース観測プロキシ。engagement は state 更新されないため使用しない）。序盤/終盤に反応がなければ null |

### 未解決（S8 以降で再検討）

- engagement state は S6 engine で更新されていない（初期値固定）。disengagement を
  上記プロキシで代替。engagement を動かすか指標定義を確定するかは Phase 2〜3。
- setupEfficiency / escalationStrength / pacingVariation は「もっともらしい」定義で、
  実測較正の対象（Phase 3）。
- **【S11 で再検討・オーナー指摘 2026-07-12】roomLaughThreshold は「全観客の平均表出
  強度」スケールに対する閾値であり、値の直感的解釈が困難**（0.02 = 平均強度 0.02、
  laughDensity 2.2% 等が日本語で説明しにくい）。これは係数較正ではなく**指標定義**の
  問題。S11（Results 画面）の ⓘ 実装時に、指標定義を「**表出者比率ベース**」
  （例: 閾値 0.2 =「5 人に 1 人以上が笑っている状態」と直接説明できる）へ変更するか
  再検討する。product_spec §3「各スコアに意味・計算方法・仮定を表示」の原則からは
  比率ベースの方が筋が良い。変更する場合は ScriptMetrics（timeToFirstLaugh /
  laughDensity / sustainedLaughterDuration / longestDrySpell / maximumLaughPeak）の
  再較正が必要。ⓘ を書く段で「説明できない」ことが露呈するタイプの問題のため、
  S11 で必ず一度立ち止まる（S8/S9 を止めないよう今はリファクタしない）。

### 【S11 での決定・2026-07-12】表出者比率ベースへ変更（modelVersion 0.4.0）

- **判断: 変更する**。ⓘ の説明可能性が決め手。平均表出強度スケール（0.02）は
  「平均強度が 0.02」としか書けず日本語で意味を成さないが、表出者比率なら
  「観客の 10% 以上が同時に笑っている状態」と一文で説明できる（product_spec §3
  「各スコアに意味・計算方法・仮定を表示」の原則に適合）。
- **実装**: engine が既に持つ `laughersFraction`（= 笑っている観客の割合。従来は
  venueUpdate の socialPermissionToLaugh EMA が使う内部量）を TimelinePoint に追加保存し、
  ScriptMetrics の判定軸を `roomLaughterLevel`（平均表出強度）から `laughersFraction` へ変更。
  対象: timeToFirstLaugh / laughDensity / sustainedLaughterDuration / longestDrySpell /
  maximumLaughPeak / pacingVariation / endingLift。閾値係数を
  `metric.roomLaughThreshold`(0.02) → `metric.laughThresholdFraction`(0.10) に改名・較正。
  callbackLift / setupEfficiency / escalationStrength は反応（amusement / laughIntensity）
  ベースで不変。Simulation / Results の「会場の笑い量」曲線も laughersFraction 表示に統一。
- **シミュレーション動特性は不変**: laughersFraction は従来と同一の計算で、venueUpdate へ
  渡る値も不変。変わったのは「メトリクスがどの量を閾値判定するか」だけ。ただし result の
  scriptMetrics 値が変わるため modelVersion を 0.4.0 へ（golden 指紋テストを更新）。
- **再較正の実測（3 台本 × 観客 3 プリセット × 人数 20/40/100、ven_large_hall）**:
  laughersFraction のピークは 0.20〜0.45、中央値 ≈ 0（笑いは短いバースト）。候補閾値での
  laughDensity は @0.05→0.05〜0.08 / **@0.10→0.02〜0.05** / @0.15→0.01〜0.03 /
  @0.20→0.00〜0.01（一部退化）。**0.10** が全条件で非退化（S7 の目標域 0.02〜0.05）かつ
  ピークを常に下回らず、「10% が笑う」という説明も自然なため採用。
- **golden 更新（標準シナリオ n=60・seed 42）**: timeToFirstLaugh 54.75s→30.75s、
  laughDensity 0.0220→0.0377、maximumLaughPeak 0.0528→0.3167（値は laughersFraction）、
  longestDrySpell 54.75s→30.75s、endingLift 1.262→1.010、pacingVariation 0.0055→0.0352。
  callbackLift / setupEfficiency / escalationStrength は不変（反応ベース）。
  metrics.test.ts の値レベルテストは同一ロジック（閾値判定）を新フィールドへ再ポイントし、
  期待値は不変（synthetic level 値を laughersFraction として解釈）。

## DV16. S6 レビュー確定指摘の修正（S6 レビュー、2026-07-12）

worktree 隔離マルチエージェントレビューの確定指摘（5 件）への対応。

- **【実バグ・修正済み】comprehensionLoad 蓄積の係数誤り**: stateUpdate.ts が
  `comprehensionLoad += cognitiveLoad × 0.5` としていたが、simulation_model.md §3
  Stage 10 は係数なし（`+F.cognitiveLoad`）で、コード自身のコメントとも矛盾していた
  （直上の fatigue 行の `×0.5` の混入と推定）。DV15 表にも該当行はなく、正当な暫定確定
  ではない。`×0.5` を除去して設計どおりに是正。挙動が変わるため modelVersion を
  0.3.1 へ（patch）。
- **【テスト網羅・追加済み】** 残り 4 件はすべて「実装は正しいがテストが式の変更を
  検出できない」穴。以下を追加/修正した:
  - runEngine 出力の golden 指紋テスト（finalVenueState と反応の数値和を固定。Stage
    7〜10 の式・EMA・係数の一括検出）
  - venueUpdate / stateUpdate の方向性ユニットテスト（各式の符号・EMA 向きを固定）
  - I8 delivery 補正テストを原値 0.5（中央）＋両符号に修正（clamp01 の床/天井による
    超過隠蔽を排除）
  - I5 近傍非依存テストを「密な台本＋近傍集合の張り替え」に修正し、soc≠0 での差分
    （局所伝播が実際に発火）を assert する判別力担保テストを追加（従来は平均の順序
    非依存性で空振りしていた）
  - 同時刻イベント（同一 startTime）の I9 テストを追加（両方評価・入力順非依存）
- 棄却 5 件（expectation EMA の大きさ・engine の flop 分岐・counterfactual の
  partialFactor clamp・Stage 7 globalTerm 係数の未固定・callbackLift の within-agent
  検証）はいずれも「恣意的初期値の大きさ」「DV15 裁定済み」「実害ゼロの no-op」等で
  非確定。ただし Stage 7 globalTerm の係数未固定は golden 指紋テストで併せて塞がった。

## DV18. Monte Carlo の状態分離方式（I7、S8、2026-07-12）

- **要件（I7）**: MC 実行の前後で単発シミュレーションの状態オブジェクトが
  **参照・値ともに不変**であること。MC が config を共有して mutate すると、
  UI の単発シミュレーション状態が汚染される。
- **選択（structuredClone による完全分離）**: runSimulation は既に入力純粋だが、
  防御として MC は入力 config を **structuredClone で一度だけ複製**し、全 run を
  クローンに対して実行する。deepFreeze 案（呼び出し側オブジェクトの isFrozen を
  書き換える副作用がある）ではなく、呼び出し側を一切触らない structuredClone を
  選択。複製は MC / 比較の入口で 1 回のみ（run ごとではない）。
- **A/B 比較（paired difference）**: A run i と B run i が同一 seed
  = deriveRunSeed(baseSeed, i) を使う。差分統計（SD / p10-p90）は run 別の
  ペア差分（B_i − A_i）配列から直接算出する（分散減少法）。独立サンプルの差
  （sqrt(sdA^2 + sdB^2)）としては計算しない。
- **検証**: 事前に作った単発 SimulationResult と共有 config が、MC 実行後も
  deep equal かつ同一参照・非凍結であることをテストで確認（monteCarlo.test.ts）。

## DV19. S8 レビュー確定指摘の修正（S8 レビュー、2026-07-12）

worktree 隔離のマルチエージェントレビュー（4 観点）で指摘 7 件、敵対的検証で全 7 件確定
（棄却 0）。paired difference 観点は指摘ゼロ（A/B 比較方式は要件どおり）。実行時バグは無く、
確定はすべてテスト網羅性・型ガード・文書化の改善。

- **型網羅性ガードの穴（major）**: 旧 `ScriptMetricScalarKey`（`extends number | null`）は
  scalar 指標しか拾えず、`maximumLaughPeak: { value } | null` のような **nested-value 指標**は
  網羅性チェックをすり抜けた。将来ネスト値指標を追加して MC 登録を忘れてもビルドが通る欠陥。
  → `ScriptMetricAggregatableKey`（`extends readonly unknown[] ? never : K`＝配列カーブ以外の
  全指標）に置換し `MC_COVERS_ALL_SCRIPT_METRICS` へ改名。scalar・nested-value 双方を対象化。
  ネスト値指標を注入すると `tsc` が本宣言で TS2322 を出すことを実測で確認（負のテスト）。
- **isolateCondition の手動列挙（minor）**: フィールドを手で列挙して clone していたため、
  RunCondition に optional フィールドが追加されると静かに複製漏れ（isolated 側で undefined）。
  → `structuredClone(condition)` をオブジェクト全体に適用する generic 実装へ変更。
- **母分散（÷n）の根拠明記（nit）**: distributionStats の分母選択がテストのコメントにしか
  無かったため、本体に「記述統計用途・検定しない・runs=1 で ÷(n-1) は NaN」の根拠を明記。
- **テスト網羅性（minor×3）**: I7 テストに audiencePreset/venuePreset の不変性検証を追加、
  compareConditions の非整数 runs 例外、distributionStats の n=1/n=2 境界・p25/p75、
  extractRunMetrics の null 分岐（nested 値 null / eventMetrics 全 null）を追加（+6 件、計 238 件）。

## DV20. S9 レビュー確定指摘の修正（S9 レビュー、2026-07-12）

隔離コピー上のマルチエージェントレビュー（6 観点）で指摘 16 件、敵対的検証で確定 14 件・
棄却 2 件。実行時クラッシュは無く、確定は UX トラップ 1 件・アクセシビリティ 4 件・
UX/堅牢性 2 件・テスト品質 6 件・文書 1 件。

- **満尺台本へのイベント追加トラップ（minor→修正）**: 既定 RUSUBAN は末尾イベントが
  durationSeconds を使い切っており、F2 の中核操作「イベント追加」を押すと整合性ルール 3
  違反で即実行不可になった（総尺編集 UI が無く `setDurationSeconds` は未配線のデッドコード）。
  → addEvent / duplicateEvent で末尾イベント終了時刻まで durationSeconds を**自動延長**し、
  さらに RunConditionsPanel に総尺入力欄を追加して `setDurationSeconds` を配線。
- **アクセシビリティ（major×2 + minor×2）**: (a) featureVector/delivery の 25 スライダーと
  観客人数入力が、`<label>` 内の InfoTip `<button>` に暗黙関連付けを奪われ無名だった
  → range/number 入力へ明示 `aria-label` を付与、Slider は `<label>` を `<div>` 化。
  (b) Seed 入力にラベル関連付けが無かった → `aria-label="Seed"`。
  (c) 台本テーブルの行選択が非対話 `<tr>` の onClick のみでキーボード不可だった
  → 各行に選択ボタン（`aria-pressed`）を追加し、onClick を撤去。
- **スロット読込エラーの誤誘導（minor）**: 検証失敗詳細を「JSON インポート」欄の
  ValidationSummary に流用し「下の検証結果参照」と誤った方向を案内していた
  → スロット欄専用の検証表示（slotResult）を新設し文言も修正。
- **ファイル import の reject 未処理（nit）**: `file.text()` に `.catch` が無かった
  → 読み取り失敗を (file) エラーとして UI 表示。
- **About のバージョン履歴（nit）**: ui_design §5 の「モデルバージョン履歴」項目が
  現行 1 行のみだった → 最小の履歴節を追加（詳細は S13）。
- **テスト品質（confirmed×6）**: deep-clone 非汚染テストが恒真だった（clone を外しても pass）
  → 実際に in-place mutation して独立性を検証する形へ。loadScriptPreset の既知プリセット
  差し替え分岐、setTitle/setFormat/setDurationSeconds（負値クランプ）、duplicateEvent の
  ID 一意性・startTime、storage の壊れ JSON 分岐、addEvent 自動延長後の検証 OK を追加
  （計 274 件）。
- **棄却 2 件**: (1) importConfigJson の参照整合性テスト欠落 → 委譲ラッパで整合性は
  schemas 側でテスト済みのため不採用。(2) 台本サンプル 1 本のみ（ui_design §1 は 3 本以上を
  要求）→ コード欠陥でなく**未著作のコンテンツ課題**。オーナー判断待ち（漫才/コント/落語調
  各 1 の完全オリジナル作成。S6 の「デモ向け密テンポ台本」メモとあわせて別タスク候補）。

## DV21. S10 レビュー確定指摘の修正（S10 レビュー、2026-07-12）

隔離コピー上のマルチエージェントレビュー（7 観点）で指摘 21 件、敵対的検証で確定 19 件・
棄却 2 件。重複を除くと固有の確定は約 11 件（TimelinePanel の軸ずれは 4 観点が独立に検出、
つられ笑い閾値は 2 観点）。実行時クラッシュは無く、確定は整合性 3・a11y 4・仕様/データ 1・
テスト品質 6 系統。

- **つられ笑い閾値（minor）**: classifyReaction が `socialContagionContribution >= 0.5` で
  contagionLaugh 判定していたが、simulation_model.md §4 と eventMetrics.socialContagionShare は
  厳密 `> 0.5`。→ `>` に統一（Simulation の分類と Results の割合が境界で食い違わない）。
- **時系列の横軸ずれ（minor・4 観点が検出）**: 笑い折れ線/カーソルは timeline 配列長
  （engine が afterglow 分を含めて生成）で x を割り当てる一方、イベント目盛は durationSeconds
  基準で、afterglow 分だけ食い違い、進捗バー（totalTicks 基準）とも不整合だった。→ TimelinePanel で
  timeline を再生範囲 [0, totalTicks] に切り詰め、折れ線・カーソル・目盛・進捗バーを同一軸へ統一。
- **EventLog の現在行（nit）**: duration 窓内のみ強調で、末尾フレームやイベント間ギャップで
  VenueView/Inspector の currentEventAt（最後に開始したイベント）と食い違った。→ currentEventAt に統一。
- **a11y（minor×3 + nit）**: (a) 座席 SVG が role="img" のまま操作可能な子要素を内包（子孫が
  a11y ツリーから外れる矛盾）→ role="group"。(b) notPerceived を「理解できない（？）」トグルに
  畳み込みつつインスペクタでは ×/「聞き取れなかった」で不整合、かつ notAttending と同じ × マーカー
  → トグルは notUnderstood のみに限定し、notPerceived のマーカーを '◌' へ分離。(c) 強度の非色
  チャネル（半径）が 6→10px と狭く判読困難 → BASE_R を 3 に下げレンジを 3→10px に拡大。
  (d) 座席 aria-label が静的 → フォーカス中の席の笑い強度/反応クラスを反映。
- **インスペクタの state バー（major）**: ui_design §2 必須要素「state 各値のバー」が未実装
  だった（reaction 由来値で代替）。→ runEngine 完了後の agents[].state（**最終状態**）を
  PlaybackAgent.finalState として公開し、インスペクタに 8 状態のバーを追加。engine は per-tick の
  per-agent 状態を保持しないため、再生カーソル追従ではなく**公演終了時点の最終状態**を表示する
  （UI に明記）。per-tick の個人状態追従は engine 出力の拡張が必要で、S10 では最終状態表示に留める。
- **テスト品質（confirmed×6）**: usePlayback（rAF モックで速度換算・4tick 間引き・自動停止・
  fullPrecision 遷移）、display.ts（8 段階量子化・mm:ss・マーカー分離）、EventLog フィルタの実挙動、
  観客 0 人の再生経路、golden ループ境界を totalTicks に、VenueView トグルのマーカー描画を追加（計 307 件）。
- **棄却 2 件**: (1) tickSeconds の二重管理でフレーム標本化がずれる（潜在）→ 実際は config と
  engine が同一 tickSeconds を共有する不変条件で解消済み。(2) 容量超過が未ガード → generateAudience に
  A20 ガードが実在し buildPlaybackModelFromConfig が握って error 表示する（未ガードの主張が誤り）。

## DV22. S11 レビュー確定指摘の修正（S11 レビュー、2026-07-13）

隔離コピー上のマルチエージェントレビュー（7 観点）で指摘 25 件。敵対的検証は途中でセッション
上限に達し、確定 10 件・棄却 1 件・未検証（verify エラー）14 件。未検証分はオーナー方針に従い
本体で自己検証し、実在する軽微指摘を採用した。実行時クラッシュは無し。

- **ⓘ 辞書の 4 項目化（major）**: ui_design §0 は各指標に「意味 / 計算方法 / 前提となる仮定 /
  解釈上の注意」の 4 項目を要求するが、実装は 1 文の平文で S11 完了条件「指標ⓘ辞書完備」に未達
  だった。→ `MetricInfo`（4 項目）+ `MetricInfoTip` を新設し、イベント別 8 指標・台本構成 10 指標・
  観客層別 3 指標に 4 項目 ⓘ を付与。笑わなかった理由 7 分類にも説明 hint を追加。
- **ⓘ の計算方法の不正確（minor）**: pacingVariation を「イベント間隔と笑いカーブの分散」と
  説明していたが実装は laughersFraction の標準偏差のみ（イベント間隔は不使用）。setupEfficiency の
  「後続 joke 群」も実装は全 joke（前後不問）。→ 4 項目化に合わせて計算方法を実装どおりに修正。
- **longestDrySpell / 中だるみ網掛けが公演後の余韻を拾う（correctness）**: computeScriptMetrics に
  渡る timeline は afterglow tick を含むため、中だるみ（= 中盤のダレ）が「公演終了後の自然な無音」を
  選ぶことがあった。→ ScriptMetrics を台本尺 [0, durationSeconds] に限定。ResultsLaughterChart も
  同範囲に切り詰め、曲線・網掛け・イベント目盛を同一時間軸へ統一（TimelinePanel と一致）。golden 更新
  （laughDensity 0.0377→0.0386、endingLift 1.010→1.104、pacingVariation 0.0352→0.0356。RUSUBAN は
  冒頭ギャップが最長のため dry spell 自体は不変）。
- **a11y**: 混乱/不快の高い行のハイライトが色のみ依存 → ⚠ マーカー（非色）を追加。Results の
  選択行に視覚フィードバックが無かった → outline を CSS 追加。観客層別表を table-scroll で包む。
  理解/表出チャートの role="img"（子を a11y ツリーから隠す）→ role="group"（値はイベント別表にもある）。
- **可読ラベル**: 笑わなかった理由の内訳スコープ見出し・理解/表出チャートの tooltip が生 eventId を
  露出していた → eventType+text 抜粋の可読ラベルへ。
- **doc/実装ドリフト（nit）**: simulation_model.md §8/§9 が旧名 roomLaughThreshold(0.15) のまま
  → laughThresholdFraction(0.10)・表出者比率へ更新し `<!-- fixed: DV17 -->` を付与。
- **テスト品質**: metrics.test の timeline フィクスチャが roomLaughterLevel と laughersFraction を
  同値にしていて DV17 の軸切替を単体で検証できなかった → roomLaughterLevel をダミー値 0.999 にして
  比率読取を固定（stale コメントも修正）。CSV null 空欄化を観客 0 人で検証、Results の観客 0 人パス
  と 4 項目 ⓘ の UI テスト、engine の [0,1] 不変条件に laughersFraction を追加（計 326 件）。
- **棄却/繰延**: ResultsLaughterChart の afterglow 軸不一致（棄却されたが上記で併せて是正）。
  未対応として記録: (1) 列ヘッダ ⓘ ポップオーバーが table-scroll の overflow で切れうる（正式には
  portal 化が必要。nit）、(2) Simulation と Results がそれぞれ engine をフル実行し共有キャッシュが
  無い（アクティブ画面のみ実行のため同時実行ではないが、タブ切替で再実行。実行状態の共有ストア化は
  後続の最適化候補。minor/性能）。

## DV23. Monte Carlo 画面（S12）の UI 設計判断（S12、2026-07-13）

product_spec F12/F13・ui_design §4 を UI 層で実装するにあたり、設計書に明記のない実装判断を確定した。

- **進捗・中断のためのインクリメンタル再構成**: ui_design §4 は「進捗バー（run 単位、中断可）」を
  要求するが、S8 の `runMonteCarlo` / `compareConditions` は全 run を**一括同期実行**するため UI を
  ブロックし進捗・中断を出せない。そこで S8 の exported プリミティブ（`deriveRunSeed` /
  `runSimulation` / `extractRunMetrics` / `distributionStats`）を run 単位で駆動し、run ごとに
  `setTimeout(0)` でイベントループへ譲る薄いドライバ `monteCarloRun.ts` を feature 層に置いた。
  統計・ペア差分ロジックは S8 を流用（再実装しない）。**忠実性は等価テストで担保**: 中断せず完走した
  結果は `runMonteCarlo` / `compareConditions` と deepEqual（`monteCarloRun.test.ts`）。
  中断時は完了分だけで集計し「M / N run で停止」と明示する（silent truncation を避ける）。
- **MC 状態の永続化ストア**: App は「アクティブな 1 画面のみ」描画し他画面はアンマウントするため、
  MC 状態をコンポーネント state に置くとタブ切替で失われる。特に A/B 比較は「A を凍結 → Setup で B を
  定義 → 戻って比較」とタブをまたぐ。凍結条件 A・直近結果・入力値（実行回数 / base seed）を App 直下の
  `MonteCarloProvider`（useReducer + Context、configStore と同型）に保持する。この保持がないと
  「条件変更バナー」も別画面で編集して戻った際に機能しない。
- **画面間プログラム遷移**: 「個別 run の seed をクリックして Setup へ転送し単発再現」のため、
  タブ以外の遷移経路が必要。App が `setActiveScreen` を値に持つ軽量 `NavigationProvider` を追加し、
  `useNavigate()` で任意コンポーネントから遷移できるようにした。
- **条件指紋（conditionDigest）は UI 層専用**: 「現在の条件と異なる結果です」判定のため、条件
  （script / 観客プリセット・人数 / 会場 / 係数）を FNV-1a hex で指紋化する。base seed・実行回数は
  「条件」でなく実行パラメータのため指紋に含めない（それらの変更は別途 stale 判定に含める）。この
  指紋はモデル成果物ではなく変更検知専用（result に載る coefficientsHash とは別物）。
- **「成功率」語の不使用**: ui_design §4 に従い「成功率」という語を UI・ドキュメントで使わず、分布
  （平均 / 中央値 / SD / p10-p90 + ヒストグラム）として提示する（テストで語の不在を機械検査）。
- **性能（実測）**: MC の計算コストは S8 の `runSimulation`（S12 で不変）に支配される。ven_large_hall・
  RUSUBAN・200 run で size=60→約 5.6s（27.8ms/run）、size=200→約 18.7s（93.7ms/run）、
  size=300→約 28.6s（142.9ms/run）。大規模×最大回数は数十秒だが、進捗バー＋中断で明示的操作として
  許容範囲（既定の 30〜60 人・30〜60 run なら数秒）。共有結果キャッシュの導入は後続の最適化候補。

## DV24. S12 レビュー確定指摘の修正（S12 レビュー、2026-07-13）

worktree 隔離の 5 観点レビュー → 敵対的検証（27 エージェント・エラー 0）。指摘 21 件、確定 15・棄却 6。
確定分を修正（重複する根本原因を統合）。棄却の主因は誤前提（例: 「条件変更バナーが `live!==null` 必須の
ため config 無効化で発火しない」→ `live` は preset 解決由来で size 等は常に解決するため誤り）。

- **A 再凍結で比較表示が不整合（#1/#6、correctness/state。root 統合）**: 比較表示後に A を現在条件へ
  再凍結すると、A パネル（新 A）と比較表（旧 A の aSummary）が食い違い、stale バナーも出なかった。
  → `freezeA` reducer が `comparison` も同時にクリア（`clearA` と対称）。これで「comparison が存在する
  ⟹ frozenA と必ず一致」の不変条件が成立し、両指摘を根本解決。
- **アンマウント時に実行中ループが止まらない（#5、react-async）**: 実行中にタブ切替で離脱すると 200 run の
  ループが裏で回り続け（中断ボタンも無い）、再マウント時の二重起動ガードとも噛み合わなかった。
  → `useMonteCarloRunner` に unmount で `abortRef=true` にする cleanup を追加。完了分は永続 store に
  確定され、戻ると「中断（M/N run）」表示。
- **率系指標の A/B 差分が整数 % で 0% に潰れる + 符号非対称（#3/#8、spec/a11y。root 統合）**: A/B ペア差分・
  SD・p10-p90 を `pct`（整数 %）で整形していたため、分散減少法で拾いたい小さな差（例 +0.4pt）が『0%』に
  なり、`+0%` と `0%` の非対称も生じた。→ 小数 1 桁 % の `pct1` を追加し、McMetricDef に `formatDiff`
  （率系=pct1、他=既存の 3 桁/0.1s）を新設。A/B 表の全数値列に適用し、符号は「正のみ '+'、負は
  formatDiff の '-' に委譲」で対称化。
- **進捗 live region がスクリーンリーダーを溢れさせる（#9、a11y）**: run ごとに更新する `role="status"`
  テキストが最大 200 回連続アナウンスされた。→ live region を外し、`<progress>`（progressbar ロール、
  aria-label 付き）が値を保持する方式に。
- **個別 run 一覧のキー衝突（#7、nit）**: `key={seed}` は deriveRunSeed の稀な衝突で重複キーになりうる。
  → 行は run 番号そのもの（一覧は結果ごと丸ごと差し替わり並び替え無し）なので `key={i}`（位置キー）に
  justified disable 付きで変更。
- **テスト追加（#2/#10/#11/#12/#13/#14/#15）**: (1) 単発 stale の base seed / run 数トリガ、
  (2) A/B 比較 stale バナー、(3) A≠B での符号付き非 0 差分描画、(4) 実行中の進捗バー + 中断 → 「中断しました
  （M/N run）」、(5) conditionDigest の seed 非依存を実挙動で検証（旧テストは恒真だった）、
  (6) McHistogram の全 null / 一部 null / 単一値分岐。計 +8（334→ではなく全体 352→360）。
- **繰延（#4、nit）**: 実行回数フィールドを毎キーストロークで clamp するため一旦クリアして再入力しづらい。
  上限 200 の強制要件には無関係の入力エルゴノミクスのため繰延（正式には未確定入力の生文字列バッファ化が
  必要で、🎲 による外部設定との同期を要するため別途）。

## DV25. 性能ベンチ実測と規模上限での境界（S13、2026-07-13 → **Phase 2 でクローズ**）

- **設計書**: product_spec.md §6 非機能要件は「300 人 × 200 イベントの 1 run が主スレッドで **1 秒未満**
  （達成できない場合 Phase 2 の Worker 化を前倒し）」と定める。assumptions.md A4 の規模上限
  （観客 ≤ 300・イベント ≤ 200）はこの性能予算から逆算されている。
- **実測（`scripts/bench.mts`、Node 24 / 開発機、warmup 後 median）**:
  - **300 人 × 200 イベント: median 約 1016ms（min 700 / max 1082, n=15）** ← §6 目標「< 1000ms」の境界で、median が僅かに超過
  - 100 人 × 100 イベント: 約 84ms / 300 人 × 20 イベント: 約 37ms / 60 人 × 20 イベント: 約 7ms / 5 人 × 10 イベント: 約 0.5ms
- **判断**: 現実的な利用規模（同梱サンプルは 20〜32 イベント、既定 60 人）では目標を 1〜2 桁下回り、
  実用上の問題はない。**規模上限のコーナーケースのみ**が境界。§6 が明記する対応方針
  （「達成できない場合は Phase 2 の Web Worker 化を前倒し」）に従い、**Worker 化は Phase 2 へ繰延**する。
  なお本件は product_spec §8 の成功条件（再現性 / 4 区別 / 伝播非退化 / A/B 分布差 / 採点機でない）には
  含まれず、MVP のリリース可否には影響しない。
- **影響**: なし（MVP はリリース可）。Phase 2 で Worker 化・共有結果キャッシュ（DV22 (2) / DV23）と
  あわせて再測定する。bench スクリプトはコミットして再現可能にする（CI では実行しない）。

### クローズ（Phase 2、2026-07-27）

Web Worker 化を 4 段階で実施し、**主スレッドの占有をほぼ解消**した。設計・契約・検証方法の
詳細は **docs/worker.md** に分離した（本項は結論と実測のみ記録する）。

**測定環境の注意**: S13 の 1016ms は当時の開発機での値。同じ `scripts/bench.mts` を
2026-07-27 の本機で実行すると **median 約 1757.5ms**（min 1389.1 / max 2515.3, n=15）で、
**約 1.7 倍遅い機械**である。したがって S13 の絶対値とは比較できず、以下は
**同一機での前後比**として読むこと。

| 対象 | 主スレッド占有（前） | 主スレッド占有（後） |
|---|---|---|
| 単発 300 人 × 200 イベント | 1,490 ms | 概ね **190〜360 ms** |
| Monte Carlo 200 run × 300 人 | 16,761 ms | **3 ms** |

- 単発の内訳: Worker 側 `runPlaybackCore` 1,468ms / 境界（structuredClone 往復）342ms /
  主スレッド側 `derivePlaybackModel` 21ms。境界は**受信側だけ**が主スレッドを塞ぐ。
- MC の内訳: Worker 側 14,059ms / 主スレッド側（境界 + 累積 + 集計）3ms。
  run ごとに流す指標は **446 バイト**（200 run で計 87.1 KB）。
  run ごとの `setTimeout(0)` を撤廃したぶん、wall-clock も約 2,702ms 短縮した。
- **計算量そのものは減っていない**。Worker 化は主スレッドを空けるだけで総 CPU 時間は同じ。
  規模上限での待ち時間自体を縮めるには、係数計算の最適化か複数 Worker への分割
  （MC は run 単位で並列化可能）が別途必要。これは本項の範囲外とする。
- 中断（`terminate()`）は run の途中でも効くようになり、完了分は失われない（docs/worker.md §4）。
- 決定性（I2 / I9）は `structuredClone` 境界を通した経路と通さない経路の完全一致で検証済み。
  検出力は `1e-12` の摂動注入で実証した（docs/worker.md §3）。

**クローズ**。product_spec §6 の「達成できない場合は Phase 2 の Web Worker 化を前倒し」に
従った対応が完了したため。残るトレードオフ（バンドル重複約 119 kB）は DV31 と併せて扱う。

### DV22 (2)（Simulation / Results の engine 二重実行）の判断材料（Phase 2、2026-07-27）

Worker 化にあたり「共有結果キャッシュ」を入れるべきか判断するため実測した。
画面は 1 つずつしかマウントされない（`<ActiveScreen />`）ため、Simulation ⇄ Results の
タブ切替のたびに同一 config で engine が再実行される。

| シナリオ | 重複実行のコスト | `PlaybackCore` の直列化サイズ |
|---|---|---|
| 既定（同梱サンプル相当）60 人 × 20 イベント | **17 ms** | 0.73 MB |
| 実用上限寄り 300 人 × 37 イベント | **95 ms** | 5.24 MB |
| 規模上限 300 人 × 200 イベント | **1,722 ms** | 27.25 MB |

- **DV22 (2) を記録した当時の害は「主スレッドが二重に塞がれること」だったが、それは
  Worker 化で解消済み**。現在の重複実行はオフスレッドで走り、UI は固まらない。
- 同梱サンプル台本（20〜37 イベント）の実用域では **17〜95 ms** で、待機表示が出る前に
  終わる水準。キャッシュの利得はほぼ無い。
- 規模上限では 1.7 秒の待ちが残るが、これは A4 の上限に張り付いたコーナーケース。
- キャッシュの費用: 規模上限で **約 27 MB を保持し続ける**ことに加え、
  **無効化を誤ると「別の config の結果を表示する」という不整合**を生む。再現性（I2）が
  中核価値のアプリでは、17〜95 ms の節約と引き換えにするには割に合わないリスクである。
- **提案**: 現時点では**入れない**。将来 300 × 200 級の利用が現実になった場合、
  または DV31 のコード分割と併せて再検討する。最終判断はオーナーに委ねる。

## S13 リリース前 棚卸し（deviations DV1〜DV25 / assumptions A1〜A22、2026-07-13）

リリース前に全 DV・全 A を通読し、S13 時点で矛盾・未確定のまま残る項目がないか点検した。

- **矛盾**: なし。設計書間の不整合（DV3 / DV9）・設計書の誤り（DV16 の ×0.5 混入）はいずれも
  裁定済みかつ設計書本体を `fixed: DVn` で修正済み。
- **S13 でクローズした項目**:
  - **DV6（PRIVACY.md 未作成）** → リポジトリ直下に `PRIVACY.md` を作成（About のプライバシー節と同一内容）。**クローズ**。
  - **DV20 棄却 (2) / ui_design §1「3 本以上」の未著作コンテンツ課題** → 漫才 2 + コント 1 の完全オリジナル 3 本で充足済み（S12 までに達成）。加えて S13 で台本の記録整合性を点検し、帰属先を持つ既成句（「お客様は神様です」）と実在コンビ名の疑義（「ハーフムーン」）を完全オリジナルへ差し替え・統一（§7「同梱サンプルは完全オリジナルのみ」を厳格化）。**クローズ**（落語調 1 本の追加は Phase 2 の任意拡充）。
  - **DV11（size > capacity 検証の UI 昇格判断）** → generateAudience の A20 ガードで検出し
    buildPlaybackModelFromConfig 経由で UI にエラー表示される（DV21/DV20 棄却 (2) で確認済み）。
    生成層での検出＋ UI 表示で MVP 要件を満たすため、UI 層への前置き検証の新設は見送り。**実務上解決**。
- **Phase 2 / 3 へ明示的に繰延（S13 ブロッカーではない）**:
  - engagement state を engine で更新せず disengagement をプロキシ観測（DV17 未解決）— Phase 2〜3。
  - setupEfficiency / escalationStrength / pacingVariation ほか係数・指標定義の実測校正（DV13 / DV15 / DV17）— Phase 3（すべて恣意的初期値と明記済み）。
  - Simulation / Results の engine 二重実行（共有結果キャッシュ無し、DV22 (2)）・列ヘッダ ⓘ の portal 化（DV22 (1)）・MC 実行回数入力のエルゴノミクス（DV24 #4）— いずれも nit / minor で後続最適化。
  - 300 × 200 の Worker 化（DV25）— Phase 2。
- **assumptions A1〜A22**: いずれも現行実装と整合。A4（規模上限）は DV25 の性能境界と対応関係にあることを明記した以外、変更・撤回すべき仮定はなし。

結論: **S13 時点で未確定・矛盾のまま残る設計上の宿題はない**。残余はすべて「恣意的初期値（校正は Phase 3）」
「明示的な Phase 2 繰延」「nit の後続最適化」に分類され、記録済み。

## DV26. i18n の非 React 層における辞書束縛（P2-3、2026-07-26）

- **文脈**: P2-2 で UI 文言を辞書へ集約した際、React コンポーネント外（zod スキーマ・
  `configIo` / `storage` / `engine` / `monteCarloRun` / `features/simulation/display.ts`）は
  `useT()` を使えないため、`ja` 辞書オブジェクトを直接 import する形にしていた。
- **逸脱**: この形は 'ja' 固定の間は正しく動くが、**モジュール読み込み時に言語が焼き込まれる**
  ため、P2-3 の言語切替に追従しない。en UI でも検証エラー・実行時警告・Simulation 画面の
  反応クラスラベルが日本語のまま表示される（型では検出できない）。
- **判断（P2-3 で解消）**: `src/i18n/activeLocale.ts` を新設し、「現在の言語」をモジュール
  スコープの単一変数として保持、`activeDict()` を**メッセージ生成関数の内側で**呼ぶことで
  評価を検証時まで遅延させる。値の更新は `LocaleProvider` が一元管理する
  （クライアント専用 SPA・同時有効言語は常に 1 つ、という前提に依存。SSR では成立しない）。
  併せて `.refine(fn, { message })` は `message` がモジュール読み込み時に評価されるため
  `superRefine` へ変換した（`audiencePresetParamsSchema` の 2 箇所）。
  React 配下のヘルパー（`display.ts`）は `Dictionary` を引数で受ける関数へ変更した。
- **影響**: 表示のみ。ロジック・数値・シリアライズ形式に変更なし。docs/i18n.md §5.1 に規約化。

## DV27. en 既定設定が日本語台本になる（P2-3、2026-07-26 → **P2-4 でクローズ**）

- **事象**: `makeDefaultConfig()` は言語によらず `SCRIPT_PRESET_RUSUBAN`（日本語台本）を
  複製する。ブラウザ言語が日本語以外の初回訪問者は、UI は英語・エディタ内の台本は日本語、
  かつ Data パネルに「English sample scripts are in preparation」という状態を同時に見る。
- **原因**: A23 により台本は翻訳対象外で、英語オリジナル台本はオーナーが別途執筆する前提。
  P2-3 の scope は「出し分けの仕組み」までであり、英語台本そのものは含まない。
- **選択肢**: (a) 英語の最小既定台本を用意する / (b) en 初期状態を空台本にする /
  (c) 現状維持（英語台本の入稿を待つ）。
- **解消（P2-4、2026-07-26）**: オーナーより英語オリジナル台本 2 本が入稿されたため (a) を採用。
  `makeDefaultConfig(locale = getActiveLocale())` が表示言語に対応する台本を既定にする
  （`defaultScriptPresetForLocale()`）。en 初回訪問では `scrp_self_checkout` が既定になり、
  台本セレクタにも英語 2 本のみが出る。「準備中」の案内は該当言語の台本が 0 件のときだけ
  出る条件分岐だったため、そのまま到達不能になった（文言は特定言語名を含まない汎用表現へ
  修正済み）。**クローズ**。
- **残る仕様（意図的）**: 言語トグルを切り替えても編集中の台本は作り直さない。編集内容を
  失わせないためで、ja で編集後 en に切り替えると台本は日本語のまま残る（既定台本の選択は
  初回マウント時のみ）。台本セレクタは切替後ただちに当該言語の一覧へ入れ替わる。

## DV28. 入稿台本の durationSeconds が実コンテンツ長より長い（P2-4、2026-07-26 → **同日クローズ**）

- **事象**: P2-4 で取り込んだ 3 本は、宣言された `durationSeconds` が最終イベントの終了時刻を
  大きく上回る。既存 3 本は両者が完全に一致していた（155/155・178/178・168/168）。

  | 台本 | durationSeconds | 最終イベント終了 | 空白の末尾 |
  |---|---|---|---|
  | `scrp_self_checkout` | 130 | 85.5 | 44.5 秒 |
  | `scrp_helpful_waiter` | 130 | 82.0 | 48.0 秒 |
  | `scrp_kinniku_tsu` | 120 | 104.2 | 15.8 秒 |

- **影響**: スキーマ検証は通る（イベントが duration を超える方向のみ整合性違反）。ただし
  指標の分母・区間が実コンテンツより広くなるため、以下が実質的に測定アーティファクトになる。
  - `endingLift`（末尾 20% = `0.8 × durationSeconds` 以降の平均 ÷ 全体平均）: 英語 2 本は
    末尾 20%（104〜130 秒）にイベントが 1 件も無いため **0** になる。既存 ja 台本は 1.33〜1.37。
  - `longestDrySpell`: `scrp_helpful_waiter` の最長中だるみは 51.25 秒 @79〜130.25 秒 ——
    これは「空白の末尾そのもの」であり、構成上の中だるみではない。
  - `laughDensity`: 全 tick を分母に取るため、英語 2 本は 3 割超が空白区間で希釈される。
- **判断**: 台本の内容（セリフ・featureVector）は改変しない方針のため**未修正**。
  各 JSON の `durationSeconds` を 1 箇所（86 / 82 / 105 程度）直せば、この項目に挙げた
  歪みは解消する。内容の意図（拍手・暗転を含む枠尺として長めに宣言している）か
  オーバーサイトかはオーナーにしか判断できないため保留する。
- **影響範囲**: 表示される指標値のみ。クラッシュ・検証エラー・他台本への影響はない。
- **重要な限定（P2-4 レビュー M1）**: この項目で説明できるのは上記 3 点だけである。
  `scrp_self_checkout` と `scrp_kinniku_tsu` の「初笑いが遅い・笑い密度が低い」は
  `durationSeconds` を直しても解消しない別問題であり、**DV29** に分けて記録する。
- **解消（2026-07-26）**: オーナーが `durationSeconds` のみを修正した差し替え版を提供。
  取り込み前に旧版との意味的差分を検査し、キーの増減 0・変更値は各ファイル 1 個
  （`durationSeconds` のみ）であることを確認した（整形は変わっているがデータは同一）。

  | 台本 | durationSeconds | 最終イベント終了 | 余白 | endingLift（前 → 後） |
  |---|---|---|---|---|
  | `scrp_self_checkout` | 130 → **90.5** | 85.5 | 5.0 秒 (5.5%) | 0 → **0.880** |
  | `scrp_helpful_waiter` | 130 → **87.0** | 82.0 | 5.0 秒 (5.7%) | 0 → **1.388** |
  | `scrp_kinniku_tsu` | 120 → **109.2** | 104.2 | 5.0 秒 (4.6%) | 0.337 → **1.122** |

  副次的に測定アーティファクトも消えた: `scrp_helpful_waiter` の最長中だるみは
  「空白の末尾」51.25 秒 @79〜130.25 → **実在の中盤の中だるみ 33.75 秒 @13〜46.75** になり、
  笑い密度は 0.025 → 0.037（ja 既存 3 本の 0.027〜0.040 の範囲内）に戻った。
  **クローズ**。回帰防止として `src/test/scriptAssets.test.ts` が全プリセットについて
  「末尾 20% の窓にイベントが入る」「宣言尺の余白が 10% 以内」を強制する。
- **来歴検証の仕組みを追加**: 同梱 JSON が入稿時点からバイト単位で変わっていないことを
  CI で強制する（`SCRIPT_ASSET_SHA256` + `scriptAssets.test.ts`）。P2-4 の初回入稿時点では
  手作業の照合しか無く、整形ツール等による意図しない書き換えを検出できなかった。
- **参考**: 検証は「イベントが尺を超える」方向しか見ておらず（整合性ルール 3）、
  逆方向（尺に対して 3 割超の空白）には警告が無い。import 時にオーナーへ気づかせる
  警告（`collectOverlapWarnings` と同じ非致命の枠組み）の追加は今後の検討事項
  （P2-4 レビュー N2。今回は既存の入稿台本に新たな警告を出すことになるため見送り）。

## DV29. 表出係数の校正（P2-4 で記録 → 2026-08 に実施、modelVersion 0.7.0）

- **事象**: 観客 40 人・seed 12345・既定プリセットでの実測（DV28 の尺修正後の値）。

  | 台本 | 初笑い | 笑い密度 | 最長中だるみ | endingLift |
  |---|---|---|---|---|
  | ja 既存 3 本 | 8.5〜27.5 秒 | 0.027〜0.040 | 17.5〜33.5 秒（中盤） | 1.33〜1.37 |
  | `scrp_helpful_waiter` | 5.0 秒 | 0.037 | 33.75 秒（中盤） | 1.388 |
  | **`scrp_self_checkout`** | **53.0 秒** | **0.019** | **53.0 秒（0〜53 秒＝冒頭）** | 0.880 |
  | **`scrp_kinniku_tsu`** | **62.5 秒** | **0.011** | **62.5 秒（0〜62.5 秒＝冒頭）** | 1.122 |

  DV28 の尺修正で `scrp_helpful_waiter` は全項目が ja 既存の範囲に入り、この項目の対象から
  外れた。残る 2 本は**尺修正後も初笑い・冒頭の中だるみ・密度が変わらない**（予測どおり）。

- **DV28 とは別問題**: 上の 2 本の最長中だるみは **t=0 から始まる冒頭**であり、末尾の空白
  ではない。イベントの最大間隔は 1.0 秒 / 0.6 秒で、t=53 秒までに 14 件 / 21 件のイベントが
  連続して配置されている —— つまり「間が空いている」のではなく、**係数 `laughThresholdFraction`
  = 0.1（観客の 10% 同時笑い）に 1 分近く到達しない**。`durationSeconds` を直しても
  初笑い・冒頭の中だるみは変わらないことを、修正後の実測で確認済み（上表）。
- **考えられる原因**: (a) 入稿台本の featureVector / delivery が現行係数の想定より控えめ
  （`scrp_kinniku_tsu` の冒頭 6 イベントは `incongruity` 0.05〜0.1 で、ふりの積み上げが長い）、
  (b) 係数側の較正不足（係数は恣意的初期値で、較正は Phase 3。A17 / DV1）。
  どちらであるかは本タスクでは判定できない。
- **裁定（オーナー、2026-07-26）**: **Phase 3 の係数較正の入力データとして記録のまま**とし、
  台本の featureVector は変更しない —— **モデルに合わせて台本を歪めない**（較正すべきは
  係数側であり、台本を係数に合わせて書き換えると較正の入力そのものが失われる）。
  「同じモデルで台本ごとに反応プロファイルが大きく違う」ことは、モデルの性質を観察する
  という本アプリの目的からすれば異常ではない。クラッシュ・検証エラーはない。

---

### 校正の実施（2026-08、modelVersion 0.6.0 → 0.7.0）

上の裁定どおり「較正すべきは係数側」として、S7 調査で定量化された問題を校正した。

#### 何が問題だったか

`laughProbability` は閾値ではなく sigmoid であり、amusement を通さない加算項を持つ。
そのため **amusement = 0 でも表出確率が 0.144〜0.259 残る「床」**があった
（最も笑わない層でも 14.4%。「絶対に笑わない客」がモデル上存在しなかった）。

- `silence` イベント（「（間）」＝構造上おかしみを生まない場面）の表出率が **15.0%**
- その run で最もウケた場面の表出率が 25.6% なので、**比が 59%** ——
  何も起きていない「間」で、一番ウケた場面の 6 割の人が笑っていた
- 反実仮想（全員の自前 amusement を 0 に置換）で、**表出の 64% が台本の内容と無関係**
  （帰属率 35.9%）

加えて `amusedThreshold` = 0.35 が amusement 分布の p96 相当に位置しており、
「留守番のプロ」20 イベント中 14 件で `amusementRate` が 0% になっていた。

#### 校正の判定基準を先に固定した（段階 0）

係数を動かす前に合否判定を `src/test/expressionCalibration.test.ts` に固定した。
**床を任意の百分率で決め打ちせず、コーパスに実在する `silence` イベントを
アンカーにする**のが要点（観察可能な量に落として恣意性を下げる）。

| 基準 | 目標 |
| --- | --- |
| `silence` イベントの表出率 | ≤ 6% |
| 最ウケ場面の表出率 | ≥ 22% |
| 自前 amusement への帰属率 | ≥ 75% |
| `laughDensity` | 0.02〜0.06（DV17 の非退化域） |
| `timeToFirstLaugh` が null の run | 0 件 |

基準が恒真でないことを示すため、**校正前の係数を固定値として持つ負のコントロール**を
同居させ、それが基準違反を列挙することを表明している（校正後も green のまま残り、
「before」の永続記録も兼ねる）。

#### 動かした係数（段階 1・2）

| 係数 | 旧 | 新 |
| --- | --- | --- |
| `expr.gain` | 3.0 | **10.0** |
| `expr.bias` | 1.4 | **3.0** |
| `expr.wReadiness` | 0.3 | **1.0** |
| `expr.wExpress` | 0.4 | **1.33** |
| `expr.wInhib` | 0.8 | **2.67** |
| `soc.contagionCeiling` | 0.35 | **0.105** |
| `metric.amusedThreshold` | 0.35 | **0.25** |
| `metric.laughThresholdFraction` | 0.10 | **0.06** |

**8 係数の同時決定**であり、どれか 1 つだけ戻すことはできない。理由:

1. **床だけ下げると天井も落ちる。** amusement の分布が狭い（理解した観客でも
   中央値 0.168 / p90 0.337 / max 0.62）ため、`bias` だけ上げると最ウケ場面が
   25.6% → 14.1% になり「死んだ客席」になる。`gain` で傾きを上げて床と天井を分離した。
2. **`gain` は amusement と socialBoost の両方に掛かるが素質項には掛からない。**
   sigmoid の引数は
   `gain × (amusement + socialBoost) + wReadiness×readiness + wExpress×expressiveness
   − wInhib×inhibitionEff − bias`
   なので、`gain` だけを 3.33 倍すると **socialBoost の影響が 3.33 倍**（アンチカスケード
   設計が同じだけ弱体化。ceiling がある状態でも表出率 82.5% まで崩壊した）、
   **素質項の相対的な効きが 1/3.33**（inhibition 単調性テストが落ち、DV35 の国別表出順序も
   崩れた）という副作用が出る。
   素質項 ×3.33 / `contagionCeiling` ×(3/10) はいずれも
   **「`gain × その項` の値を校正前と同じに保つ」**という一貫した規則から出る値で、
   恣意的な微調整ではない。
3. `laughThresholdFraction` は DV17 が**当時の表出水準に合わせて**校正した値なので、
   表出が下がると連動して壊れる（0.10 のままだと `timeToFirstLaugh` が null になる run が
   7 台本 × 3 seed 中 4 件出た）。

候補比較（実測、golden 除く）:

| 案 | 内容 | 結果 |
| --- | --- | --- |
| A | `gain`/`bias`/`laughThresholdFraction` のみ | inhibition 単調性 / contagionCeiling / 国別順序 が落ちる |
| B | A + `contagionCeiling` 0.105 | inhibition 単調性 / 国別順序 が落ちる |
| **C** | B + 素質項 ×3.33 | **すべて green（採用）** |
| D | B + 素質項 ×2 | すべて green（規則性で C を採った） |

#### 実測（全 7 台本 × seed 1-3 × 60 人 / `ven_large_hall`）

| 指標 | 校正前 | 校正後 |
| --- | --- | --- |
| `silence` の表出率（床） | 15.0% | **3.1%** |
| 最ウケ場面の表出率 | 25.6% | 25.1% |
| 自前 amusement 帰属率 | 35.9% | **83.1%** |
| `laughDensity` | 0.0247 | 0.0401 |
| `timeToFirstLaugh` が null | 0 件 | 0 件 |
| 全体表出率 | 19.2% | 10.6% |
| silence ÷ 最ウケ | 59% | **12.6%** |

`amusedThreshold` = 0.25 の意味は **「理解できた観客のうち 27.5% が『面白いと感じた』」**
（0.35 では 7.6%、0.20 では 41.2% で `suppressed` が倍増する）。
「留守番のプロ」20 イベント中の `amusementRate` = 0% は 14 件 → 8 件、
イベント別 rate の中央値は 0.0% → 25.0% になった。

#### 国別傾向（DV35 / DV38 / DV39）は保たれる

校正後も順序はすべて成立し、**床が消えた分だけ国差はむしろ鮮明になった**
（留守番の表出率で英↔印は 6.5pt 差 → 15.0pt 差）。詳細は DV35 / DV39 の追記を参照。

---

### 申し送り（オーナー判断事項）: `scrp_kinniku_tsu` は θ では救えない

**`scrp_kinniku_tsu`（筋肉痛）は amusement の最大値が 0.187 しかなく、
`amusedThreshold` をどこに置いても（0.19 以上なら）全 37 イベントで
`amusementRate` = 0% になる。**

これは係数ではなく**台本データ側の問題**である。

| 台本 | イベント数 | `incongruity` 平均 | `surprise` 平均 | amusement max |
| --- | --- | --- | --- | --- |
| `scrp_kinniku_tsu` | 37 | **0.228** | **0.207** | **0.187** |
| `scrp_rusuban_no_pro` | 20 | 0.547 | 0.432 | 0.581 |

- **校正前後で amusement max は 0.187 で完全に同一**。DV29 の校正が原因ではなく、
  入稿時点からこの水準である（上の「考えられる原因 (a)」がまさにこれに当たる）。
- `amusementRate` を非退化にするには θ ≤ 0.14 程度が必要だが、そうすると他の台本で
  「理解者の 55% が面白いと感じた」となり過大になる。**θ では両立できない。**
- 表出率・`laughDensity`（0.0046）・`timeToFirstLaugh`（67.4 秒）も全台本中で最低。

**判断が要る点**: 上の 2026-07-26 の裁定は「モデルに合わせて台本を歪めない」だった。
その方針を維持するなら現状のままで、`scrp_kinniku_tsu` は
**「同梱台本の中で最も反応が薄い台本」として残り、`amusementRate` は常に 0% を示す**。

一方で、この台本だけ `incongruity` / `surprise` が他の半分以下という状態は、
入稿時の featureVector 付与の粒度の問題である可能性もある
（DV35 で `culturalDependency` を見直した前例がある）。

### ステータス: **台本作成者側の見直し待ち / モデル側の対応は完了**

- **モデル側の対応は完了している。** 表出係数の校正（8 係数）は実施済みで、
  `scrp_kinniku_tsu` の amusement が低いのは係数ではなく台本データに起因することを
  実測で確認した（校正前後で amusement max は 0.187 で完全に同一）。
  **係数側でこれ以上できることはない。**
- **`incongruity` / `surprise` の見直しは DV29 のスコープ外**とし、
  DV29 完了後にオーナーが別タスクとして対応する（2026-08 のオーナー裁定）。
- したがって本項目は DV29 のクローズを妨げない。台本側の見直しが行われた時点で
  `amusementRate` が非退化になるかを再測定すればよい
  （判定は `src/test/expressionCalibration.test.ts` の枠組みがそのまま使える）。

## DV30. 台本の本数・ID 規約が言語追加で崩れている（P2-4、2026-07-26）

- **(1) 「3 本以上」の言語別評価で en が 2 本**: ui_design.md §1 は「完全オリジナルの
  サンプル 3 本以上（漫才 / コント / 落語調 各 1）」と定めていた。P2-3 で台本を言語別に
  出し分けるようにしたため、この要件は**言語ごとに**評価するのが正となる。P2-4 時点で
  ja は 4 本で充足するが、**en は 2 本（スタンダップ 1 / コント 1）で 1 本不足**。
  形式が複数あることは満たしている。3 本目の英語台本はオーナー入稿待ち。
  テスト（`scriptPresets.test.ts`）は ja≥3 / en≥2 を現状の事実として固定し、
  テスト名にも閾値を明記した（レビュー M2: 名前が「3 本以上」なのに 2 を assert していて
  不足が見えなくなっていた）。
- **(2) script id のプレフィックス規約**: 既存 3 本は preset id `scrp_X` / script id `scr_X`
  という対応だった。入稿された英語 2 本は script id も `scrp_self_checkout` /
  `scrp_helpful_waiter`（preset id と同一）で、この規約から外れる。`scr_kinniku_tsu` は
  規約どおり。**改変せず受け入れた**（内容無改変の方針を id にも適用したため）。
  プレフィックスで分岐するコードは存在せず、影響は `exportFileName` の見た目のみ。
  テストは preset id 側（`scrp_` 必須）だけを検証する形に改めた（レビュー M5)。
- **裁定（オーナー、2026-07-26）**: **en は 2 本で確定**とする。3 本目の英語台本は
  **Phase 2 後半〜Phase 3 で追加**する。ui_design.md §1 の「3 本以上」は ja で充足しており、
  新規ロケールの立ち上げ時点で 2 本（形式 2 種）を下限とみなす。script id のプレフィックス
  不一致も**改変せず確定**（内容無改変の方針を id にも適用。実害なし）。

## DV31. 台本 JSON の同梱でバンドルが 500 kB 警告を超えた（P2-4、2026-07-26 → **2026-07-31 クローズ**）

- **事象**: 台本 3 本（生 JSON 約 52 kB）の追加でエントリチャンクが
  **483.69 kB → 535.38 kB**（gzip 146.19 → 154.61 kB）になり、Vite の
  `chunkSizeWarningLimit`（500 kB）の警告が新たに出るようになった。ビルドは成功する。
- **原因**: 全 6 本が言語に関係なくエントリチャンクへ静的に取り込まれる。実際に到達可能な
  のは表示言語の 2〜4 本だけ。
- **裁定（オーナー、2026-07-26）**: 警告閾値を上げて隠すことはしない（次の本当の警告が
  見えなくなる）。**Phase 2 のコード分割タスクで対応**し、それまでは記録のまま。
  台本の `import()` による言語別コード分割を DV25 の Worker 化と合わせて扱う。
  言語を増やすほど線形に悪化するため、放置はしない。

### 現状分析（2026-07-31）

ソースマップによる帰属を試したが、**台本 JSON のマッピングが疎で `schemas/script.ts` に
吸われ**、実ソース 7 kB のファイルに 50 kB が帰属する明らかな過大計上になった。そのため
**除去実測**（候補を stub してビルドし差分を取る）でグラウンドトゥルースを取り直した。

| 候補 | main raw 減 | main gzip 減 |
|---|---|---|
| 台本 JSON 3 本 | 49.8 KiB | 8.0 KiB |
| en 辞書 | 41.0 KiB | **13.5 KiB** |
| MonteCarlo 画面 | 19.2 KiB | 4.5 KiB |
| Simulation 画面 | 16.7 KiB | 4.4 KiB |
| Results 画面 | 13.6 KiB | 2.8 KiB |
| About 画面 | 2.2 KiB | 0.4 KiB |

ライブラリは react-dom 174.2 kB（34.0%）+ zod 70.8 kB（13.8%）で**合計の 50%**。
**台本 JSON は raw 最大だが gzip では 8 KiB しか効かない**（反復の多い JSON はよく圧縮される）
一方、**en 辞書は gzip 最大**。Vite の警告は raw 判定、ユーザーの体感は gzip なので、
どちらを見るかで優先度が変わる。

分析で判明した想定外の点として、**Worker チャンクの 66% が i18n 辞書**だった
（辞書を極小化すると 125,215 B → 40,866 B）。Worker は `engine.ts` の「観客 0 人」警告
1 行のために辞書ツリー全体を引き込んでいた。

### 対応（2026-07-31、クローズ）

**(1) Worker から i18n 辞書を外した。** `engine.ts` が**文言ではなく警告コード**を積む形に変更
（`RunWarningCode = 'emptyAudience'`）。表示は `RunHeader.tsx` が `t.results.runWarnings[code]`
で和訳する。これにより `src/simulation/**` から i18n 依存が完全に消えた
（P2-3 レビューで engine に `activeDict()` を持たせたのが、層としては行き過ぎだった）。
副次的な利点として、**export される result JSON が UI 言語に依存しなくなった** ——
従来は同じ実行でも ja と en で `warnings` の中身が変わっており、再現性を売りにする
アプリとしては不整合だった。result は export 専用（import 経路なし）のため互換性負債はない。

**(2) Setup 以外の 4 画面を `React.lazy` 化した。** 画面は常に 1 つしかマウントされないため
（`App.tsx` の `<ActiveScreen />`）、初回に 5 画面ぶんを読む必要がない。Suspense の fallback は
既存の待機表示と同じ体裁（`<p className="field-hint">`）にし、文言は
`common.screenLoading` を新設した（チャンク読込は計算とは別フェーズなので、
`rs.computing`「結果を計算しています」を流用すると不正確になるため）。

**実測（前 → 後）**

| | raw | gzip |
|---|---|---|
| main チャンク | 552,460 → **469,293 B**（−83.2 KiB） | 158,941 → **137,319 B**（−21.1 KiB） |
| Worker チャンク | 125,215 → **40,140 B**（−82.9 KiB） | 42,839 → **13,332 B**（−28.8 KiB） |
| 初期ロード（index js + css） | — | **142,166 B** |

**Vite の 500 kB 警告は消えた**（469.29 kB < 500 kB）。lazy 化の削減が見込み 52 KiB を
上回って 83 KiB になったのは、Worker クライアント経由でシミュレーションエンジン一式
（`client` チャンク 32.5 KiB）も main から外れたため。分割後のチャンクは
MonteCarlo 18.9 / Simulation 16.2 / Results 13.9 / About 2.4 KiB。

**テスト影響**: タブを切り替える 4 テスト（`app.smoke` / `i18n` ×2 / `setup`）を `findBy` 化した。
あわせて `src/test/setup.ts` で `asyncUtilTimeout` を 5000ms へ引き上げている。vitest は
lazy チャンクを**初回だけトランスフォーム**するため実測で Monte Carlo 画面が約 1,880ms
（About 487ms / Results 868ms）かかり、既定 1000ms では落ちるため。これはテスト環境固有の
コストで、本番はビルド済みチャンクを取得するだけ。上限を上げても成功するテストは遅くならない
（`waitFor` は条件成立時点で返る）。フルスイート 3 回連続で flake が無いことを確認した。

### 見送った対策（記録）

- **台本プリセットの遅延読み込み**: raw 最大（−49.8 KiB）だが **gzip では −8.0 KiB** と実利が小さい。
  加えて `makeDefaultConfig()` が `ConfigProvider` 初期化時に**同期で台本を要求**し、
  `scriptPresetsForLocale` / `findScriptPreset` も同期参照のため、
  「メタデータだけ eager・本体は遅延」への作り替えが要る（コスト中〜高）。
  警告が消えた以上、この費用対効果では今回は見送る。
- **i18n 辞書の言語別分割**: gzip 最大（−13.5 KiB）だが、`activeDict()` が
  **zod の `superRefine` という同期関数から呼ばれている**ため非同期化できない。
  `Dictionary = typeof ja` という型設計も両辞書のビルド時存在を前提にしており、
  言語切替の「即時反映」（P2-3）も崩れる。DV31 の動機（ビルド警告）に対して
  i18n 中核の作り直しは割に合わない。**非推奨のまま見送る**。

**クローズ**。警告は解消し、初期ロードと初回シミュレーションの双方が軽くなった。
将来さらに削るなら、残る最大項目は react-dom（174 kB）と zod（70 kB）で、
これらはアプリ側のコード分割では動かせない。

## DV32. 改行コードが CRLF に混入し差分が膨張していた（P2-4、2026-07-26、解消）

- **事象**: P2-3 レビュー修正（`46acba4`）と P2-4 の作業で、編集に使ったツールが
  Windows 既定で LF→CRLF 変換を行い、リポジトリの blob に CRLF が入った。
  `core.autocrlf=false` かつ `.gitattributes` 無しのため、これは**コミットされた内容**
  であって checkout の副作用ではない。実質 38 行の変更が `docs/deviations.md` で
  1064 行の差分として記録され、`git blame` も追えなくなっていた（レビュー N8）。
- **解消**: `.gitattributes` に `* text=auto eol=lf` を追加し、追跡ファイル全体を LF へ
  正規化した。P2-4 のコミットは push 前だったため、CRLF を含まない形に作り直した
  （差分は `docs/deviations.md` 38 行・`scriptPresets.ts` 22 行と実態どおりになった）。
  `46acba4`（既に push 済み）で CRLF になった 10 ファイルは、履歴を書き換えず前進修正で
  正規化した。
- **例外**: `src/simulation/presets/scripts/*.json` は `-text` を指定し、git に一切変換
  させない。**入稿ファイルとバイト単位で同一であること**が内容無改変の保証そのものだから
  （A23 / DV28）。sha256 の一致で検証している。

## DV33. A23 の適用範囲の訂正: 観客・会場プリセットの name/description を翻訳対象に（P2-5、2026-07-27）

- **事象**: オーナーが en 画面で確認したところ、Audience preset「一般劇場客」とその説明文、
  Venue preset「大ホール」とその説明文が日本語のまま表示されていた。
- **原因**: P2-2/P2-3 で A23（台本は言語ごとに別コンテンツであり翻訳しない）を定義した際、
  「`src/simulation/presets/` 配下は対象外」と**台本以外の観客・会場プリセットまで一括で
  適用範囲に含めてしまっていた**。台本の台詞と違い、観客・会場プリセットの name/description
  は「同じ設定の翻訳」であって別言語コンテンツではなく、翻訳して意味が変わらない。
  docs/i18n.md §4・§7 にも「en UI に観客・会場プリセットの日本語名が出るのは既知」と
  明記してしまっており、既知の制約として見過ごしていた。
- **解消**: A23 を訂正（docs/assumptions.md）。台本（scriptPresets.ts）のみ翻訳対象外のまま
  残し、観客プリセット（audiencePresets.ts、8件）・会場プリセット（venuePresets.ts、6件）の
  name/description を通常の UI 文言と同じ辞書方式で翻訳した。
  - `src/i18n/dictionaries/{ja,en}/presets.ts` を新設し `Dictionary` の 8 番目のドメインに
    追加（`audience`/`venue` を id キーで持つ）。ja 側の値は既存モデルの name/description と
    バイト単位で一致することをスクリプトで検証済み（transcription error なし）。
  - `src/features/setup/presetDisplay.ts` を新設し、`AudiencePreset`/`VenuePreset.id`
    （モデル上ただの `string`。テストが独自 id で仮プリセットを作るため型を変更していない）
    と辞書側の厳密なキー型を橋渡しする。辞書に無い id は id そのものを表示するフォールバックを
    持つ（型のズレが将来起きてもクラッシュしない）。
  - モデル側の `name`/`description` フィールドは互換性のため削除せず残す（テストフィクスチャが
    参照しているため）。ドキュメントコメントで「表示には使わない」旨を明記。
  - `src/test/i18n.test.tsx` に完全性テスト（実プリセット数と辞書エントリ数の一致）・
    翻訳漏れ検出（14件個別）・レンダーテスト（ja 退行なし・en で日本語混入なし）を追加。
    翻訳漏れ検出は既存の汎用リーク検出（`leafStrings(dictionaries.en)` の全木走査）にも
    自動的に含まれることを確認済み（`presets` を `Dictionary` に足すだけで対象になる）。
- **影響範囲**: `src/simulation/presets/audiencePresets.ts`/`venuePresets.ts` の
  `traits`/`paramDistributions` 等のモデルパラメータは非対象のまま変更なし。
- **worktree 隔離レビューで発覚した見落とし（同一コミット内で追加修正）**: 当初の修正は
  `RunConditionsPanel.tsx`（Setup 画面）のみで、`RunHeader.tsx`（Results 画面、
  product_spec.md F11）と `monteCarloRun.ts` の `summarizeCondition()`（Monte Carlo 画面の
  条件サマリ・A/B 比較、product_spec.md F13）が `condition.audiencePreset.name` 等モデルの
  値を直接参照したままで、en 画面で日本語のプリセット名が残っていた。レビュー指摘で発覚し、
  両箇所を `presetDisplay.ts` 経由に修正（`RunHeader.tsx` は `useT()` 経由、
  `monteCarloRun.ts` は非 React モジュールのため既存の `activeDict()` パターンを踏襲）。
  `i18n.test.tsx` に Results / Monte Carlo それぞれのレンダーテストを追加して回帰を防止する。
  ja のみで確認して終わりにせず、同じ表示ロジックが複数画面に重複していないか（このアプリでは
  Setup / Results / Monte Carlo の 3 箇所が同じプリセット名を表示する）を横断的に確認する
  必要があった、という教訓として記録する。

## DV34. 国別観客プリセットの試作と「文化差が表現しきれない」判定（国別対応タスク5、2026-07-28）

- **やったこと**:
  - `ModelCoefficients` を `Record<CultureId, ModelCoefficients>` でラップ（`coefficientsByCulture` /
    `coefficientsForCulture()`）。**現時点で `CultureId` は `'universal'` のみで係数の中身は
    文化間で分けていない**（挙動は完全に不変。既存テスト green のまま）。後から係数を文化別に
    したくなったときに型と参照経路を変えずに済ませるための準備。
  - 観客プリセットを 4 件追加（US / GB / CN / IN）。**既存の `AudiencePresetParams` の枠内だけ**で
    定義し、型・パイプライン・台本には一切手を入れていない。
- **結果（観客 120 人・seed 12 本・`ven_large_hall`）**:
  - **表出（expressed）は明確に差が出た**。IN 27.6% > US 26.5% > CN 23.9% ≒ JP一般 23.8% > GB 21.4%。
    これは `expressiveness` / `inhibition` の設定どおりで、trait だけで十分に表現できている。
  - **理解率（comprehension）はほぼ差が出ない**。国差は 0.99〜1.59pp で、
    **seed ノイズ（sd 0.75〜1.24pp）と同程度**（国差 / ノイズ = 1.08〜1.44）。
  - さらに**期待と逆順**になった。オーナーの想定は「猫舌（言葉遊び）で理解率が下がり、
    Self-Checkout（observational）は安定」だったが、実測は猫舌 0.99pp（最小）／
    Self-Checkout 1.59pp（最大）。
- **原因（3 点）**:
  1. **`wordplay` は理解の式に入っていない**。Stage 3 は
     `knowledgeFit = 1 − knowledgeDependency×(1−general) − culturalDependency×(1−subculture)` で、
     `wordplay` は Stage 5（評価）にしか効かない。つまり「言葉遊びだから理解できない」は
     現行モデルでは**構造的に表現できない**。
  2. **`culturalDependency` は文化タグを持たない単一スカラー**。「どの文化の文脈か」の区別がなく、
     「文脈依存度がどれくらいか」しか表せない。そのため「日本の台本は日本人が理解しやすい」は
     表現できず、`subculture` の低い観客は**自国の台本でも同じだけ理解が落ちる**。
  3. **同梱台本の `culturalDependency` が軒並み低い**（0.063〜0.208、最大は英語の Self-Checkout）。
     理論上の差は `culturalDependency × Δsubculture` なので、Δsubculture=0.2 では最大 4.15pp、
     猫舌では 2.00pp が上限。ノイズに埋もれる水準。
- **判定**: 事前に定めた続行条件のうち
  **「台本側にも文化対応の変更（featureVector の意味づけ変更等）が必要だと分かった」に該当**。
  意味のある文化差を出すには、(a) 台本の `culturalDependency` を引き上げる（台本側の変更）か、
  (b) `culturalDependency` を文化タグ付きにする（型・パイプラインの変更）が要る。
  よって**タスク6・7へは進まず停止**した。
- **進め方の誤り（記録）**: 判定を確定させる前に 4 カ国分のプリセットを書いてしまった。
  タスク5 は「アメリカ1件で判定する」設計だったので、US だけ作って測るべきだった。
  成果物は残してあるが、採否はオーナー判断とする。
- **参考（対応する場合の目安）**: Δsubculture = 0.2 のままなら、10pp の差を出すには
  `culturalDependency ≈ 0.5` が必要。あるいは JP 0.7 / 外国 0.1（Δ=0.6）まで広げれば
  `culturalDependency = 0.3` で 18pp。いずれも**同梱台本の featureVector を書き換える**ことになり、
  A23（台本はオーナーの著作物）と DV28 の「内容無改変」方針に触れるため、オーナー判断が要る。

## DV35. 台本の culturalDependency 見直しと国別プリセットの成立（国別対応タスク5〜7、2026-07-28）

DV34 で「台本側の変更が必要」と判定し停止したのに対し、**オーナーが台本の書き換えを承認**した
ため、`culturalDependency` のみを見直して国別対応を成立させた。

### 何を変えたか（変更は culturalDependency のみ）

`culturalDependency` を「その台詞を理解するのに、どれだけ特定文化の文脈・言語感覚を
共有している必要があるか」と読み、**既存の `wordplay` 値から機械的な規則で決めた**:

| wordplay | culturalDependency |
|---|---|
| ≥ 0.4（言葉遊びそのものが笑い） | 0.75 |
| 0.2〜0.4 | 0.45 |
| < 0.2 | 0.10（従来どおり） |

観察型（observational）の英語台本は日本語文脈に依存しないため一律 0.10 へ**下げた**
（`scrp_self_checkout` は従来 0.20〜0.30 で、皮肉にも同梱台本中で最も高かった）。

- 対象: `scrp_nekojita`（TS、12 箇所）/ `scrp_kinniku_tsu`（JSON、29/37）/
  `scrp_self_checkout`（JSON、19/20）/ `scrp_helpful_waiter`（JSON、17/20）

**この規則は文化依存度の「下限」しか捉えていない**（レビュー指摘）。`wordplay` を代理指標に
しているため**駄洒落は拾えるが、文化的参照や前提説明は取りこぼす**。実例:
`kinniku_tsu` の「痛いって書く方」「通じゃない、痛」（漢字の書き分けそのものが内容なのに
cd 0.10）、商店街・福引き・名刺といった日本固有の制度への言及（同 0.10）、
`nekojita` の「猫舌」という語自体や関西弁のツッコミ（同 0.10）。逆に
「舌猫＝長い舌に猫がぶら下がる」等は反転が分かれば視覚的な不条理なので 0.75 は過大かもしれない。
機械的な規則にしたのは**監査可能性**（全イベントが規則から一意に決まる）を優先したためで、
個別に手で上げ下げすることは意図的に避けた。精度を上げるならオーナーによる手当てが要る。
- **台詞・delivery・`culturalDependency` 以外の featureVector は 1 箇所も変えていない**
  （適用スクリプトが変更後に全イベントを突き合わせて検証。JSON は sha256 を更新し、
  `scriptAssets.test.ts` の来歴検証も更新済み）
- **`scrp_rusuban_no_pro` と `aud_general_theater` は意図的に据え置いた**。golden テスト
  （`runSimulation.test.ts` / `pipeline.test.ts`）がこの組み合わせを使っており、
  モデル挙動の指紋を台本データの変更で動かしたくないため。結果、golden は無改変で green。

### 観客プリセット

国別 4 件（US / GB / CN / IN、`subculture` 0.18〜0.22）に加え、比較基準として
**`aud_jp_general`（母語話者、`subculture` 0.85）を新設**した。
`aud_general_theater` は「文化を特定しない標準的な劇場客」として据え置く（既定・golden の基準）。

### 結果（観客 120 人・seed 8 本・`ven_large_hall`）

> **注記（DV29、modelVersion 0.7.0）**: 本節の実測値は **modelVersion 0.6.0 以前**
> ——すなわち **DV29 の「床」バグ下**（amusement = 0 でも表出確率が 0.14〜0.26 残り、
> 表出の 64% が台本の内容と無関係だった状態）——で測ったものである。
> DV29 の校正後は数値そのものが動くが（下の「校正後の再測定」を参照）、
> **順序・単調性・結論はすべて成立する**。
> 旧数値は DV29 の before/after を追えるようにそのまま残してある。

**主指標は相対差**（= (JP母語 − 外国最低) ÷ JP母語）とする。絶対 pp 差は台本ごとの
ベースライン理解率（37%〜56%）に引きずられ、同じ cd でも 2.7〜3.7pp とばらつくため
（レビュー指摘）。相対差なら cd に対して単調になる。

| 台本 | cd 平均 | JP母語 | 外国最低 | **相対差** | 絶対差 | 差/ノイズ |
|---|---|---|---|---|---|---|
| `scrp_nekojita`（言葉遊び） | 0.306 | 41.9% | 32.5% | **22.6%** | 9.48pp | **16.4** |
| `scrp_kinniku_tsu`（同音異義） | 0.242 | 31.5% | 26.3% | **16.7%** | 5.25pp | **12.5** |
| `scrp_waiter` | 0.100 | 49.1% | 45.4% | 7.4% | 3.64pp | 4.3 |
| `scrp_self_checkout`（observational） | 0.100 | 36.5% | 33.8% | 7.3% | 2.66pp | 2.5 |
| `scrp_helpful_waiter`（observational） | 0.100 | 41.0% | 38.2% | 6.9% | 2.84pp | 2.7 |
| `scrp_rusuban_no_pro` | 0.100 | 55.6% | 51.9% | 6.6% | 3.66pp | 3.0 |

- **相対差が cd に対して完全に単調**。cd=0.100 の 4 本は 6.6〜7.4% に密集し、
  cd 0.242 → 16.7%、cd 0.306 → 22.6% と明確に分かれる。
  DV34 時点では順序が逆だったので、これが是正の確認になる。
- **observational は国を問わず安定**（6.9〜7.3%、cd=0.100 帯の中にきれいに収まる）。
- 4 カ国間の差は小さい（0.1〜0.6pp）。これは 4 カ国の `subculture` を 0.18〜0.22 と
  近い値に置いているためで、意図どおり（「日本語文脈を共有しない」という点では同程度）。
  国ごとの差は**理解ではなく表出・嗜好**に出る（下記）。
- 表出（expressed、`scrp_rusuban_no_pro`・seed 8 本）は
  **IN 27.3% > US 26.2% > JP母語 24.5% > CN 23.7% > GB 21.2%** と明確に分かれる
  （`expressiveness` / `inhibition` の設定どおり）。値は台本ごとに変わるため台本を明記する
  （例: `scrp_kinniku_tsu` では IN 19.2% / GB 14.1%）。順序 IN > US > JP > CN > GB は
  全 6 台本で安定している。
- 退化（0% / 100% 張り付き）は 1 件も無し。

### 校正後の再測定（DV29 実施後、modelVersion 0.7.0）

同一プロトコルではないので（60 人・seed 1-4）旧表と数値は直接比較できないが、
**主張の成否は同じ形で確認できる**。

日本語台本の相対差（(JP母語 − 外国最低) ÷ JP母語）:

| 台本 | cd 平均 | JP母語 | 外国最低 | 相対差 |
| --- | --- | --- | --- | --- |
| `scrp_nekojita` | 0.306 | 41.8% | 32.8% | **21.7%** |
| `scrp_kinniku_tsu` | 0.242 | 31.9% | 26.6% | **16.5%** |
| `scrp_waiter` | 0.100 | 49.8% | 45.6% | 8.5% |
| `scrp_rusuban_no_pro` | 0.100 | 56.2% | 51.9% | 7.6% |

**相対差が cd に対して単調**という DV35 の中心的な主張は維持されている
（cd=0.100 の 2 本が 7.6〜8.5% に密集し、cd 0.242 → 16.5%、cd 0.306 → 21.7%）。

表出率の国別順序（IN > US > JP > CN > GB）—— **日本語台本 4 本すべてで成立**:

| 台本 | 順序 |
| --- | --- |
| `scrp_rusuban_no_pro` | 印 27.4% > 米 24.7% > 日 20.7% > 中 17.7% > 英 12.4% |
| `scrp_waiter` | 印 26.5% > 米 23.9% > 日 18.3% > 中 16.0% > 英 12.6% |
| `scrp_nekojita` | 印 18.0% > 米 16.5% > 日 15.4% > 中 11.3% > 英 7.7% |
| `scrp_kinniku_tsu` | 印 8.9% > 米 7.7% > 日 5.0% > 中 4.2% > 英 2.8% |

**床が消えたぶん国差はむしろ鮮明になった**（`scrp_rusuban_no_pro` の英↔印は
旧 6.5pt 差 → 15.0pt 差）。校正前は「内容と無関係に笑う分」が全員に一律に乗っており、
`expressiveness` / `inhibition` による差が薄まっていたためである。

> **英語台本では順序が変わる。** 上の順序は**日本語台本で確立したもの**であり、
> 英語台本では日本の理解率が落ちるぶん表出も落ちる（`scrp_muscle_mussel` では
> 米 13.6% > 印 12.6% > 英 6.0% > 中 4.6% > **日 4.3%** と日本が最下位）。
> 「国ごとの差は理解ではなく表出・嗜好に出る」という下の記述は
> **台本の言語を共有している場合に限る**（DV39 で subculture が言語依存になったため）。

### 残る制約（重要）

**`culturalDependency` は依然として文化タグを持たない単一スカラー**である。上記が機能するのは
「同梱台本が主に日本語で、`subculture` を『日本語文脈への親しみ』と読む」という
**運用上の約束**に依存している。将来 en 以外の言語の台本や、米国固有の文脈に強く依存する
英語台本を追加する場合、この読み替えは破綻する（例: 米国ローカルな台本に高い cd を付けると、
US プリセットも同じだけ理解率が落ちる）。その時点で `culturalDependency` を
文化タグ付き（`Record<CultureId, number>` 等）にする型・パイプライン変更が必要になる。
**現時点では実施しない**（DV34 の判断を維持）。

> **追記（DV39、modelVersion 0.6.0）**: この懸念は**実際に破綻することが実測され**、
> その後**解消された**。英語の同音異義に依存する台本（Muscle/Mussel、cd 平均 0.417）で
> 日本の観客が最も理解率が高く出る逆転が確認されたため、`subculture` の意味を
> 「日本語文脈への親しみ」から「**その台本が前提とする言語文化への親しみ**」へ一般化し、
> 国別プリセットが台本の言語ごとの差分（`subcultureByLanguage`）を持つようにした。
> **本節の日本語台本での実測値はすべてそのまま有効**（ja 側の差分値を変えていないため、
> 日本語台本の結果は反応列までビット一致で不変）。詳細は DV39 を参照。

なお `ModelCoefficients` の `Record<CultureId, ModelCoefficients>` ラップ（DV34）は
入れてあるので、係数を文化別にする側の準備はできている。

## DV36. PWA 対応（F16）の設計判断と既知の制限（Phase 2、2026-07-31）

`docs/implementation_plan.md` の「手書き manifest + SW（UGS 踏襲）」方針に沿って実装した。

### vite-plugin-pwa を入れなかった判断

プラグインの主な価値は **Workbox の precache**（ビルド後のハッシュ付きファイル名一覧を
生成し、install 時にまとめてキャッシュする）である。手書き SW の一番の事故要因は
キャッシュ無効化だが、**Vite が内容ハッシュでファイル名を作る**性質を使えば、その事故要因は
設計から外せる:

- ハッシュ付き資産（`/assets/`）は**名前が同じなら中身も同じ**ので cache-first で無効化不要
- ハッシュが付かないのは `index.html` だけなので、そこだけ network-first にする

この 2 分岐（+ アイコン等の stale-while-revalidate）で足り、**precache が要らない**ため
プラグイン導入の主目的が消える。依存最小の方針（docs/i18n.md §2 と同じ考え方）と、
分岐が 3 つしかない実装規模を踏まえ、**手書きを選択**した。
手書きのぶんは `src/test/pwa.test.ts` が疑似 Service Worker グローバルで
`public/service-worker.js` を実行し、要求種別ごとの戦略選択を検証している
（「ナビゲーションを cache-first にする」という最悪の誤りを注入して、
テストが実際に落ちることも確認済み）。なお `npm run lint` は `public/` も検査対象に含む
（意図的な違反を入れて確認済み）。ただし `tsconfig.app.json` の `include` は `src` のみなので
**この SW は型チェックの対象外**である。

### キャッシュ戦略

| 対象 | 戦略 | 理由 |
|---|---|---|
| ナビゲーション（`index.html`） | **network-first** → 失敗時キャッシュ | ハッシュが付かず、中身が「今どの資産を読むか」を指す。cache-first にすると、デプロイ後に古い index.html が消えた資産を参照し続ける**復旧不能な壊れ方**をする |
| `/assets/` 配下 | **cache-first** | 内容ハッシュ付きで不変。無効化を考える必要がない |
| その他の同一オリジン GET | **stale-while-revalidate** | アイコン・manifest 等。古くても致命的でない |
| クロスオリジン / ベースパス外 / GET 以外 | 素通し | 本アプリは外部通信をしない（product_spec §7）。同居する別アプリも壊さない |

`skipWaiting()` は**あえて呼ばない**。実行中のページの裏で世代交代すると、そのページが
途中から別世代のキャッシュを見に行きうるため。呼ばなくても、ナビゲーションが network-first
なので**中身は次のリロードで即座に最新**になる（SW 自身のコードだけが次回訪問で入れ替わる）。

### 命名の分離（DV25 の Worker との混同防止）

同じ「Worker」でも別物なので、置き場と名前を分けた。両ファイルの冒頭にも明記している。

| | 実体 | 置き場 |
|---|---|---|
| Dedicated Web Worker | シミュレーション計算をメインスレッドから逃がす（DV25） | `src/simulation/worker/simulation.worker.ts`（バンドル対象） |
| Service Worker | ネットワーク要求を横取りしてキャッシュから返す（F16） | `public/service-worker.js`（ビルドを通さずそのまま配信） |

### 台本 JSON をキャッシュ対象に「含める」判断

台本 JSON は**バンドルに取り込まれており独立したファイルではない**（DV31 の分析どおり、
エントリチャンクの一部）。したがって `/assets/` の cache-first に自動的に含まれ、
個別の判断は不要だった。

### 既知の制限

1. **初回訪問がオフラインだと何も表示できない。** SW も キャッシュもまだ存在しないため、
   ブラウザ既定のオフライン表示になる。これは PWA の原理的な制約で、回避策はない
   （インストール前に一度はオンラインで開く必要がある）。
2. **一度も開いていない画面はオフラインで読めない。** DV31 で 4 画面を `React.lazy` 化した
   ため、未訪問の画面のチャンクはキャッシュに載っていない。オフラインでそのタブを開くと
   遅延読み込みが失敗する。precache を持たない方式の代償。
   - 解消したい場合の選択肢: (a) `build.manifest: true` で Vite に資産一覧を出させ、
     SW の install で precache する、(b) 初回描画後のアイドル時に他画面を `import()` して
     暖めておく。いずれも今回は入れていない（「まずは単純に」という今回のスコープ判断）。
3. **localStorage は SW と無関係**なので、保存済みスロット・言語選択はオフラインでも
   従来どおり読める（キャッシュ戦略の影響を受けない）。
4. **Lighthouse による検証はこの環境では実行していない**（ブラウザが無い）。
   manifest の必須項目・アイコン寸法・相対パス解決・SW の登録経路は
   `src/test/pwa.test.ts` で機械的に検証しているが、
   **インストールバナーが実際に出るかは実機確認が必要**。

---

## DV37: offenseRate が「不快だった比率」ではなく「おかしみがゼロだった比率」を測っていた

Status: **解消済み**（modelVersion 0.4.0 → 0.5.0）

### 何が起きていたか

`noLaughReason` の 'offended' 判定が `offense > amusement` の**相対比較だけ**だった。
offense の絶対量を問わないため、amusement がほぼ 0 のイベントでは無視できる大きさの
offense でも常に amusement を上回り、本来 `understoodNotAmused` であるべき反応を
'offended' が横取りしていた。`classifyNoLaugh` の判定順で 'offended' が
'fatigued' / 'understoodNotAmused' より前にあることも効いている。

DV29 の主観評価比較の準備中に「留守番のプロ」で発見した
（`scrp_rusuban_no_pro` × `aud_general_theater` × `ven_small_warm` / 40 人 / seed 12345）:

- `evt_r11`（silence「（間）」、aggression=0, embarrassment=0.1）で **offenseRate 27.5%**
- 同イベントの offense は max 0.040 / 中央値 0.008（理論上限 0.05）に対し、
  amusement 中央値は 0.001。実例: `offense 0.031 > amusement 0.017`

全 6 台本を横断すると、offenseRate 上位は「攻撃性が高いイベント」ではなく
「amusement がほぼゼロのイベント」だった。**aggression=0 の setup 行が offenseRate 25%**
（`scrp_helpful_waiter` evt_001）になっており、指標の意味が壊れていることが確定した。

### 対処

`metric.offenseFloor = 0.05` を追加し、判定を
`offense >= offenseFloor && offense > amusement` にした（`isOffended()` に切り出し、
表出した観客の `secondaryReasons` にも同じ判定を使う。表出の有無で基準を変えない）。

### 0.05 の根拠

全 6 台本 × 観客 4 プリセット × 2 seed × 40 人 = **50,240 反応**で実測した。

1. **経験的な変曲点**: aggression=0 のイベントで 'offended' と判定されていた 266 件が、
   下限 0.05 で **4 件**まで落ちる（98.5% 除去）。0.03 では 119 件、0.02 では 234 件が
   残り除去しきれない。一方 0.05〜0.15 の範囲では 4 件で横ばいで、ここが雑音と信号の
   境目にあたる。残る 4 件は embarrassment=0.5 の題材で、意味のある不快として残すべきもの。
2. **構造的な根拠**: offense は appraisal に `− C.appr.wOffense × offense`（= −0.6×offense）
   として入る。offense=0.05 でも appraisal への寄与は 0.03（0〜1 スケール）にすぎず、
   これ未満はモデル自身の評価にとって数値的に無視できる。主因を名乗る根拠がない。
3. **コーパスからの根拠**: 本コーパスで非攻撃的な題材が持つ embarrassment は最大 0.2。
   offenseSensitivity の中央値 0.45 で offense = 0.2×0.45×0.5 = 0.045 < 0.05 となり、
   「攻撃的でない題材が出しうる上限」のすぐ上に置いた形になる。

現行 'offended' 1,643 件のうち 82.3% が残り、除去されるのは offense が
p25（0.090）を大きく下回る側だけである。

### 影響範囲

**乱数消費と `laughed` の判定は完全に不変**。`isOffended()` は純関数で RNG を引かず、
Stage 8 の表出判定より後段の分類にしか関与しない。したがって:

- 不変: `laughed` / `laughIntensity` / `timeline` / `scriptMetrics` / 全 golden テスト
- 変化: `noLaughReason` / `primaryReason` / `secondaryReasons`、および
  それに由来する `offenseRate`

これは `src/test/runSimulation.test.ts` の
「下限は laughed / 乱数消費に影響しない（分類だけが変わる）」で機械的に検証している
（下限あり／なしの 2 実行で reactions の laughed 列・laughIntensity 列・timeline・
scriptMetrics が一致し、noLaughReason 列だけが異なることを表明）。

`coefficientsHash` は係数追加と modelVersion 更新の両方で変わる（`5d4a11f0` → 新値）。
保存済みスロット（`cas:slot:`）は `SimulationConfig` のみを保持し modelVersion を
含まないため、移行は不要で影響を受けない。

### 残る論点（今回は着手しない）

DV29 で挙げた `expr.bias` / `gain` の校正と `amusedThreshold` の再設定は
**別件として保留**している。それらはモデルの動特性そのものを変えるため
design_review レベルの検討が要る。今回の DV37 は分類の誤りだけを直したもので、
「amusementRate が 0% なのに表出がある」逆転現象は**未解消のまま**である。

---

## DV38: 観客プリセットの 2 軸化 — 「担当フィールドの完全分離」は成立しない

Status: **段階 1 完了 / 段階 2〜4 進行中**

### 経緯

観客プリセット 13 種を「観客タイプ 8 種」×「国・言語圏 5 種」の 2 軸に分けるにあたり、
当初は**案A（2 つのプリセットが担当するフィールドを完全に分離する）**を検討した。
`RegionPreset` が culturalDependency 関連（`knowledgeProfile.subculture` 等）を、
`AudienceTypePreset` がそれ以外を持ち、重複が無いことを検証で保証する案である。

### 検証結果: 案A は成立しない

基準分布（`baseParams()` = `aud_general_theater`）からの差分を葉フィールド単位で
機械的に数えた。

```
全葉フィールド数        36
タイプ側 8 種が触る葉    33
国側 5 種が触る葉        17
両方が触る葉            17   ← 衝突率 100%
国側のみが触る葉          0
```

**国側が主張する 17 葉は 17 葉すべてがタイプ側と衝突**していた。指示にあった
`knowledgeProfile.subculture` 単独で見ても、8 種中 4 種（若年ヘビー・ライト層・
言葉遊び好き・不条理好き）が既にそのフィールドで自己定義している。

案A を強行すると、国に譲った側のタイプ定義が失われる:

| プリセット | 失う | 残る | 影響 |
| --- | --- | --- | --- |
| 共感ネタ好き | relatability, aggression, embarrassment, offenseSensitivity | empathy のみ | 定義が消滅 |
| 言葉遊び好き | wordplay, physicality, knowledgeProfile 全 3 | comprehensionSpeed, incongruity | 定義が消滅 |
| 演者ファン | expressiveness, inhibition, genrePreferences 全 5 | conformity, performerFamiliarity | 重度 |
| ライト層 | wordplay, physicality, relatability, absurdity, knowledgeProfile 全 3 | comedyExposure, comprehensionSpeed, performerFamiliarity | 重度 |
| 不条理好き | absurdity, relatability, subculture, wordSense | incongruity, novelty, noveltySeeking | 中 |
| 若年ヘビー | absurdity, knowledgeProfile 全 3 | 12 | 軽 |
| 疲労した平日夜 | expressiveness | 7 | 軽 |

**8 種のうち 5 種が実質的に定義を失う。** 「アメリカの言葉遊び好き」を作りたいのに
言葉遊び好きから wordplay と wordSense を取り上げることになり、組み合わせの意味自体が
失われる。さらに国が `subculture` を絶対値で持つため「日本 × ライト層」と
「日本 × 言葉遊び好き」の文脈知識が同値になり、**DV35 で確認したタイプ側の理解率差が消える**。

### 採用: 案B（差分方式）

`RegionPreset` は絶対分布ではなく差分（`deltaMean`、任意で `sdScale`）を持つ。

```
合成後 mean = clamp01(type.mean + region.deltaMean)
合成後 sd   = type.sd × region.sdScale
```

担当の分離そのものが不要になり、両軸が必ず寄与する。
例: 「アメリカ × 言葉遊び好き」= wordplay 0.9（タイプ）+ (−0.10)（国）= 0.80。

`ageBand` / `gender` だけは国側の対象外とした。カテゴリ重みへの差分は正規化を伴い
意味が定まらず、かつ既存の国別 5 種はどれもこの 2 つを触っていない
（この 2 フィールドに限っては担当の分離が実際に成立している）。

### 段階 1 で入れたもの

- 型: `DistributionDelta` / `DeltaOf<T>` / `RegionPresetDeltas` / `RegionPreset`
  （`RegionPresetDeltas` は `AudiencePresetParams` から機械的に導出し、キー空間のずれを
  型で防いでいる）
- 合成器: `composeAudienceParams(type, region?)`（純関数・入力非破壊）
- 国別差分 5 種: `src/simulation/presets/regionPresets.ts`。値は DV34/DV35 の絶対値
  プリセットから基準分布との差を機械的に取ったもので、
  **`composeAudienceParams(一般劇場客, 各国)` が旧プリセットを再現する**（テストで表明）
- `LEGACY_REGION_PRESET_IDS`: 旧 id → 新 id の対応表（段階 3 の移行処理で使う）

UI・スキーマ・`generateAudience` は未変更で、`AUDIENCE_PRESETS` も 13 種のまま。

### 段階 1 で判明した制限: 境界での圧縮

加算モデルのため、端に寄ったタイプに同じ方向の国差分を重ねると境界で情報が失われる。
**当初「clamp で丸められた 7 か所」とだけ書いていたが、これはカバレッジを過大に述べていた**
（段階 1+2 のレビュー指摘）。実際には次の 3 種類がある。

#### (a) clamp で丸められる 7 か所

素の和が 1 を越え、`clamp01` で切り落とされる組み合わせ。

| 組み合わせ | フィールド | 素の値 |
| --- | --- | --- |
| 不条理好き × イギリス | humorPreferences.absurdity | 0.90 + 0.30 = 1.20 |
| 若年ヘビー × 日本 | knowledgeProfile.subculture | 0.75 + 0.45 = 1.20 |
| 不条理好き × 日本 | knowledgeProfile.subculture | 0.70 + 0.45 = 1.15 |
| 言葉遊び好き × 中国 | humorPreferences.wordplay | 0.90 + 0.20 = 1.10 |
| 不条理好き × インド | humorPreferences.absurdity | 0.90 + 0.15 = 1.05 |
| 共感ネタ好き × アメリカ | humorPreferences.relatability | 0.90 + 0.15 = 1.05 |
| 言葉遊び好き × 日本 | knowledgeProfile.wordSense | 0.85 + 0.20 = 1.05 |

独立実装のウォーカー（型から導出した 27 葉 × 40 通り = 1080 検査）で再列挙し、
この 7 件と集合一致することを確認済み。下限側（mean が負になる方向）の clamp は
**発生しない**（最小の素の mean は 0.03、`aud_light × rgn_in` の subculture）。

#### (b) 素の和がちょうど 1.0 になる 4 か所

`clamp` は発火しない（丸めていない）ので (a) の検出には掛からないが、
**国どうしが同じ値になる**という点では (a) と区別できない。

- 不条理好き × アメリカ / absurdity（0.90 + 0.10）
- 共感ネタ好き × インド / relatability（0.90 + 0.10）
- 言葉遊び好き × 中国 / knowledgeProfile.wordSense（0.85 + 0.15）
- 言葉遊び好き × イギリス / wordplay（0.90 + 0.10）

**合計 11 か所**が mean 1.0 に張り付いている。

実際に困るのは「国が区別できなくなること」なので、
`src/test/composeAudience.test.ts` では **素の差分が違うのに合成後 mean が一致する組**を
直接検出して固定している（6 ペア / 4 つの (タイプ, フィールド)）。最悪は
**不条理好きの absurdity で、イギリス(+0.30)・アメリカ(+0.10)・インド(+0.15) の 3 国が
完全に同一分布**になる（実現サンプル平均の差は 0.0036）。イギリス最大の国シグナルが
そこでは完全に消える。

#### (c) 下限側のサンプリング打ち切り（clamp では検出できない）

`sampleNormal` は `[min ?? 0, max ?? 1]` に clamp するため、**mean が 0 に近く sd が
相対的に大きい**と、合成後 mean が範囲内でも実現値の分布が切り詰められて国差が縮む。
`aud_light` の `knowledgeProfile.subculture` は合成後 mean 0.03〜0.07 / sd 0.09
（mean/sd が 0.33）で、clamp は 1 度も発火しないのに:

| 国 | 合成後 mean | 実現 E[x]（30 万回） |
| --- | --- | --- |
| 中国 | 0.07 | 0.0812 |
| アメリカ | 0.05 | 0.0662 |
| イギリス | 0.05 | 0.0664 |
| インド | 0.03 | 0.0528 |

意図した 中国−インド 差 0.0400 が実現 0.0285（**28.8% 圧縮**）、
アメリカ−インド は 0.0200 → 0.0134（**32.9% 圧縮**）。
**(a) の上限側飽和による損失（実現平均で約 0.024）より大きい。**
これは現状の検出テストの対象外であり、既知の未検出項目として記録する。

#### 方針

**オーナー裁定（段階 1 承認時）: 現状維持**。単純加算 + clamp のまま進める。
検討した代替（(i) 端に寄ったタイプ側の値を緩める、(ii) 残り幅に比例させる合成規則
`mean + delta × (1 − mean)` に変える）はいずれも今回採用しない。(ii) は「+0.45」の
意味が変わり差分の直感的な読み方が失われるという難点がある。**必要になれば再検討**する。

段階 2 の実測で、これらの圧縮が DV35 の傾向を壊していないことは確認できている（後述）。

## 段階 2: 国 5 種の差分化の妥当性検証と DV35 退行チェック

### プロトコル

DV35 と同条件に揃えた: **観客 120 人 / seed 8 本 / `ven_large_hall`**、
主指標は相対差 =(JP母語 − 外国最低) ÷ JP母語。
「差/ノイズ」は seed ごとの対差（同一 seed 同士の引き算）の平均 ÷ その標準偏差。

### 旧（絶対値プリセット）と新（2 軸化）の比較

> **注記（DV29、modelVersion 0.7.0）**: 以下の実測値は **modelVersion 0.6.0 以前**
> ——DV29 の「床」バグ下——で測ったものである。DV29 の校正後は数値が動くが、
> **本節の主張（旧絶対値プリセットと 2 軸化後が一致すること、相対差が cd に対して
> 単調であること）はいずれも成立する**。校正後の値は DV35 の「校正後の再測定」を参照。
> なお `regionRegression.test.ts` の表明は校正後も余裕をもって green で、
> 余裕はむしろ広がった（8 タイプでの最小 高cd 相対差 13.98% → **16.4%**、
> 最大 低cd 相対差 8.78% → **7.7%**、最小 分離幅 8.35% → **11.1%**）。

同一プロトコルで両方を測った。**全 6 台本で表示桁まで完全に一致**した。

| 台本 | cd 平均 | JP母語 | 外国最低 | 相対差 | 絶対差 | 差/ノイズ |
| --- | --- | --- | --- | --- | --- | --- |
| `scr_nekojita`（言葉遊び） | 0.306 | 42.5% | 33.3% | **21.6%** | 9.18pp | 25.0 |
| `scr_kinniku_tsu`（同音異義） | 0.242 | 32.0% | 27.0% | **15.7%** | 5.02pp | 15.3 |
| `scr_waiter` | 0.100 | 49.6% | 46.0% | 7.3% | 3.60pp | 13.6 |
| `scr_rusuban_no_pro` | 0.100 | 56.0% | 52.1% | 7.0% | 3.90pp | 12.9 |
| `scrp_self_checkout` | 0.100 | 37.0% | 34.2% | 7.5% | 2.79pp | 11.6 |
| `scrp_helpful_waiter` | 0.100 | 41.8% | 38.9% | 7.0% | 2.91pp | 9.0 |

（旧・新のどの行も同じ値。差は理解率・表出率とも 0.00pp）

**相対差については** DV35 記載値（nekojita 22.6% / kinniku 16.7% / cd=0.100 帯 6.6〜7.4%）
との差は seed 集合の違いによるもので（DV35 の 8 本が記録されておらず 1〜8 を使用）、
独立した 4 つの seed セットで測ると nekojita 21.6〜22.4% / kinniku 15.7〜16.7% と
DV35 の値を含む範囲に収まる。**大小関係・cd に対する単調性は完全に一致**している。

> **訂正（レビュー指摘）**: 「差/ノイズ」列については、当初この差も「seed 集合が異なるため」
> と書いていたが**それは誤りで、実際は指標の定義が変わっている**。
> - DV35 の値（16.4 / 12.5 / 4.3 / 2.5 / 2.7 / 3.0）は**非対応**の定義
>   —— Δmean ÷ seed ごとの理解率の標準偏差。同一 seed・旧プリセットでこの定義を使うと
>   3.71 / 2.69 / 2.35 / 2.20 となり DV35 に一致する。
> - 上表の値は**対応（paired）**の定義 —— seed ごとの対差の平均 ÷ その標準偏差。
>   対差は seed 由来の変動が相殺されるためノイズが小さく、値が 3〜4 倍大きく出る。
>
> seed では説明できないことも確認済み: 対応定義のまま seed セットを 4 通り変えても
> 変動は約 1.4 倍まで、cd=0.100 台本での最小観測値は 6.17 で DV35 の 2.5〜4.3 の 2.5 倍以上。
> また DV35 の値から逆算した暗黙のノイズは台本間で約 3 倍ばらつくのに対し、
> 対応差分の標準偏差は 0.24〜0.37pp とほぼ平坦で、その広がりを構造的に作れない。
>
> **したがって上表の「差/ノイズ」列を DV35 の同名列と直接比較してはならない。**
> DV35 では「cd=0.100 の差はノイズ近傍（2.5〜4.3）」と読めたものが、
> 対応定義では 9.0〜13.6 で「高度に有意」と読めてしまう。比較すべきは相対差の列である。

### 旧プリセットとの厳密な関係

差分は基準分布との引き算で作ったため、浮動小数の丸めにより
**分布パラメータは厳密一致しない**（例 `0.4 + 0.45 = 0.8500000000000001` ≠ `0.85`）。
30 組（6 台本 × 5 国、`一般劇場客` × 各国 vs 旧絶対値）で実行結果を突き合わせた:

- `laughed` 列: **30 組すべてビット一致**
- `amusement` 列: 30 組中 11 組が完全一致、残りは最終桁のみ差
- 集約指標（理解率・表出率）: 表示桁で完全一致（差 0.00pp）

丸めが `bernoulli` の判定を反転させるほどではなく、**DV35 の基準は実質的に保たれている**。

### 表出率の国別順序

DV35 の「IN > US > JP > CN > GB」は 2 軸化後も維持。

| 台本 | 旧 | 新 |
| --- | --- | --- |
| `scr_rusuban_no_pro` | IN 27.7 > US 26.8 > JP 24.5 > CN 23.7 > GB 21.4 | 同左（完全一致） |
| `scr_kinniku_tsu` | IN 19.2 > US 18.5 > JP 16.1 > CN 15.9 > GB 14.1 | 同左（完全一致） |

### 2 軸化で新しく確認できたこと: 全 8 タイプで傾向が成立する

旧構造では「一般劇場客相当 × 国」しか測れなかったが、2 軸化により
**8 タイプすべてに国を重ねた場合**を測れるようになった。

`scr_nekojita`（cd 0.306）のタイプ別:

| タイプ | JP母語 | 外国最低 | 相対差 | 絶対差 | 差/ノイズ |
| --- | --- | --- | --- | --- | --- |
| 共感ネタ好き | 42.5% | 33.3% | 21.6% | 9.16pp | 23.1 |
| 演者ファン | 42.5% | 33.3% | 21.7% | 9.21pp | 25.4 |
| 一般劇場客 | 42.5% | 33.3% | 21.6% | 9.18pp | 25.0 |
| 言葉遊び好き | 42.9% | 33.7% | 21.6% | 9.26pp | 18.9 |
| 疲労した平日夜 | 42.2% | 33.1% | 21.6% | 9.11pp | 21.6 |
| ライト層 | 40.0% | 30.9% | **22.6%** | 9.04pp | 16.2 |
| 不条理好き | 44.4% | 37.4% | **15.8%** | 7.00pp | 14.6 |
| 若年ヘビー | 42.1% | 36.1% | **14.2%** | 5.98pp | 13.0 |

`scr_kinniku_tsu`（cd 0.242）でも同様に 10.5〜16.0%（若年ヘビー 10.5% が最小、
ライト層 16.0% が最大）で、**8 タイプ全てが cd=0.100 帯（6.6〜7.5%）を上回る**。

若年ヘビー（14.2%）と不条理好き（15.8%）で相対差が小さいのは、
**この 2 タイプがもともと `subculture` を高く持つ**ため（0.75 / 0.70。基準は 0.40）。
外国側でも 0.75−0.20=0.55 と高くなり、国による差が相対的に圧縮される。
「お笑いの玄人は文脈知識が厚いので国籍による理解差が相対的に小さい」という
意味づけとして妥当であり、**clamp 飽和が主因ではない**。

反実仮想で定量化した（`scr_nekojita`、60 人 × 4 seed、日本側 subculture の mean だけを
clamp 後 1.00 と素の値とで入れ替える）:

| 条件 | 相対差 |
| --- | --- |
| 若年ヘビー（日本 clamp 後 1.00） | 14.67% |
| 若年ヘビー（日本 素の 1.20） | 15.39% |
| 不条理好き（日本 clamp 後 1.00） | 16.37% |
| 不条理好き（日本 素の 1.15） | 17.07% |
| 一般劇場客（飽和なし） | 21.30% |
| 若年ヘビー に一般劇場客の subculture 分布を与えた場合 | 22.14% |

若年ヘビーの 22.14% → 14.67%（7.47pp）の圧縮のうち、**clamp の寄与は 0.72pp = 9.6%**、
残り 90.4% はタイプ側の高い subculture ベースラインによる。不条理好きでも clamp は約 14%。

> **訂正（レビュー指摘）**: 当初この理由を「サンプリングは元々 [0,1] に clamp するため
> 寄与は僅か」と書いていたが、**機構の説明としては誤り**。sd 0.2 なら mean 1.20 vs 1.00 の
> 実現平均差は 0.063 あり、小さくない。ここで寄与が小さいのは
> **該当箇所の合成後 sd が 0.045〜0.069 と小さいから**である
> （mean 1.20 / sd 0.06 なら実現 E[x]=0.99999、mean 1.00 / sd 0.06 なら 0.97604）。
> sd を変更すればこの説明は成り立たなくなる。
> なお集約指標では差が小さくても、**個人レベルの分布は大きく変わる**
> （1.0 に張り付く観客の割合が 99.95% → 50.1%）。

### 40 通りの退化スキャン

全 6 台本 × 40 通り = **240 組**（120 人、seed 1）:

- 理解率レンジ **25.1% 〜 58.4%**
- 表出率レンジ **13.7% 〜 32.6%**
- 退化（2% 未満 or 98% 超）**0 件**

「全員理解不能」「全員理解可能」「誰も笑わない」「全員笑う」のいずれも発生しない。

### 恒久テスト化

上記のうち退行検出に効くものを `src/test/regionRegression.test.ts` に固定した
（60 人 / seed 4 本に軽量化。80 組の実行結果をメモ化して約 5.3 秒）:

1. 全 8 タイプで高 cd 台本の相対差 > 低 cd 台本の相対差、かつ分離幅 > 0.05
2. 全 8 タイプで日本語母語の理解率が 4 カ国すべてを上回る
3. 表出率順序 IN > US > JP > CN > GB
4. 40 通り × 2 台本で理解率 5〜95%、表出率 2〜90% に収まる（退化検出）

> **訂正（レビュー指摘）**: 当初は seed 2 本で「高 cd > 12%、低 cd < 10%」としていたが、
> **この閾値は seed 分布の縁にフィットしており、実際に破れる**。
> seed 1..20 の全 190 ペアを走査すると低 cd の最大は 0.1002 で、
> `SEEDS = [16, 18]` にすると `aud_light の低cd相対差: expected 0.1002277904328019 to be
> less than 0.1` で落ちる。seed を決め打ちしているため CI ではフレークしないが、
> 「性質」ではなく「引いた seed」を表明していたことになる。
>
> seed 4 本に増やし（seed 窓 1..24 を 1 つずつずらした 21 窓 × 8 タイプ = 168 標本で
> 高 cd 0.1398〜0.2433 / 低 cd 0.0372〜0.0878 / 差の最小 0.0835、`high > low` 違反 0）、
> 主表明を「高 cd > 低 cd」と「分離幅 > 0.05」（実測最小に対し 40% の余裕）に置き換えた。
> 絶対閾値は高 cd > 0.10 / 低 cd < 0.12 という粗いサニティに緩め、
> **観測された端に合わせないこと**を明示のコメントにした。
>
> なお同じ理由で、レビューが提案した「`sd <= 0.5` を実測最大 0.2 に合わせて 0.25 に締める」は
> **採用していない**（同じ「縁へのフィット」になるため）。

### 段階 1+2 レビューで入れた検出力の補強

ミューテーションテスト（22 変異）で 2 件の生存が見つかり、対応した。

- **`ageBand` / `gender` を参照のまま返す変異が生き残っていた**。純粋性テストの
  書き換え検査が `empathy.mean` しか触れておらず、この 2 フィールドに届いていなかった。
  → 到達可能な全オブジェクト参照を集合で突き合わせる表明に置き換え。
- **`min` / `max` の引き継ぎを削除しても全テストが通っていた**。同梱プリセットが
  min/max を 1 つも設定していないため実データでは通らない経路で、しかも
  テスト名は `min/max が保たれる` と謳っていた。→ 合成用の入力を作って明示的に検証。

また、単一障害点の解消として **40 通り全葉の期待値を式で直接固定する表明**を追加した
（従来は「一般劇場客 × 各国 が旧プリセットを再現する」1 本が 22 変異中 15 件を単独で
キルしており、一般劇場客＝基準分布であるがゆえに**他 7 タイプの合成値を固定するものが
無かった**）。

恒真だった表明も整理した:
- `mean ∈ [0,1]` は `clamp01` が最終演算であるため**構成上恒真**（限界キル数 0）。削除。
- 「国どうしの順序が全タイプで一貫する」の順序連鎖は、前提「δ が降順」と
  `clamp01` の単調性から**数学的に導出できる**（200 万件の乱択で違反 0）。
  検出力は最終行の `head−tail > 0.3` のみであることをコメントに明記して残した。
- 「退化しない」の `some(m>0)` / `some(m<1)` は 22 変異すべてで一度も発火しない
  （27 葉すべてが同時に 0/1 になる必要がある）。到達不能である旨を承知で残置。

### 段階 3 に向けた入力検証（レビュー指摘の反映）

- `applyDelta` の `sdScale < 0` ガードは **NaN を捕まえられなかった**（`NaN < 0` は false）。
  NaN は `clamp01(NaN)` も NaN のまま抜け、`agents[0].traits.empathy = NaN` まで到達する
  ことが実測された。`Number.isFinite` による有限性チェックを `sdScale` と `deltaMean` の
  両方に追加。`sd: 0` × `sdScale: Infinity` の `0 * Infinity = NaN` も同時に塞がる。
- `'deltas' in region` の判別だけでは、**`deltas` キーが丸ごと欠けたオブジェクト**が
  `RegionPresetDeltas` とみなされ、`id` / `name` / `description` はどれも差分キーでないため
  **国の寄与が黙って消えたまま正常終了**していた。`JSON.stringify` は `undefined` の
  フィールドを落とし `JSON.parse` は `null` を生むため、段階 3 の永続化ラウンドトリップが
  正にこの形に当たる。差分キー以外が混ざっていれば投げるようにし、
  `region == null` を「国を選ばない」に倒した。
- `RegionPreset` / `RegionPresetDeltas` / `DistributionDelta` の **zod スキーマを新設**
  （`src/schemas/presets.ts`）。`deltas` は必須にしてある。zod 4 の `z.number()` は
  NaN / ±Infinity を拒否するため、実行時ガードと二重に塞ぐ形になる。

## 段階 3: スキーマ・ストア・移行処理

### 設定形式の変更

```
audienceSpec.presetId: string
  → audienceSpec.typePresetId: string + audienceSpec.regionPresetId: string

SimulationConfigDigest.audiencePresetId
  → audienceTypePresetId + audienceRegionPresetId
```

`schemaVersion` は 1 のまま据え置いた。2 軸化は**保存形式の非互換変更ではなく**、
旧形式も読める上位互換の拡張として扱う（旧 JSON は今後も読める。書き出しは常に新形式）。

### 移行規則（`src/schemas/migrateConfig.ts`）

| 旧 presetId | 新 typePresetId | 新 regionPresetId |
| --- | --- | --- |
| 国別 5 種（`aud_jp_general` 等） | `aud_general_theater` | 対応する `rgn_*` |
| タイプ 8 種（`aud_young_heavy` 等） | そのまま | **`null`（未指定）** |
| 未知の id | そのまま（id 検証で落とす） | `null`（未指定） |

移行は `simulationConfigSchema` の `z.preprocess` に挿してある。スロット読み込み
（`storage.ts` → `validateSimulationConfig`）も JSON import（`configIo.ts` → 同）も
このスキーマを通るため、**1 か所で両経路を覆える**。

`regionPresetId` は `string | null`。`null` は「未指定（文化を特定しない）」で、
`composeAudienceParams` が差分を重ねずタイプ側の分布をそのまま返す。

### 移行は旧 result を完全に再現する

> **訂正**: 当初はタイプ 8 種の移行先を `rgn_jp` にしていた。しかしそれだと
> 日本の差分（`subculture` +0.45 等）が乗り、**保存済みスロットを開き直すと
> 理解率が最大 +3.04pp 変わる**。旧 result の再現性が壊れ product_spec §4 の
> 再現性原則に反するため、オーナー裁定で `null`（未指定）に改めた。

実測（`scr_rusuban_no_pro` / 60 人 × seed 1-4 / `ven_large_hall`）:

| タイプ | 理解率 移行前 → 移行後 | 表出率 | 反応列ビット一致 |
| --- | --- | --- | --- |
| 若年ヘビー | 53.4167% → 53.4167%（0.00pp） | 23.5833% → 23.5833%（0.00pp） | ○ |
| 一般劇場客 | 53.6042% → 53.6042%（0.00pp） | 23.4375% → 23.4375%（0.00pp） | ○ |
| 演者ファン | 53.5000% → 53.5000%（0.00pp） | 27.6875% → 27.6875%（0.00pp） | ○ |
| ライト層 | 52.0000% → 52.0000%（0.00pp） | 22.9167% → 22.9167%（0.00pp） | ○ |
| 言葉遊び好き | 53.5000% → 53.5000%（0.00pp） | 23.5417% → 23.5417%（0.00pp） | ○ |
| 共感ネタ好き | 53.6042% → 53.6042%（0.00pp） | 23.7917% → 23.7917%（0.00pp） | ○ |
| 不条理好き | 55.5417% → 55.5417%（0.00pp） | 24.7708% → 24.7708%（0.00pp） | ○ |
| 疲労した平日夜 | 53.4167% → 53.4167%（0.00pp） | 22.6875% → 22.6875%（0.00pp） | ○ |

**集約指標が一致するだけでなく、反応列（`laughed` / `amusement`）まで 8 種すべてで
ビット一致**する。`src/test/migrateConfig.test.ts` の
「旧タイプ 8 種は移行後も反応列までビット一致する」で固定した。

国別 5 種も理解率・表出率とも 0.00pp 一致する（`aud_jp_general` 56.6458%、
`aud_us_general` 52.4792%、`aud_gb_general` 52.5208%、`aud_cn_general` 52.5417%、
`aud_in_general` 52.4167%）。ただし差分を引き算で作った都合で `amusement` の最終桁が
ずれるため、反応列のビット一致は `rgn_us` のみ（段階 2 で調査済み）。
テストは集約指標で表明している。

### 観客プリセットの再編

- `AUDIENCE_PRESETS`（13 種）→ **`AUDIENCE_TYPE_PRESETS`（8 種）**。
  `findAudiencePreset` → `findAudienceTypePreset`
- 旧・絶対値の国別 5 種は `LEGACY_ABSOLUTE_REGION_PRESETS` として残すが
  **選択肢としては提供しない**（移行の正解データとしてのみ使う）
- i18n 辞書（ja/en）の `presets.audience` から国別 5 種を削除し、`presets.region` を新設

### UI

`RunConditionsPanel` を「観客タイプ」「国・言語圏」の 2 セレクタに分離した。
Results ヘッダは `タイプ × 国 / N 人` の形で両方を表示する。
本格的な i18n 整理と表示の作り込みは段階 4。

### 入力ガードが永続化ラウンドトリップでも効くことの確認

段階 1+2 のレビューで見つかった 2 件について、実際に JSON を往復させて検証した
（`src/test/migrateConfig.test.ts`）:

- **NaN**: `JSON.stringify` は NaN を `null` にする（静かに壊れる典型）。
  `null` も NaN も `distributionDeltaSchema` が拒否することを表明。
  ±Infinity・負の `sdScale` も同様。合成器側の `Number.isFinite` ガードと二重。
- **`deltas` 欠落**: `JSON.stringify` は `undefined` のフィールドをキーごと落とす。
  その形を `regionPresetSchema` が拒否すること、`deltas: null` も拒否することを表明。
  合成器側も「未知のキー」で投げる。
- 全 5 国の差分が `regionPresetDeltasSchema` を通り、JSON 往復で値が変わらないことも確認。
- `ageBand` / `gender` を差分に書くとスキーマが拒否する（国側の担当外であることの強制）。

なお `z.record(z.enum(...), ...)` は zod 4 では**列挙キーの網羅を要求する**ため差分には使えず
（国プリセットは `genrePreferences` の一部しか触らない）、明示的な optional の
`strictObject` で書いている。

### テストの追随

18 ファイル。大半は `findAudiencePreset` → `findAudienceTypePreset` 等の機械的な置換だが、
以下は構造変更を伴った:

- `helpers/arbitraries.ts`: PBT の config 生成器を 2 フィールドへ
- `schemas.test.ts`: `audienceSpec` の形
- `monteCarlo.test.ts` / `monteCarloRun.test.ts` / `properties.test.ts` /
  `runSimulation.test.ts`: `RunCondition` / `RunSimulationInput` が
  `audiencePreset` 1 個から `audienceTypePreset` + `audienceRegionPreset` の 2 個へ
- `setup.test.tsx` / `i18n.test.tsx`: 2 セレクタと `presets.region` に対応
- `composeAudience.test.ts`: 連続性テストの正解データを
  `findLegacyAbsoluteRegionPreset` から引くよう変更

## 段階 4: UI と i18n

### 「国・言語圏」セレクタの設計

選択肢は **「未指定（文化を特定しない）」＋ 国 5 種 = 6 個**。
`null` を空文字 `''` の option 値で表現し、dispatch で `null` に戻している。

**既定は「未指定」**とした。判断理由:

1. 既定の観客タイプ `aud_general_theater` は仕様上「文化を特定しない標準的な劇場客」
   （他プリセットの比較基準）であり、そこに特定国の差分を重ねるのは説明と矛盾する
2. **2 軸化前の既定実行と数値が一致する**。golden テスト・docs の実測値・
   DV29 / DV35 の基準はすべてこの組み合わせで測られており、既定を動かすと一斉にずれる
3. en ロケールでは英語台本が既定になるため、日本を既定にすると噛み合わない
4. 移行後のスロットが復元される状態（未指定）と、新規作成時の既定が一致するので、
   「開き直したら別の状態だった」という食い違いが起きない

国を選ぶことは**明示的な操作**にした。既定で何らかの国が入っていると、
利用者が意識しないまま国の仮定が乗った結果を見ることになる。
本アプリの係数はすべて恣意的初期値（product_spec §7）であり、
国別プリセットは特にその性格が強いため、明示的な選択に倒す方が誠実だと判断した。

### 表示

- Setup: 「観客タイプ」「国・言語圏」の 2 セレクタ。それぞれ下に説明文を出す。
  未指定を選んだときは「国・言語圏の差分を重ねず、観客タイプの設定をそのまま使います」
  と表示する
- Results ヘッダ: `タイプ × 国 / N 人`（未指定なら `タイプ × 未指定（文化を特定しない）`）
- Monte Carlo 条件サマリ: 同じく `タイプ × 国` を表示（
  `summaryLinePrefix` に国の引数を追加）

### i18n

- `presets.region`（5 種の name/description）を ja/en に新設
- `presets.audience` から旧・国別 5 種を削除（選択肢として提供しないため）
- `setup.runConditions` に `audienceTypePresetLabel` / `audienceRegionPresetLabel` /
  `regionUnspecifiedLabel` / `regionUnspecifiedDesc` / `unknownAudienceRegionPreset` を追加。
  旧 `audiencePresetLabel` は使われなくなったので削除
- `results.runHeader.audienceValue` と `monteCarlo.screen.summaryLinePrefix` に
  国の引数を追加

辞書のキー網羅性・en への日本語混入は `src/test/i18n.test.tsx` が
`presets.region` も含めて機械的に検証する。

---

## DV39: 英語台本 3 本目「Muscle/Mussel」の組み込みと、DV35「残る制約」の実測的裏付け

Status: **解消済み**（modelVersion 0.6.0）

### 組み込み

オーナー入稿の `script_muscle_mussel_en.json` を `scriptAssets.ts` 経由で取り込んだ
（`scrp_muscle_mussel` / format `pin` / language `en` / 18 イベント /
`durationSeconds` 76.5、最終イベント終了 71.5 秒で overrun なし）。
`validateScript` は **errors 0 / warnings 0**。取り込み時に**一切改変していない**ため、
`SCRIPT_ASSET_SHA256` と `SCRIPT_ASSET_SHA256_AS_SUBMITTED` は同値
（`f91ea91aee6c236c44a9cb7e450dca28de13c768179dc1b68bc808c46ac29379`）。

en の台本リストは 3 本になった:
Stand-up “Self-Checkout” / Sketch “The Very Helpful Waiter” / Stand-up “Muscle/Mussel”。

この台本は `culturalDependency` が意図的に高い（**平均 0.417 / 最大 0.70**）。
英語の音（muscle / mussel）を共有していないと成立しないネタだからである。

### DV35「残る制約」の実測

DV35 は次を「残る制約」として記録していた:

> `culturalDependency` は依然として文化タグを持たない単一スカラーである。上記が機能するのは
> 「同梱台本が主に日本語で、`subculture` を『日本語文脈への親しみ』と読む」という
> **運用上の約束**に依存している。将来 en 以外の言語の台本や、米国固有の文脈に強く依存する
> 英語台本を追加する場合、この読み替えは破綻する。

この台本はその破綻を実測で突くための題材でもある。

**プロトコル**: 観客タイプ `aud_general_theater` × 国 6 通り（未指定を含む）/
60 人 / seed 1-4 / `ven_large_hall`（DV35・DV38 と同条件）。

#### Muscle/Mussel（cd 平均 0.4167、英語の同音異義）

| 国 | 理解率 | seed 間 sd | 表出率 |
| --- | --- | --- | --- |
| **日本** | **32.89%** | 1.50pp | 17.06% |
| 未指定 | 25.42% | 1.60pp | 16.09% |
| アメリカ | 22.45% | 1.21pp | 18.59% |
| 中国 | 22.31% | 1.09pp | 15.88% |
| インド | 22.04% | 1.16pp | 19.00% |
| **イギリス** | **21.94%** | 0.92pp | 14.12% |

順序: 日本 > 未指定 > アメリカ > 中国 > インド > イギリス。
最高−最低 **10.95pp（相対差 33.3%）**。
**日本 32.89% vs 英語圏（US/GB）平均 22.20% → +10.69pp**。

#### 比較対象

| 台本 | cd 平均 | 日本 | 英語圏平均 | 日本−英語圏 | 最高−最低（相対差） |
| --- | --- | --- | --- | --- | --- |
| Muscle/Mussel（en） | 0.4167 | 32.89% | 22.20% | **+10.69pp** | 10.95pp（**33.3%**） |
| 猫舌（ja） | 0.3062 | 42.62% | 33.72% | +8.89pp | 9.08pp（21.3%） |
| Self-Checkout（en） | 0.1000 | 38.06% | 35.46% | +2.60pp | 2.73pp（7.2%） |

### 評価: 予想どおりの逆転が起き、しかも既存の日本語台本より強い

1. **逆転は起きた。** 英語の同音異義に依存する台本で、**日本の観客が最も理解率が高く、
   イギリスが最も低い**。英語ネイティブが最も理解できるはずのネタで順序が完全に反転している。
2. **雑音ではない。** seed 間 sd は 0.92〜1.60pp に対し、日本と英語圏の差は 10.69pp。
   約 7〜9 sd に相当する。
3. **既存の日本語台本より逆転が強い。** 相対差 33.3% は猫舌（21.3%）を上回り、
   同梱台本中で最大である。cd を高くするほど「日本が有利になる」度合いが増す。
4. **機構は `subculture` 一本で説明できる。** 合成後の `subculture` は
   日本 0.850 / 未指定 0.400 / 中国 0.220 / アメリカ・イギリス 0.200 / インド 0.180 で、
   理解率の順序はこれと完全に一致する（未指定がちょうど中間に来ることが決定的）。
   Stage 3 の `knowledgeFit = 1 − culturalDependency × (1 − subculture)` は
   **どの文化への依存かを区別しない**ため、cd を上げると一律に「subculture が高い観客」が
   有利になる。台本が何語であるかはモデルに一切入っていない。

**したがってこれは DV35「残る制約」の実測的裏付けとして十分である。**
DV35 は「破綻しうる」と将来形で書いていたが、**実際に破綻することが確認された**。
現在の同梱台本では en 台本 3 本のうち 2 本（Self-Checkout / Helpful Waiter）が
cd=0.100 に抑えられているため実害が小さかっただけで、
**cd を素直に付けた英語台本を 1 本足すだけで逆転が表面化する**。

### 解消: `subculture` の意味を言語文脈で決める（modelVersion 0.6.0）

オーナー裁定により、**選択肢 2 の簡易版**（台本単位の言語で突き合わせる）を実装した。
`culturalDependency` をイベント単位で多次元化する案 1 は採らない（design_review R9）。

#### 変更点

`knowledgeProfile.subculture` の意味を
「日本語文脈への親しみ」→ **「その台本が前提とする言語文化への親しみ」** に一般化した。

- `RegionPreset` に `subcultureByLanguage: Partial<Record<string, DistributionDelta>>` を追加し、
  `knowledgeProfile.subculture` を `deltas` から**そちらへ移した**。
  「その言語文化への親しみ」は言語を指定しないと決まらない量なので、
  言語非依存の `deltas` に置いてあること自体が誤りだった、という整理である。
- `composeAudienceParams(type, region, scriptLanguage?)` が第 3 引数で言語を受け取り、
  subculture だけをその言語で引く。**他の差分（嗜好・表出・ジャンル）は言語非依存のまま**。
- `runSimulation` が `scriptLanguageOf(script)` を渡す。合成は 1 か所なので配線は 1 行。
- **Stage 3 の式は無変更**。言語の解決は観客生成の前に終わっているため、
  パイプラインは言語を知らなくてよい（1 run = 1 台本なので I10 も保たれる）。
- 観客 trait の構造は**増やしていない**（言語別の親しみ配列を持たせる案は採らない）。

言語タグの判定は `src/simulation/presets/scriptLanguage.ts` に集約し、
UI の言語出し分け（`features/setup/scriptPresetLocale.ts`）もこれを使う。
subculture を引くときと UI の出し分けで判定がずれないようにするため。

#### 値（`ja` 列は従来値を据え置き）

| 国 | `ja` | `en` |
| --- | --- | --- |
| rgn_jp | **+0.45 (sd×0.5)** | −0.20 (sd×0.6) |
| rgn_us | **−0.20 (sd×0.6)** | +0.45 (sd×0.5) |
| rgn_gb | **−0.20 (sd×0.6)** | +0.45 (sd×0.5) |
| rgn_cn | **−0.18 (sd×0.6)** | −0.15 (sd×0.6) |
| rgn_in | **−0.22 (sd×0.6)** | +0.25 (sd×0.6) |
| 未指定 (null) | 0 | 0 |

太字が従来値（無変更）。`sd×0.5` は「母語話者は個人差が小さい」の表現。
インドの `en` +0.25 と中国の `en` −0.15 は他の係数と同じく**恣意的初期値**であり、
実証的根拠はない（product_spec §7 の倫理注記の対象）。

未収録の言語（'fr' 等）と「言語を渡さない」場合は**差分なし**＝タイプ側の値のまま。
どの言語文化への親しみかを言えない以上、差分を当てる根拠がないためである。

#### 実測: 逆転の解消

> **注記（DV29、modelVersion 0.7.0）**: 以下の実測値は **modelVersion 0.6.0 以前**
> ——DV29 の「床」バグ下——で測ったものである。校正後の再測定は本節末尾に追記した。
> **逆転が解消しているという結論は校正後も成立する。**

`aud_general_theater` × 60 人 / seed 1-4 / `ven_large_hall`。

**Muscle/Mussel（cd 0.4167, en）**

| 国 | DV39 前 | DV39 後 |
| --- | --- | --- |
| アメリカ | 22.45% | **33.24%** |
| イギリス | 21.94%（最下位） | **32.94%** |
| インド | 22.04% | 29.86% |
| 未指定 | 25.42% | 25.42%（不変） |
| 中国 | 22.31% | 22.85% |
| 日本 | **32.89%（最上位）** | 22.13% |

順序は `日本 > 未指定 > 米 > 中 > 印 > 英` から
**`米 > 英 > 印 > 未指定 > 中 > 日本`** へ。
英語圏平均と日本の差は **−10.69pp → +10.96pp**（符号が反転）。

「未指定」が前後で完全に同値（25.42%）なのは、言語文脈を与えていないので
タイプ側の値がそのまま使われるためで、変更が subculture 経路にだけ効いていることの傍証になる。

**英語台本 3 本すべてで米英が上位**（cd が低いほど差は小さい）:

| 台本 | cd | 順序 |
| --- | --- | --- |
| Self-Checkout | 0.100 | 米 38.13% > 英 38.02% > 印 37.23% > 未指定 36.19% > 中 35.62% > 日 35.60% |
| Helpful Waiter | 0.100 | 米 42.60% > 英 42.52% > 印 41.87% > 未指定 40.73% > 中 40.27% > 日 40.04% |
| Muscle/Mussel | 0.417 | 米 33.24% > 英 32.94% > 印 29.86% > 未指定 25.42% > 中 22.85% > 日 22.13% |

#### 日本語台本の不変性

**ja 側の差分値を 1 つも変えていないため、日本語台本の結果は完全に不変**である。

| 台本 | 順序（DV39 後） |
| --- | --- |
| `scrp_rusuban_no_pro` | 日本 56.65% > 未指定 53.60% > 中国 52.54% > 英 52.52% > 米 52.48% > 印 52.42% |
| `scrp_nekojita` | 日本 42.62% > 未指定 35.95% > 中国 33.89% > 米 33.74% > 英 33.71% > 印 33.54% |
| `scrp_waiter` | 日本 50.60% > 未指定 48.17% > 中国 47.20% > 英 47.13% > 米 47.07% > 印 46.98% |
| `scrp_kinniku_tsu` | 日本 32.78% > 未指定 29.18% > 中国 27.88% > 米 27.79% > 印 27.69% > 英 27.26% |

`src/test/regionRegression.test.ts` の
「日本語台本の結果は DV39 の前後で反応列までビット一致する」で機械的に固定した。
旧式（`clamp01(mean + deltaMean)` / `sd × sdScale` を合成器を通さず独立に計算）と
現行（`subcultureByLanguage.ja` 経由）を **2 台本 × 8 タイプ × 5 国 = 80 通り**で
突き合わせ、合成後の分布パラメータと反応列（`laughed` / `amusement` / `understood`）が
完全一致することを表明している。

#### 校正後の再測定（DV29 実施後、modelVersion 0.7.0）

観客タイプ `aud_general_theater` × 60 人 / seed 1-4 / `ven_large_hall`。

英語台本 3 本すべてで**英語圏が日本を上回る**（cd が高いほど差が大きい）:

| 台本 | cd 平均 | 英語圏の最高 | 日本 | 差 |
| --- | --- | --- | --- | --- |
| `scrp_muscle_mussel` | 0.417 | 米 31.8% | 20.9% | **+10.88pp** |
| `scrp_self_checkout` | 0.100 | 米 37.3% | 33.8% | +3.52pp |
| `scrp_helpful_waiter` | 0.100 | 米 42.1% | 39.0% | +3.06pp |

`scrp_muscle_mussel` の理解率の順序は
**米 31.8% > 英 31.1% > 印 28.3% > 未指定 24.1% > 中 21.6% > 日 20.9%**。
DV39 実施前（床バグ下）の 米 32.0% > 英 31.4% > 印 28.5% > 中 21.7% > 日 21.0% と
実質同じで、**「未指定」がちょうど中間に来る**という機序の傍証もそのまま維持されている。

表出率でも `scrp_muscle_mussel` は **米 13.6% > 印 12.6% > 英 6.0% > 中 4.6% > 日 4.3%** と
日本が最下位になる。理解できないネタでは笑わない、という当然の帰結だが、
DV35 が日本語台本で確立した表出順序（IN > US > JP > CN > GB）とは異なる。
**表出順序は台本の言語に依存する**ことを明示しておく。

#### 残る限界

- **台本 1 本 = 1 言語文化**しか表現できない。1 本の中に日本語文脈と米国文脈が混ざる台本は
  表現できない。イベント単位のタグ付け（選択肢 1）が要る場合はそこで再検討する。
- **`culturalDependency` 自体は依然として単一スカラー**である。変わったのは
  「どの文化に対する依存か」を台本の言語で決めるようにした点だけで、
  「同じ台本内で参照する文化が複数ある」ケースは扱えない。
- `knowledgeProfile.wordSense` は言語依存にしていない。**現状どのステージからも読まれておらず**
  挙動に影響しないため（実測確認済み）。将来 wordSense を式に入れるなら同じ整理が要る。


---

## DV40: Culture Map の相対順位を国別差分に転用する（実験ブランチ）

Status: **実験中**（ブランチ `experiment/culture-map-region-deltas`。main 未マージ、modelVersion 据え置き 0.7.0）

Erin Meyer 『The Culture Map』の相対順位を `RegionPreset.cultureMapDeltas` として
国別差分に転用した。詳細な記録は 2 つの文書に分けてある。

- 出典・裏づけ強度・軸とフィールドの対応・採らなかった軸・GB のリスク:
  [`docs/culture_map_deltas.md`](culture_map_deltas.md)
- 段階 1〜4 の実測、事前予測との照合、総合評価とマージ判断の選択肢:
  [`evalArtifacts/culture_map_summary.md`](../evalArtifacts/culture_map_summary.md)

ここには **DV として残す価値のある 4 点**だけを書く。

### 1. 差分は「出所ごとの 2 層」で持ち、上書きする（加算しない）

`deltas`（DV34 の機械的初期値）と `cultureMapDeltas`（書籍の順位）を物理的に分け、
合成時は `DistributionDelta` の**プロパティ単位で上書き**する。
足すと「その国は表出的か」という同じ主張の二重計上になるため。

帰結として**実効変化は「Culture Map の値 − `deltas` の値」**になり、
指示値の順位と実効変化の順位が**逆転しうる**。実際に、
「US が最も表出的」という指示値が US を DV34 の勘より控えめに引き戻す方向に働き、
「GB は中間」という指示値が 5 国中最大の変化を生んだ。

> **2 層構造を採るなら、予測は指示値ではなく実効差分表の上で立てること。**
> 段階 2 で外した予測 2 件はこれを織り込めば実装前に修正できた。

### 2. `conformity` は現行モデルでは作用しない（**モデル側の未解決事項**）

`conformity` が効く経路は社会項の 2 項だけで、どちらも会場の笑い量に比例する。

```
localTerm  = neighborMeanIntensity × conformity × localWeight
globalTerm = sat(recentLaughterLevel) × conformity × socialPermissionToLaugh × globalWeight × intimacy
```

ところが**イベントが評価される tick では会場が必ず無音**である。表出には
`reactionDelay`（0.8 秒 + ジッタ）がかかるため笑いはイベントより後に始まり、
`durationBase` 1.5 秒で次のイベントまでに鳴り止む。実測では同梱 7 台本すべてで
**イベント開始 tick の `roomLaughterLevel` が 100% のケースで厳密に 0**
（全 tick 平均でも 0.00008〜0.00177）。

したがって `localTerm = globalTerm = 0` となり、`socialBoost` は `conformity` に
依存しない `trustTerm` だけになる。`conformity` 0.35〜0.65 の範囲では
**31,500 反応で表出の反転 0 件**、`laughProbability` の平均差 3.7e-7。
会場（大ホール 280 人・小箱 intimacy 0.9・深夜ライブ）を変えても同じ。

観測される `socialContagionContribution`（1.1〜4.1%）はすべて `trustTerm` 由来である。

**これは Culture Map とは独立した問題**で、伝播設計そのものの話である。
`src/test/cultureMapDeltas.test.ts` に回帰テストとして固定してあり、
タイミングを直せばテストが落ちて気づける。**オーナー判断事項。**

### 3. `offense` の主経路は `aggression` ではなく `embarrassment`

```
offense = F.aggression    × T.offenseSensitivity × (1 − T.humorPreferences.aggression)
        + F.embarrassment × T.offenseSensitivity × embarrassWeight
```

`offenseSensitivity` は**両項に掛かる**。同梱 7 台本の `aggression` は平均 0.000〜0.138
と低く、`embarrassment`（0.042〜0.250）のほうが一貫して大きい。
このため「攻撃性の高い台本で効く」という直感は外れ、実際に最も動いたのは
気まずさの高い台本だった。`aggression` が 0.003 の Muscle/Mussel でも
JP の `offenseRate` が +0.83pp 動いており、`embarrassment` 経路でしか説明できない。

### 4. 国別順序が変わった（modelVersion 0.8.0 が前提）

DV35 の `IN > US > JP > CN > GB` は `IN > US > GB > CN > JP` になった
（JP と GB が両端で入れ替わり）。実質的に**段階 2（`expressiveness` / `inhibition`）だけで
決まっている** — DV29 で `wInhib` 2.67 / `wExpress` 1.33 と素質項の重みを上げた直後のため、
±0.15 の差分が log-odds を ±0.60 動かす。他の軸にこの規模の経路は無い。

旧・国別 5 種を保存したスロットは開き直すと結果が変わる（JP −7.2pp / GB +6.4pp）。
product_spec.md §4 の再現性は modelVersion に紐づくため、
**main へマージする場合は `MODEL_VERSION` の引き上げが必須**。
崩れ幅は `src/test/migrateConfig.test.ts` に golden として固定済み。

### 副作用: 退化セルが 2 つ増えた

JP × Muscle/Mussel（段階 2）と JP × 筋肉痛（段階 3）が `laughDensity` 0.0000 /
`timeToFirstLaugh` 全 run null になった（表出そのものは 2〜3% 残る）。
筋肉痛は DV29 で既に台本側の `featureVector` 見直し待ちの台本であり、
今回の退化はその素の弱さに JP の offense 増が乗って顕在化したもの。

---

## DV41: Culture Map 反映で見えた構造的懸念（将来課題として保留）

Status: **保留（将来課題）**（modelVersion 0.8.0 でマージ済み。対処は本作業のスコープ外）

DV40 の作業中に見つかった、**Culture Map 反映そのものではなく 2 層方式という設計から
生じる**懸念を 3 点記録する。いずれも**対処せずマージした**。オーナー判断による。

### 1. 上書き規則の非対称性

`cultureMapDeltas` は `deltas` を**上書きする**ので、実効変化は
**「Culture Map の値 − `deltas` の値」**になる。ここで `deltas` 側が
そのフィールドを持っているかどうかで扱いが非対称になる。

| `deltas` 側 | 実効変化 | 該当 |
| --- | --- | --- |
| 値を持つ | Culture Map 値との**差**（相殺が起きる） | `expressiveness` / `inhibition` / `offenseSensitivity` / `humorPreferences.aggression` の一部 |
| 値を持たない | Culture Map 値**そのまま**（相殺なし） | `conformity`（5 国とも）、JP の 4 フィールド |

**帰結として、指示値の順位と実効変化の順位が逆転しうる。**

| 国 | `expressiveness` 指示値 | `deltas` | 実効Δ | 指示値の順位 | 実効Δ の順位 |
| --- | --- | --- | --- | --- | --- |
| US | +0.15 | +0.20 | **−0.05** | 1 位（最も表出的） | **4 位（最小）** |
| GB | +0.05 | −0.10 | **+0.15** | 2 位 | **1 位（最大）** |
| CN | −0.05 | +0.05 | −0.10 | 3 位 | 3 位 |
| JP | −0.15 | なし | −0.15 | 4 位 | 1 位タイ |

「US は最も表出的」という指示が、モデル上では **US を DV34 の勘より控えめに引き戻す**
方向に働いた。段階 2・3 で外した事前予測 3 件はすべてこれが原因である。

> **運用上の教訓（すぐ使える）**: 2 層構造では**予測を指示値ではなく実効差分表の上で立てる**。
> 段階 3 では実装前に実効差分表を出したため「GB は動かない」を事前に言い当てられた。

### 2. 実効変化の大きさが、根拠の強さと**逆相関しうる**

1 の帰結として、`deltas`（勘で置いた値）と Culture Map（順位由来の値）の
**食い違いが大きいほど実効変化が大きくなる**。ところが:

- `deltas` は DV34 で「その国らしさ」を勘で置いたもの
- **裏づけの薄い国ほど、その勘が実際とずれている可能性が高い**
- ⇒ **裏づけの薄い国ほど大きく動く**という相関が生じうる

実測がこの相関の実例になっている。GB は 4 軸すべてで裏づけ強度が
**—（オーナー提示・一次資料未確認）**でありながら（`docs/culture_map_deltas.md` §1）、
段階 2 で **5 国中最大の +4.42pp**（表出率で最下位 → 3 位）を記録した。

**これは GB という国に固有の性質ではない。** 段階 3 では GB の `offenseSensitivity` が
`deltas` 側と偶然一致して実効変化がゼロになり、その段階で最も動いたのは JP だった。
問題は「弱い根拠 → 大きな変化」という**写像が存在しうる**ことであって、
GB が特別なわけではない。

### 3. GB の過大な動きは sigmoid の急峻さではなく**上書きの帰結**である

作業中に「GB は中間値（±0.05）なのに sigmoid の急峻領域に入って過剰反応したのではないか」
という見立てが出たが、**実測はこれを支持しない**。記録として残す。

- GB の**実効**Δ は ±0.05 ではなく **±0.15**（JP と並ぶ 5 国中最大）。
  中間値が増幅されたのではなく、最初から最大の入力だった
- GB の表出率は 8〜12% の帯にあり、sigmoid が最も急峻な p = 0.5 からは遠い
- 観測 Δlogit は理論値の **84%**（`expressiveness` / `inhibition` の重みから計算した
  ±0.600 に対し +0.503）。**過剰反応どころか下振れ**しており、
  社会項の帰還と `clamp01` による目減りで説明がつく

つまり増幅装置は sigmoid ではなく**上書き規則そのもの**である。対処するなら
1・2 と同じ場所（層の合成規則）を触ることになる。

### 対処: すべて将来課題として保留

| 案 | 内容 | 影響 |
| --- | --- | --- |
| (a) 現状維持 | 2 層 + 上書きのまま | **採用**。可逆性は保たれている（`cultureMapDeltas` の削除で撤回できる） |
| (b) `deltas` 側の該当フィールドを削除 | 指示値＝実効値にする | DV34 の連続性テスト（旧・絶対値プリセットの再現）の前提を全面的に書き直す必要がある |
| (c) 加算方式に変える | 二重計上になる | 採らない（DV40 §1） |

同じく**将来課題として保留**にした事項:

- **伝播タイミング** — イベント評価時に会場が必ず無音で、`conformity` が沈黙している（DV40 §2）
- **JP × 高 cd 台本の退化** — JP × Muscle/Mussel と JP × 筋肉痛 が
  `timeToFirstLaugh` 全 run null（DV40 の副作用節）
- **GB の一次資料** — 有料の Country Mapping Tool を使わない方針のため未確認のまま

いずれも Culture Map 反映のスコープ外である。

---

## DV42: M-1 の実際の笑いに合わせた再校正（modelVersion 0.9.0）

Status: **実施**（ブランチ `calibrate/m1-qf-recalibration`。既定係数の結果は不変）

### 事象

M-1 2026 の音声から機械判定（YAMNet）した笑いと照合したところ（照合は M-1 側リポジトリ
`outputs/m1_2026_cas_check_20261129`）、0.8.0 は演目の中で笑いのある文を上に並べる力
（ネタ内の文 AUC）が **0.47**（でたらめ 0.5 以下）だった。文の字数だけでも 0.64〜0.69。
外れ方に 4 つの向きがあった。

1. **長さ・認知負荷の向きが逆**: CAS は cognitiveLoad を理解の負荷としてだけ扱い、長い文ほど
   笑いにくい。実データは長い文ほど笑う（短い 2 割 4% → 長い 2 割 21%、準々決勝）。
2. **始まりからの下がり**: CAS は最初の 1 割が最も高く、あとは平ら。実データは尻上がり
   （最初 2% → 後半 13〜17%）。原因は `socialPermissionToLaugh` が初期値 0.35 から
   表出者比率（数%）へ下がり続けること（中立の入力で、この量を一定にすると下がりがほぼ消える）。
3. **笑いのあとの笑いが弱い**: 直前の文が笑ったときの次の文の笑いやすさ。実データは約 2 倍、
   CAS は 1.05 倍。
4. **おかしみの急なしきい**: 不調和・意外さが 0.6〜0.8 ないと amusement が表出に届かず、
   どの文でも「おかしい」と感じた観客がほぼ 0 だった。

### 式の変更（新しい係数はすべて既定値で 0.8.0 と同じ）

| 係数（既定） | 式 | 対象 |
| --- | --- | --- |
| `amu.elaborationWeight`（0） | core += w × F.cognitiveLoad（作り込み項） | 1 |
| `venue.permissionFloorShare`（0） | socialPermission の目標 = max(表出者比率, share × baselineWarmth) | 2 |
| `expr.warmupGain`（0）/ `expr.warmupRate`（3） | logit += g × (1 − e^(−r p)) / (1 − e^(−r))、p = 開始時刻 / 台本の長さ | 2 |
| `amu.coreGain`（1） | amusement = coreGain × (core + relief) × … | 4 |

3 には新しい式を足さず、既存の laughterReadiness 系（`state.readinessBoost` /
`expr.wReadiness` / `state.readinessHalfLife`）を合わせる対象にした。
台本の進み p は engine が `event.startTime / script.durationSeconds` で渡す
（`ReactionContext.progress`、省略時 0）。旧保存設定との互換のため、スキーマ上は 4 つとも任意。

### M-1 で合わせた係数（`src/simulation/models/coefficientsM1.ts` の `m1QfCoefficients`）

既定係数は M-1 だけで変えない（DV29 / DV35 / DV38〜DV41 の傾向が崩れるため）。
別のセットとして持つ。

- 合わせ方: 準々決勝 67 演目だけ。格子の座標探索、目的はネタ内の文 AUC。
  手順は係数を合わせる前に固定した（M-1 側 `outputs/m1_2026_cas_recal_20261129/PROTOCOL.md`）。
- 結果の値: `expr.bias` 3.0 → **2.0**、`amu.elaborationWeight` **0.8**、`comp.loadWeight`
  0.35 → **0**、`expr.warmupGain` **1.0**、`expr.warmupRate` **6**、
  `venue.permissionFloorShare` **1**（固定）。`amu.coreGain` と readiness 系は既定のまま
  （格子のどの値も良くならなかった）。
- 最初の格子では `bias` 2.0、`elaborationWeight` 0.8、`warmupRate` 6 が端だった。格子を広げて
  （`bias` 1 / 1.5、`elaborationWeight` 1.2〜3.2、`warmupRate` 9〜20）この値から探し直すと、
  どれも動かなかった（外へ動かすと準々決勝の AUC が 0.6386 から下がる）。値は端ではなく山の上
  （M-1 側 `outputs/m1_2026_cas_recal_wide_20261129/REPORT.md`）。
  - 0.8.0 の値から広い格子で探し直すと、`bias` が先に 1.0 へ下がって笑った割合の条件（0.40）を
    使い切り、温まりが入らない所で止まった（テスト 0.586）。1 つずつ動かす探索の弱点として記録する。

| ネタ内の文 AUC | 準々決勝（合わせた側） | 1・3 回戦 dev 307 演目（テスト） |
| --- | --- | --- |
| 0.8.0 | 0.474 | 0.475 |
| **0.9.0 + m1QfCoefficients** | **0.634** | **0.653** |
| 同・中立の入力（中身なし） | 0.607 | 0.618 |
| 文の字数だけ | 0.686 | 0.642 |
| 演目の中の位置だけ | 0.631 | 0.632 |

テストで 0.8.0 との差は +0.179（95% 区間 +0.161〜+0.197）。字数だけとの差は +0.012
（−0.011〜+0.035）で、差があるとは言えない。

### 直ったこと・直りきらないこと

- 2（下がり→温まり）: 位置ごとの笑いの割合が尻上がりになった（0.20 → 0.39）。
- 4（しきい）: 意外さの 5 区切りで、「おかしい」と感じた割合が 0.2% → 25% と段階的に
  変わるようになった（0.8.0 はすべて 0.0%）。
- 1（長さ）: 「おかしい」と感じた割合は長い文ほど高くなった（4% → 16%）が、
  **表出（expressedLaughRate）は長さでほぼ平ら**（0.32 前後）で、実データの右上がりには
  まだ届かない。
- 3（笑いのあとの笑い）: 次の文の笑った割合の比は 1.05 → 1.20。readiness 系は既定のまま
  なので、強まった分は温まりと作り込み項によるもの。実データの約 2 倍には届かない。

### 注意

- 正解は機械判定で、人による確認はない。合わせた係数は「M-1 の機械判定の笑いに合う値」で、
  観客の心理の正しさを示すものではない。
- 4 つの直し方（式の形）は、テストの組を含む照合の結果を見て決めた。テストから独立なのは
  係数の値だけ。

## DV43: 文の種類で笑いの出方を変える（modelVersion 0.10.0）

### きっかけ

0.9.0（DV42）は M-1 のテストで、ネタ内の文 AUC が文の字数だけと同じくらい（0.653 対 0.642）
だった。残る一番大きなずれは、**種類（eventType）がおかしみに使われていないこと**だった。
0.9.0 までは、前振りの文もボケの文も同じ式で笑う。実データでは、ボケ・ツッコミの文は
前振り・受けの文の約 3.5 倍笑う。

### 式

- `amu.nonPunchGain`（既定 1）: 笑いどころでない種類（`NON_PUNCH_EVENT_TYPES` =
  setup / premise / exposition / silence / transition）の文で、おかしみに掛ける倍率。
  `pipeline/amusement.ts` の `roleFactor`。`evaluateReaction` が `event.eventType` を渡す。
- **既定 1 では 0.9.0 とまったく同じ**（係数ハッシュだけが変わる）。既定係数は変えない。
- M-1 用の値は別のセット `m1RoleCoefficients`（`coefficientsM1.ts`）。種類の付いていない
  台本では効かない。

### 合わせ方と値

M-1 側の手順（`outputs/m1_2026_cas_role_20261211/PROTOCOL.md`、合わせる前に固定）:
- 入力: 文の種類と強さに、保存済みの Claude の採点を使う（boke → joke、tsukkomi → tsukkomi、
  setup → setup、そのほか → premise。意外さ・不調和は Claude の点数の演目内順位）。
- 準々決勝 67 演目、seed 101/202、ネタ内の文 AUC、座標探索 2 周。
- 値: `amu.nonPunchGain` 0.5、`amu.elaborationWeight` 0.8 → 1.2、`expr.warmupRate` 6 → 12
  （格子の端。広げずに止めた）。ほかは 0.9.0 の M-1 値のまま。

| ネタ内の文 AUC（seed 5 つ） | 準々決勝（合わせた側） | 1・3 回戦 dev 307 演目（テスト） |
| --- | --- | --- |
| 0.9.0 + m1QfCoefficients（手元の特徴） | 0.633 | 0.653 |
| 0.10.0、入力だけ Claude の採点（倍率 1） | 0.639 | 0.655 |
| **0.10.0 + m1RoleCoefficients** | **0.686** | **0.680** |
| Claude の laugh 点数だけ（CAS を通さない） | 0.725 | 0.718 |
| 文の字数だけ | 0.686 | 0.642 |

テストで 0.9.0 との差は +0.027（95% 区間 +0.015〜+0.038）。上がった分はほぼ倍率と合わせ直しの分
（入力だけでは +0.002）。Claude の点数だけとの差は −0.037（−0.048〜−0.026）で、
**CAS は入力の点数より当たりを悪くしている**。

### 直りきらないこと

- ボケ・ツッコミの文の中だけで見ると、CAS の並びは当て推量と同じ（0.53）。実データは
  長い文ほど笑う（6% → 16%）のに、おかしみは長い文ほど下がる（理解の段階で長い文が削られる。
  M-1 側の入力ルールで、長い文ほど理解しやすさを下げているため）。
- 笑いどころでない文のおかしみは 0 になったが、温まりと周りの影響だけで 22% 笑う。中身によらない
  底上げが大きく、全体の笑いの割合（31%）も実データ（8〜11%）より高い。
- 笑いのあとの笑いの比は 1.27（実データ 2.1〜2.3）。

### 注意

- テストの組（1・3 回戦 dev）は 0.9.0 のテストでも使った。新しいテストの組はもうない。
- 当たりの多くは Claude の採点から来る。観客の心理の正しさを示すものではない。
- 正解は機械判定（YAMNet）で、人による確認はない。

## DV44: 理解の段階で入力の理解しやすさをどれだけ使うか（modelVersion 0.11.0、2026-12-12）

- **きっかけ**：0.10.0（DV43）の M-1 での確認で、ボケ・ツッコミの文の中だけで並べた AUC が 0.53（当て推量並み）だった。
  - 実際の笑いは長い文ほど多い（字数の四分位で 6.0 → 16.0%）。
  - CAS のおかしみは、長い文ほど少なかった。
  - 原因：M-1 の入力では長い文ほど `comprehensibility` を下げている（0.9 → 0.5）。理解の段階でその値が理解の成否と確かさに効き、おかしみのゲートを通して削っていた。
- **変更**：`comp.comprehensibilityWeight`（w、0〜1、省略可、既定 1）を追加した。
  - 理解の段階で、F.comprehensibility の代わりに c' = 1 − w × (1 − c) を使う。
  - 慣れの上乗せ項 `exposureBonus × comedyExposure × (1 − c)` も c' で計算する。
  - **既定 1 で 0.10.0 と同じ**。既定係数での結果は変わらず、係数ハッシュだけが変わる。
- **合わせ方**：0.10.0 と同じ（M-1 準々決勝 67演目、seed 101/202、ネタ内の文 AUC、座標探索 2周）。
  - 手順は合わせる前に固定した（M-1 側 `outputs/m1_2026_cas_len_20261212/PROTOCOL.md`）。
  - 結果：w = 0、`amu.nonPunchGain` 0.3、`amu.elaborationWeight` 0.8、`expr.warmupGain` 0.5、`expr.warmupRate` 6（`m1LengthCoefficients`）。
  - 準々決勝の AUC は 0.693 → 0.747。
- **テスト（M-1 1・3回戦 dev 307演目、seed 5つ）**：
  | | 全部の文 | ボケ・ツッコミ内 |
  |---|---|---|
  | 0.10.0 | 0.680 | 0.526 |
  | 0.11.0 | **0.734** | **0.651** |
  | Claude の点数だけ | 0.718 | 0.623 |
  | 字数だけ | 0.642 | 0.623 |
  - 字数の四分位ごとの笑いは、長いほど上がるようになった（36 → 44%）。
- **直っていないこと**：
  - 平均の笑った割合が 28%（実際 8〜11%）。`expr.bias` = 4 で量を合わせると、準々決勝の AUC が 0.025 下がるので採らなかった。
  - 笑いのあとの笑いの比が 1.35（実際 2.3）。
  - 4つの係数が格子の端で止まっている。
- **注意**：
  - テストの組（dev）は3回目の使用。
  - 正解は YAMNet の機械判定。
  - w = 0 は M-1 の笑いに合う動かし方で、観客の理解を確かめたものではない。

## DV45: 文ごとに「笑いが起きたか」を判定する線（modelVersion 0.12.0、2026-12-12）

- **きっかけ**：0.11.0（DV44）の「平均の笑った割合 28%」と、M-1 の実際の「笑いのあった文の割合」（準々決勝 10.9%、1・3回戦 7.6%）は、意味の違う量だった。
  - 実際の正解は「その文で聞き取れる笑いが起きたか」。CAS の 28% は「観客のうち笑った人の割合」の平均。
  - 既存の `metric.laughThresholdFraction` は、時間の刻みごとの会場の判定で、文ごとの判定ではない。
- **変更**：`metric.eventLaughThreshold`（0〜1、省略可、既定は未設定）を追加した。
  - 文の `expressedLaughRate` がこの値を**超えたら** `EventMetrics.eventLaughed = true`。観客 0 人なら null。
  - 未設定なら `eventLaughed` は出ない。メトリクス専用で、シミュレーションの動きには使わない。
  - **既定係数での結果は変わらない**（係数ハッシュだけが変わる）。
  - 結果の CSV（eventMetricsCsv）は、線を使った実行だけ末尾に `eventLaughed`（1/0）列を足す。既定の実行は 9 列のまま。
  - 結果画面のイベント表には出さない（割合ではない判定のため）。
- **線の決め方**：M-1 準々決勝 67演目で、0.11.0（`m1LengthCoefficients`）の文ごとの笑った人の割合の分位点を、実際の割合 10.9% に合わせた。
  - 手順は合わせる前に固定した（M-1 側 `outputs/m1_2026_cas_amount_20261212/PROTOCOL.md`）。手順では seed 5つの平均に対して決め、0.45 だった。
  - CAS は1回ずつ実行するので、入れたあと1回の実行の割合に対して決め直した（M-1 側 `outputs/m1_2026_cas_laughline_20261212`、あとから決めた変更）。
    - 0.45 のままだと、1回の実行では準々決勝で 12.7%（ばらつきで線を超える文が増える）。
    - **0.46**（観客 180人なら 83人以上）で 11.1%（seed ごとに 10.2〜13.2%）。これを `m1LaughLineCoefficients`（`M1_LAUGH_LINE`）に入れた。
    - 決め直しに使ったのは準々決勝だけで、1・3回戦は使っていない。
- **確認（準々決勝の 5分割交差検証、M-1 側 REPORT.md）**：
  - 線（seed 平均に対して）は組ごとに 0.43〜0.48。測る組で、笑いのあった文の割合は 10.3%（実際 10.9%）。
  - ボケ・ツッコミの文の長さごとの割合：実際 8.4 → 10.0 → 15.4 → 24.4%、線の判定 8.6 → 14.0 → 20.6 → 25.6%。
  - 並べる力は 0.11.0 と同じ（線は順位を変えない）。
- **合わないこと**：
  - 前振り・挨拶ほかの文は線に届かず 0%（実際 6.0% / 3.6%）。
  - 笑いのあとの笑いは 3.4 倍で、実際の 2.1 倍より強く固まる。
  - 1・3回戦では 12.6%（実際 7.6%）。量の線は会場で変わり、CAS の入力には会場ごとの違いがない。
  - 1・3回戦では、1回の実行で 0.46 の線でも 12.2%（実際 7.6%）。
  - 観客の人数が少ないと割合の刻みが粗くなる（合わせたのは 180人）。
- **注意**：
  - 正解は YAMNet の機械判定。人による確認はしていない。
  - 1・3回戦 dev は4回目の使用。
  - 量を係数で合わせる案（`expr.bias` 3.5 ほか）は、種類ごとの割合が合う代わりに並べる力が 0.010 下がったので入れていない。

## DV46: 群衆エンジン（modelVersion 1.0.0）

> 番号：別ブランチで DV44 として書いたものを、0.12.0（DV45）の上に載せ直したときに DV46 へ付け替えた。群衆エンジンは 0.11.0・0.12.0 の係数セットとは別の係数セット（`m1CrowdCoefficients`）で、互いの値は使わない。

### きっかけ

0.10.0（DV43）でも、M-1 のテストでは Claude の点数だけで並べた場合を下回った（0.680 対 0.717）。
しかも、ボケの中では長い文ほどおかしみが下がる向きが直らなかった。M-1 のデータで確かめられた
観客の性質は、次の4つだけだった。
1. 文の種類
2. 中身の強さ
3. 長さ（長いボケほど笑う）
4. 時計の時間での温まり

これに演目ごとの差が乗る。理解・知識・疲労・慣れ・天丼の期待・文をまたぐつられ笑いは、効かないか、
部屋単位のデータでは決められなかった（前の文で笑ったかどうかは、中身・長さ・時間をそろえると
ボケの笑いをほぼ変えない。OR 1.01〜1.07）。そこで、観客を「反応の閾値が一人ずつ違う人の集まり」
として扱うエンジンを、従来の 8 段階と並べて足した。

### 式（`src/simulation/crowd/`）

```
η_j = b0 + w·x_j(型) + roomOffset          x_j は features.ts（型ごとに 9 / 8 / 6 個）
u   ~ N(0, actSd²)                          演目ごとの差（1 回の実行で 1 回）
ε_j ~ Logistic(0, 1)                        その文の、全員に共通のゆらぎ
F_j = expit(spread·(η_j + u + ε_j) + logit(detectFraction))   笑う人の割合
観客 i は q_i < F_j のとき笑う               q_i = expressiveness − inhibition の順位による分位
```

- 部屋の笑いが検出される（F_j ≥ d）⇔ η_j + u + ε_j ≥ 0。したがって P(検出 | u) = expit(η_j + u)
  で、部屋単位のロジスティック回帰と同じ式になる。
- `spread` と `detectFraction` は部屋単位のデータでは決まらない仮置き（κ = 1、d = 0.1）。
- 入力の型（`crowd.inputMode`）は次の3つ。3つの係数はすべて持っているので、型を切り替えるだけで使える。
  - `text`：台本の文字だけ。ツッコミ語、次の文のツッコミ語、天丼の代わり（Intl.Segmenter で、
    20 秒より前に出た漢字・カタカナ語）、繰り返し、長さ、温まり、最後の 2 文。
  - `marks`：eventType（joke / callback / reveal / escalation / actOut をボケ、tsukkomi をツッコミとみなす）、
    長さ、温まり、天丼の代わり、繰り返し。
  - `claude`：`ScriptEvent.claude`（role と laugh 0–10）。laugh は台本内の分位にして使う。
    採点は `scripts/scoreWithClaude.mts`（M-1 の係数を推定したときと同じプロンプト・モデル・effort）で付ける。
- エンジンへの組み込み：
  - `coeff.crowd` があるときだけ、`engine.ts` が各人の「笑うかどうか・確率・強さ・長さ・理由」を
    群衆の判定で置き換える（`applyCrowdDecision`）。笑わなかった理由は 'understoodNotAmused' に寄せる。
  - 理解やおかしみの記録・状態更新は、従来の段階がそのまま走る。乱数は新しいストリーム `crowd` を使い、
    従来のストリームの消費は変えない。
  - `crowd` の無い係数セット（既定を含む）では、何も変わらない。
- 1 回の実行は、文ごとの共通のゆらぎがあるので大きくばらつく。並べ替えや比較には、実行をまたいだ
  期待値 `crowdExpectedDetection`（u を 64 点で積分）を使う。

### 推定と値（M-1 側 `outputs/m1_2026_cas_crowd_20261212/PROTOCOL.md`、推定前に固定）

- 準々決勝 67 演目の全文に、ロジスティック回帰（C = 1e4）を当てはめた。特徴は TS が書き出したもので、
  時間は文字数から推定した（6.51 字/秒）。
- actSd は、演目ごとの笑いの割合のばらつきに合わせた（3つの型とも 0.6）。tauSeconds = 60 は固定。
- 値は `M1_CROWD_FIT` / `m1CrowdCoefficients(mode)`（`coefficientsM1.ts`）。TS と Python の η の差は
  最大 2.5e-10。

| ネタ内の文 AUC | 1・3 回戦 dev | 準々決勝（5 分割交差検証） |
| --- | --- | --- |
| text（期待値） | 0.689 | 0.734 |
| marks（期待値） | 0.721 | 0.751 |
| claude（期待値） | 0.733 | 0.755 |
| claude（5 seed の平均、事前に決めた判定） | 0.658 | — |
| CAS 0.10.0 | 0.680 | — |
| Claude の laugh 点数だけ | 0.717 | 0.725 |
| 文の字数だけ | 0.642 | — |

- 事前に決めた判定（5 seed の平均）では、3つの型とも 0.10.0 を下回った。
  - 1 回の実行のばらつきが大きく、5 回では平均しきれないためで、事前の判定の設計の誤りだった（claude の型で seed 1・5・10・20・40 個の AUC は 0.588・0.637・0.659・0.676・0.698、期待値は 0.733）。
- 期待値での比較は事後に足したもの。
  - claude と marks は 0.10.0 を上回った（+0.053 [+0.039, +0.066]、+0.040 [+0.025, +0.055]）。
  - text は差がはっきりしなかった（+0.008 [−0.010, +0.026]）。
  - claude は Claude の点数だけも上回った（+0.016 [+0.009, +0.022]）。

### 直りきらないこと

- 平均の笑いの割合が高い：dev の実際は 7.6% で、CAS は 13%（5 seed）、期待値は 10〜11%。
  - 係数は準々決勝で推定したが、1 回戦は準々決勝より冷えている。`roomOffset` は推定していない。
- 最初の笑いが早い：実際は 47 秒で、CAS は 23〜29 秒。M-1 の出だしの遅さが足りない。
- 笑いのあとの笑いが足りない：実際は 2.3 倍で、CAS は 1.5〜1.7 倍。
- 同じ seed では、演目の差 u と文ごとのゆらぎが、どの台本でも同じ値になる（共通乱数）。
  - 台本どうしを比べるには公平。ただし、少ない seed で多くの台本を平均すると、全体の水準が偏る。

### 注意

- dev はこれまでのテストと試算で5回見ている。数字は楽観的。
- marks の型は、Claude の役割を書き手の印の代わりに使って推定した。書き手が付けた印での精度は分からない。
- 正解は機械判定（YAMNet）で、人による確認はない。相関であって、温まりが笑いを起こすとは言えない。

### DV46 追記：画面での選択（2026-12-12）

- Setup の「実行条件」に「観客モデル」を追加した。選べるのは、従来の 8 段階と、群衆モデルの text / marks / claude の 4 つ。
  - 選んだ値は `coefficientsOverride.crowd`（`M1_CROWD_FIT` に inputMode を付けたもの）として持つ。設定ファイルの保存・読み込み、Monte Carlo 画面もそのまま同じ係数を使う。
  - 従来に戻すと crowd を外し、他の上書きが無ければ `coefficientsOverride` ごと消える。
  - claude を選び、採点の無い文があるときは件数を注意として出す。採点はこの画面では付けない（`scripts/scoreWithClaude.mts`）。
- Results のイベント表に、群衆モデルのときだけ「笑いの見込み」列（`crowdExpectedDetection`、小数 1 桁の %）を出す。1 回の実行は文ごとの共通のゆらぎで大きくばらつくので、文の並べ替えにはこちらを使う。

## DV47: 群衆エンジンの演目の差を重みと一緒に推定し直し、M-1 の回ごとの量と演目の差を選べるようにする（modelVersion 1.1.0、2026-12-14）

> 番号：別ブランチ（calibrate/m1-laugh-line、未 push）に、0.12.0 系の回ごとの判定線を「DV46」として書いたコミット（2ab39b1）がある。main の DV46 は群衆エンジンなので、こちらは DV47 とした。

### きっかけ

M-1 側で客席のモデル（部屋の「冷えている／温まっている」の状態）を事前の判定つきで試した（`outputs/m1_2026_room_model_20261214/`）。
結果は不合格で、状態を足しても 1.0.0 の外れは直らなかった。かわりに、外れの理由が分かった。

- 最初の笑いが早い（実際 47 秒、1.0.0 は 23〜29 秒）のと、笑いのあとの笑いが足りない（実際 2.3 倍、1.0.0 は 1.5 倍）のは、次の2つから来ていた。
  1. 重みを演目の差 u なしで推定し、あとから actSd = 0.6 を足していた。u を足すと、文ごとの確率がならされて、温まりと中身の効きが薄まる。claude の型の温まりの重みは、u と一緒に推定すると 0.72 から 1.44 になる。
  2. 1・3 回戦は準々決勝より笑いが少なく（7.6% 対 10.9%）、演目ごとの出来のばらつきが大きい。

### 変えたこと

- `M1_CROWD_FIT`：3 つの型とも、重みと actSd を準々決勝 67 演目で一緒に最尤推定した値に置き換えた。u を積分した周辺尤度で、ガウス・エルミート 30 点。
  - actSd：text 0.85、marks 0.86、claude 0.80。
  - 準々決勝の対数尤度：text −1882.4 → −1872.4、marks −1849.1 → −1838.0、claude −1838.8 → −1830.6。
- `crowd.modes[型].roomOffset`（任意、既定 0）を足した。η = b0 + w·x + roomOffset(型) + roomOffset。
  - 全体の `roomOffset`（手で下げる用）はそのまま残した。
  - roomOffset の無い 1.0.0 の形の係数も、そのまま読める。
- `M1_CROWD_ROUNDS` / `m1CrowdFitFor(round, mode)` / `m1CrowdCoefficients(mode, round)`：重みを固定して、1・3 回戦ごとに roomOffset と actSd を最尤推定した。

| 回 | text | marks | claude |
|---|---|---|---|
| 準々決勝 | 0 / 0.85 | 0 / 0.86 | 0 / 0.80 |
| 3 回戦 | −0.37 / 0.97 | −0.40 / 0.97 | −0.39 / 0.92 |
| 1 回戦 | −0.40 / 1.05 | −0.50 / 1.03 | −0.53 / 1.01 |

（左が roomOffset、右が actSd）

- 画面：観客モデルで群衆モデルを選ぶと、「会場の回（M-1）」として準々決勝・3 回戦・1 回戦を選べる。既定は準々決勝。
  - 型を切り替えても回の値は保つ。
  - 手で値を変えたときは「手で変えた値」と表示する。
- `crowd` の無い係数セット（既定）の結果は変わらない。

### 確かめたこと（事後）

- ネタ内の文の AUC（1・3 回戦、期待値）：text 0.689 → 0.694（+0.005 [+0.003, +0.008]）、marks 0.721 → 0.724、claude 0.733 → 0.735（+0.002 [0.000, +0.004]）。並べる力はほぼ変わらない。
- 形（python で 200 回、claude の型、実際 / 1.0.0 / 1.1.0）：

| 形 | 回 | 実際 | 1.0.0 | 1.1.0 |
|---|---|---|---|---|
| 最初の笑い | 1 回戦 | 37.9 s | 26.9 × | 41.9 ✓ |
| | 3 回戦 | 58.0 s | 31.6 × | 49.7 × |
| | 準々決勝 | 45.8 s | 31.2 × | 41.7 ✓ |
| 笑いのあとの笑い | 1 回戦 | 2.16 | 1.55 × | 2.37 ✓ |
| | 3 回戦 | 2.36 | 1.52 × | 2.11 ✓ |
| | 準々決勝 | 2.11 | 1.51 × | 1.80 ✓ |
| 笑いの割合 | 1 回戦 | 6.7% | 10.7% × | 7.3% ✓ |
| | 3 回戦 | 8.3% | 11.7% × | 8.9% ✓ |

  （✓＝実際が 90% 区間の中）CAS 本体で動かした確認は M-1 側 `outputs/m1_2026_cas_round_sd_20261214/cas_check_shapes.csv`。

### 注意

- 1・3 回戦の値は、1・3 回戦を見て決めた事後の値。1・3 回戦はこれで 8 回目の使用で、検証データではない。
- 3 回戦の最初の笑いは、まだ早い（50 秒 対 58 秒）。
- 部屋の状態（冷→温）や、笑いが笑いを呼ぶ仕組みは入れていない。M-1 のデータでは、足しても良くならなかった。
- 演目の差 u は「演者の出来＋その日の客席」をまとめたもので、どちらなのかは分けられない。
- 正解は機械判定（YAMNet）で、人による確認はない。

## DV48: 旧エンジンと群衆エンジンの M-1 アンサンブル（試したが入れない）／画面の M-1 設定（modelVersion 1.2.0、2026-12-26）

> 2026-12-27：アンサンブルは CAS に入れないことにした（下の「取り下げ」）。1.2.0 に残るのは、後ろの「追記：画面の分かりにくさを直す」の変更だけ。
> 同日、群衆エンジン側を LightGBM の型にしたアンサンブルを 1.3.0 で入れた（DV49）。

### きっかけ

旧エンジン（8 段階、0.11.0 の M-1 係数）と群衆エンジン（1.1.0、claude の型）は、M-1 の 1・3 回戦で演目の中の文の当たり（AUC）がほぼ同じ（0.739 と 0.740）。
演目の中の文の並びの相関は .87 で、外し方が少しずつ違う。そこで、2 つを合わせて並べる力が上がるかを確かめた。

### 試したもの（いまの CAS にはない）

- 旧エンジンを `m1LengthCoefficients` で決まった 5 つの seed（101〜505）で回した文ごとの笑った割合と、群衆エンジンの `crowdExpectedDetection` を、台本の中の百分位（pandas の rank(pct=True)、silence を除く）にして半々で平均する。条件は M-1 の検証と同じ（一般の劇場客 × 日本、180 人、コンテスト予選の会場）。
- 一度は Results の欄（「M-1 アンサンブル」）として PR #7 に入れたが、取り下げた。コードは履歴（f3756e8）にある。

### 確かめたこと（事後）

CAS 本体を動かした値（M-1 側 `outputs/m1_2026_cas_ensemble_20261226/`）。旧エンジンの値は保存済みの 0.11.0 と完全に一致した。

| 群 | 演目 | 旧エンジン | 群衆エンジン | アンサンブル |
|---|---|---|---|---|
| 1・3 回戦（開発用） | 307 | 0.739 | 0.740 | 0.747 |
| 1 回戦 | 151 | 0.731 | 0.733 | 0.739 |
| 1 回戦 3 回戦以上に進んだ | 54 | 0.740 | 0.764 | 0.758 |
| 1 回戦 R2 止まり | 95 | 0.727 | 0.716 | 0.728 |
| 3 回戦 | 156 | 0.746 | 0.747 | 0.755 |
| 準々決勝（群衆エンジンを合わせた側） | 67 | 0.750 | 0.765 | 0.767 |

- 1・3 回戦全体で、旧エンジンより +0.008 [+0.003, +0.014]、群衆エンジンより +0.007 [+0.002, +0.012]。
- 1 つの台本（実時間）で動かしても、それぞれの入力で動かしても、ほぼ同じ（0.747 と 0.747）。

### 注意

- 1・3 回戦は 9 回目以上の使用で、検証データではない。アンサンブルを試すと決めたのも、1.0.0 の保存済みの値で同じ平均を見たあと。
- 上がり方は一様ではない。群衆エンジンが強い群（3 回戦以上に進んだ演目、準々決勝）では群衆エンジン単独とほぼ同じか少し下で、群衆エンジンが弱い群で上がる。
- 半々の重みは決め打ち。重みを推定した値を確かめる手つかずのデータがないので、推定はしていない。
- 順位なので、笑いの量は表さない。
- 旧エンジンも Claude の点を特徴として使っているので、上がった分の一部は Claude の点をもう一度効かせたことかもしれない。
- 正解は機械判定（YAMNet）で、人による確認はない。

### DV48 追記：取り下げ（2026-12-27）

M-1 関連の未使用 77 演目（2026 決勝 13・敗者復活戦 21・THE MANZAI 2026 43）で、結果を見る前に基準を決めて一度だけ確かめた（M-1 側 `outputs/m1_2026_cas_next_20261226/`、PROTOCOL.md・REPORT.md の試験 T1・T2）。
- 群衆エンジン単独 0.746、アンサンブル 0.745。差 −0.001 [−0.008, +0.006] で、旧エンジンを足した上積みは確かめられなかった。
- 当てる用途は群衆エンジンだけで足りるので、旧エンジンと新エンジンを両方まわすアンサンブルは入れない（ユーザーの判断）。
- Results の欄・`src/simulation/ensemble/m1Ensemble.ts`・テスト・辞書の文言を外した。シミュレーションの動きと既定の結果は変わらない。

### DV48 追記：画面の分かりにくさを直す（2026-12-26）

精度には関わらない変更。2 つのエンジンの文ごとの値は変わらない。
- 観客モデルに「従来の 8 段階：M-1 の係数」を足した。`m1LengthCoefficients`（0.11.0）に、回ごとの笑いの判定線を入れたもの。
  - 判定線：`M1_LAUGH_LINE_BY_ROUND`（準々決勝 0.46・3 回戦 0.475・1 回戦 0.48）と `m1LaughLineCoefficientsFor(round)`。もとは未 push のブランチ calibrate/m1-laugh-line（2ab39b1）にあった値で、M-1 側 `outputs/m1_2026_cas_venue_line_20261213`。
  - 「会場の回（M-1）」で回を選ぶと、判定線だけが変わる（笑いの量そのものは変わらない）。
  - これまで画面の「従来の 8 段階」は既定の係数で動いていて、M-1 に合わせた係数は研究用のスクリプトからしか使えなかった。既定はそのまま。
- 群衆モデルのとき、イベント別反応の表で、注意・つられ・混乱・不快を「—」にし、理由を書いた。群衆の判定は、笑わなかった人をみな「理解したが笑わない」に寄せ、つられを 0 にするので、これらは見かけの値だった。
- 群衆モデルの実行では、文ごとの `eventLaughed` を付ける（expressedLaughRate ≥ detectFraction。M-1 の検証のスクリプトと同じ判定）。判定線（eventLaughThreshold）があるときはそちらを使う。CSV にも出る。

### DV48 追記：足さなかったもの（2026-12-26）

M-1 側 `outputs/m1_2026_cas_next_20261226/`（数字を見る前に基準を固定）。準々決勝で推定し、1・3 回戦で確かめた。
- 温まるほど中身の差が縮む（warm × pLaugh）：重み −1.38 で向きは予想どおりだが、対数尤度 +1.42（基準 2）、1・3 回戦の AUC +0.0007 [−0.0007, +0.0022]。足さない。
- Claude の語単位の指さし（文の中の最大の強さ）：AUC −0.0004。文単位では Claude の文の点と重なる。足さない。
- 演目ごとの量（演目の平均の Claude の点・punch の文の割合）：1・3 回戦の演目ごとの量の順位は上がらない。足さない。
  - いまの群衆エンジンの、演目ごとの予想の量と実際の量の順位相関は、1・3 回戦で −0.14（r1 −0.19・r3 −0.08）で、当たっていない。

## DV49: M-1 アンサンブルを LightGBM の型で入れる（modelVersion 1.3.0、2026-12-27）

### きっかけ

DV48 のアンサンブル（旧エンジン＋群衆エンジンの Claude の型）は、77 演目の試験で群衆エンジン単独を上回らず、取り下げた。
そのあと、群衆エンジン側を LightGBM の型にすると上がったので、こちらを入れる（ユーザーの判断）。

M-1 側の台本チェックツール（`scripts/m1_script_check.py`）は、文字・位置・Claude の採点・文字の並びの点数から、語ごとの笑いの確率を LightGBM で出す。
この確率を群衆エンジンの文の強さ η に入れて、アンサンブルが上がるかを確かめた（M-1 側 `outputs/m1_2026_cas_lgbm_eta_20261227/`、手順は結果を見る前に固定）。

### 変えたこと

- `ScriptEvent.lgbm`（任意、0〜1）：ツールの `claude_tg`（Claude あり＋文字の並びの手がかり）の確率を、文に含まれる語から p_any = 1 − Π(1 − p) でまとめたもの。スキーマも 0〜1 で受け付ける。
- `src/simulation/crowd/lgbmLine.ts`：η = b0 + w1·logit(p) + w2·warm(t)（p は 1e-4〜1−1e-4 に切る）、期待値 E_u[expit(η + u)]。`lgbm` のない文は、その台本の logit の中央値で埋める。
  - 係数 `M1_LGBM_CROWD_FIT`：準々決勝 67 演目で、重みと actSd を一緒に最尤推定（1.1.0 と同じやり方）。b0 0.090、w1 0.943、w2 0.085、actSd 0.69。p は交差検証の予測（その組を学習に使わなかったモデルの値）。
- `src/simulation/ensemble/m1Ensemble.ts`・Results の「M-1 アンサンブル」の欄を、DV48（f3756e8）のものから戻した。
- `m1EnsembleScores`：8 割以上の文に `lgbm` があれば、群衆エンジン側を LightGBM の型にする（`m1EnsembleCrowdSource`）。なければ DV48 と同じ Claude の型。
- 画面：M-1 アンサンブルの欄に、どちらの型で計算したかと、`lgbm` のある文の数を出す。
- 画面の観客モデルとしては選べない（アンサンブルだけが使う）。シミュレーション（8 段階・群衆エンジン）の動きと既定の結果は変わらない。
- `lgbm` を付けるのは M-1 側の `scripts/m1_cas_from_check.py`（ツールの台本と Claude の採点から、CAS の台本 JSON を書き出す）。

### 確かめたこと

M-1 関連の 77 演目（2026 決勝 13・敗者復活戦 21・THE MANZAI 2026 43。12-27 の試験に続く 2 回目の使用）、演目の中の文の AUC。

| | 今（1.2.0） | LightGBM 版 | 差 [95% 区間] |
|---|---|---|---|
| 群衆エンジン単独 | 0.746 | 0.749 | +0.003 [−0.008, +0.014] |
| アンサンブル | 0.745 | 0.753 | +0.009 [+0.003, +0.014] |

- 群ごとのアンサンブルの差：決勝 −0.003、敗者復活戦 +0.010、THE MANZAI +0.011。
- 事後：新しいアンサンブル − LightGBM 単独（0.749）は +0.004 [−0.005, +0.014]。
- TypeScript の η は、M-1 側の Python の値と 77 演目の全文で一致（差の最大 6e-8、`scripts/m1_cas_lgbm_parity.mjs`）。

### 注意

- 77 演目は 2 回目の使用で、きれいな試験ではない。開発用（1・3 回戦、準々決勝）は何度も使っている。
- η の順位はほぼ LightGBM の順位なので、上がった分は CAS の仕組みより LightGBM の当たりによるもの。
- ツールの report の文は、ツール自身の区切り（句読点と話し手の交代でも切る）。M-1 で確かめたときは CAS の文（書き起こしの rule 文）に語を割り当てた。単位が少し違う。
- 文字の並びの点数には、書き起こしの区切りを通じた間接の手がかりが残りうる（M-1 側 12-14 の確認）。
- 正解は機械判定（YAMNet）で、人による確認はない。

---

## DV50: ブラウザの中で動く軽い LightGBM（modelVersion 1.4.0、2026-12-27）

### きっかけ

DV49 の LightGBM の型は、M-1 側のツールで前もって確率を付けた台本でしか使えなかった。公開サイトのサンプル台本にも確率はなく、サイトだけでは LightGBM の結果が出なかった。
ツールのモデル（`claude_tg`）は形態素解析の辞書（193 MB）と Claude の採点が要るので、ブラウザでは動かない。そこで、同じ 404 演目で、どちらも使わない軽い版を学習して載せた（ユーザーの判断）。

### 変えたこと

- `src/simulation/crowd/lightLgbm.ts`・`lightLgbmModel.json`（約 450 KB、圧縮後 約 160 KB）：台本の文字だけから、文の後に笑い声が検出される確率を出す。外部との通信はない。
  - 教師データ：M-1 2026 の 404 演目（準々決勝 67・1 回戦 170・3 回戦 167）の書き起こし 28,215 文。正解は、音声から機械判定した笑い（YAMNet）が付いた文 2,353。
  - 手がかり：位置、長さ、ツッコミ語・関西弁などの数、文末の助詞、前後の文、文字の並びの点数（1〜3 文字組をハッシュの箱に入れたロジスティック回帰）。
  - 木 400 本 × 種 3 つの平均。
- `m1EnsembleCrowdSource`：台本に確率（`lgbm`）が 8 割以上あればそれを、なければ Claude の採点が 8 割以上あれば Claude の型を、どちらもない日本語の台本なら `light` を使う。英語の台本などは今までどおり。
- 確率から η を作る式は DV49 と同じで、係数は準々決勝 67 演目の交差検証の確率で推定し直した（b0 1.070、w1 1.178、w2 −0.489、actSd 0.66）。
- 画面：M-1 アンサンブルの欄に、どの型で計算したかと、LightGBM の確率の列を出す。
- シミュレーション（8 段階・群衆エンジン）の動きと既定の結果は変わらない。

### 確かめたこと

演目の中の文の AUC（404 演目のうち笑いが 1 つ以上ある演目の平均。組で分けた 5 分割の交差検証）。

| | 全部 | 準々決勝 | 1 回戦 | 3 回戦 |
|---|---|---|---|---|
| 文の長さだけ | 0.657 | 0.690 | 0.647 | 0.651 |
| 軽い版 | 0.725 | 0.737 | 0.713 | 0.733 |
| ツールの LightGBM（Claude あり） | 0.750 | 0.767 | 0.739 | 0.753 |

- 軽い版 − 長さだけ：+0.069 [+0.056, +0.082]。軽い版 − ツール：−0.024 [−0.033, −0.015]。
- TypeScript の予測は、Python の予測と 28,215 文すべてで一致（差の最大 1e-16）。
- 台本が重みから読み取れないか：箱 1 つに平均 26 種類の 3 文字組が重なり、学習に使った演目の 3 文字組かどうかは見分けられなかった（AUC 0.499）。

手順と結果は M-1 側 `outputs/m1_2026_cas_light_lgbm_20261227/`（学習の前に固定した PLAN.md）、`scripts/m1_cas_light_lgbm.py`。

### 注意

- 新しい演目での確認はしていない。404 演目は、これまでの開発で何度も使っている。
- 学習は書き起こし（記号なし・自動認識の誤りあり）で、書かれた台本では確かめていない。文の切り方も違う（台本では「。！？」で切る）。
- 旧エンジンと合わせたアンサンブルの当たりは、採点のない台本では確かめていない。
- 確率は「笑い声が検出される見込み」で、面白さの点数ではない。正解は機械判定で、人による確認はない。
