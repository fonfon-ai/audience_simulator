/**
 * ModelCoefficients — CAS の全モデル係数を 1 つの名前付きオブジェクトに集約する
 * （docs/simulation_model.md §9、docs/product_spec.md 設計原則 5）。
 *
 * 規約:
 * - 係数の追加・変更時は必ず modelVersion を上げる（挙動が変われば minor 以上）
 * - 各係数には JSDoc で「意味・根拠・妥当域」を書く。実証的根拠のない値は
 *   「恣意的な初期値」と明記する
 * - 実行結果（SimulationResult）には使用した係数のハッシュと modelVersion を記録する
 * - Phase 3 の実測校正は本オブジェクトの差し替えとして実装する
 *
 * 本ファイルの数値は **すべて未検証の仮説であり、恣意的な初期値** である
 * （docs/simulation_model.md 冒頭、docs/design_review.md R9）。
 */

import type { CrowdCoefficients } from '../crowd/crowdModel'

/**
 * モデルのバージョン。係数・式の変更時に semver で更新する。
 * 履歴:
 * - 0.1.0: S2 初期値（simulation_model.md §9 のまま）
 * - 0.2.0: S5 で pipeline 実装に伴う係数追加（perc.backRowFactor /
 *   amu.gateBias / amu.noveltyWeight / expr.durationBase / expr.delayJitter。
 *   docs/deviations.md DV13）
 * - 0.3.0: S6 で Stage 7〜10・engine・演者フィードバック実装に伴う係数追加
 *   （soc / venue / state / performer の各追加フィールド。docs/deviations.md DV15）
 * - 0.3.1: S6 レビューで検出した comprehensionLoad 蓄積のバグ修正
 *   （`+ cognitiveLoad × 0.5` → `+ cognitiveLoad`。設計どおりに是正。挙動が
 *   変わるため patch を上げる。docs/deviations.md DV16）
 * - 0.3.2: S7 で metric.roomLaughThreshold を 0.15 → 0.02 に較正（会場笑い量の
 *   実測スケールに対し閾値が過大で ScriptMetrics が退化していた。メトリクス専用
 *   係数でシミュレーション動特性は不変。docs/deviations.md DV17）
 * - 0.4.0: S11 で ScriptMetrics の閾値定義を「平均表出強度」から「表出者比率
 *   （laughersFraction = 笑っている観客の割合）」へ変更し metric.laughThresholdFraction
 *   = 0.10 に較正（利用者に「観客の10%以上が笑っている状態」と直感的に説明できるように）。
 *   timeToFirstLaugh / laughDensity / sustainedLaughterDuration / longestDrySpell /
 *   maximumLaughPeak / pacingVariation / endingLift が比率ベースに。laughersFraction は
 *   従来 venueUpdate が使う内部量で、シミュレーション動特性は不変（メトリクス定義のみ変更）。
 *   docs/deviations.md DV17 追記）
 * - 0.5.0: 非表出理由 'offended' の判定に offense の絶対下限
 *   metric.offenseFloor = 0.05 を追加。従来は `offense > amusement` の相対比較だけで
 *   判定していたため、amusement がほぼ 0 のイベントで無視できる大きさの offense でも
 *   'offended' になり、offenseRate が「不快だった比率」ではなく「おかしみがゼロだった
 *   比率」を測っていた。乱数消費・laughed の判定は不変で、変わるのは
 *   noLaughReason / primaryReason / secondaryReasons と、それに由来する
 *   offenseRate のみ（docs/deviations.md DV37）。
 * - 0.6.0: `knowledgeProfile.subculture` の意味を「日本語文脈への親しみ」から
 *   「**その台本が前提とする言語文化への親しみ**」へ一般化。国別プリセットが
 *   台本の言語ごとの subculture 差分（`subcultureByLanguage`）を持つようになり、
 *   合成時に `metadata.language` で引く。式（Stage 3 の knowledgeFit）は不変。
 *   **日本語台本の結果は完全に不変**で、変わるのは英語台本 × 国の理解率のみ
 *   （英語の同音異義に依存する台本で「日本の観客が最も理解できる」逆転が
 *   実測されていた。docs/deviations.md DV39）。
 * - 0.7.0: 表出係数の校正（docs/deviations.md DV29）。amusement=0 でも表出確率が
 *   0.14〜0.26 残る「床」があり、**表出の 64% が台本の内容と無関係**だった状態を是正した。
 *   8 係数の同時決定:
 *     expr.gain 3.0→10.0 / expr.bias 1.4→3.0 /
 *     expr.wReadiness 0.3→1.0 / expr.wExpress 0.4→1.33 / expr.wInhib 0.8→2.67 /
 *     soc.contagionCeiling 0.35→0.105 /
 *     metric.amusedThreshold 0.35→0.25 / metric.laughThresholdFraction 0.10→0.06
 *   `gain` は amusement と socialBoost の両方に掛かるが素質項には掛からないため、
 *   gain だけを変えると社会項と素質項の相対的な効きが一緒に動いてしまう。
 *   後半 5 係数はいずれも「`gain × その項` の値を校正前と同じに保つ」規則から出る値で、
 *   アンチカスケード設計（DV: contagionCeiling）と素質による差を校正前の水準に保つためのもの。
 *   実測: silence イベントの表出率 15.0%→3.1%、自前 amusement 帰属率 35.9%→83.1%。
 *   国別傾向（DV35 / DV38 / DV39）はすべて維持され、床が消えたぶん鮮明になった。
 * - 0.8.0: 国別差分に Erin Meyer 『The Culture Map』の相対順位を転用した層
 *   （`RegionPreset.cultureMapDeltas`）を追加（docs/deviations.md DV40 / DV41、
 *   docs/culture_map_deltas.md）。既存の `deltas` とは別に持ち、合成時に
 *   `DistributionDelta` の**プロパティ単位で上書き**する（加算しない）。
 *   反映は日・米・英・中の 4 か国（インドは書籍側の対象外）で、
 *   `expressiveness` / `inhibition` / `offenseSensitivity` /
 *   `humorPreferences.aggression` / `conformity` の 5 フィールド。
 *   **係数（本ファイル）は 1 つも変えていない。**変わるのは国別プリセットの分布で、
 *   国を指定しない設定の結果は完全に不変。
 *   実測: 表出率の国別順序が `IN > US > JP > CN > GB` から
 *   `IN > US > GB > CN > JP` へ（JP と GB が両端で入れ替わり）。
 *   旧・国別 5 種を保存したスロットは開き直すと結果が変わるため
 *   （JP -7.2pp / GB +6.4pp）、**このバージョン引き上げが再現性の境界**になる。
 * - 0.9.0: M-1 の実際の笑いとの照合で見つかった 4 つのずれを直すための式と係数を追加
 *   （docs/deviations.md DV42）。`amu.coreGain`（しきいの緩和）/ `amu.elaborationWeight`
 *   （長さ・認知負荷の向き）/ `expr.warmupGain`・`expr.warmupRate`（温まり）/
 *   `venue.permissionFloorShare`（始まりからの下がりを止める）。
 *   **既定係数ではすべて 0.8.0 と同じ値**（coreGain=1, elaborationWeight=0, warmupGain=0,
 *   permissionFloorShare=0）
 *   なので、既定の結果は不変（係数ハッシュだけが変わる）。M-1 準々決勝で合わせた係数は
 *   別のセット `m1QfCoefficients`（coefficientsM1.ts）として持つ。
 * - 0.10.0: 文の種類で笑いの出方を変える `amu.nonPunchGain` を追加（docs/deviations.md DV43）。
 *   笑いどころでない種類（setup / premise / exposition / silence / transition）の
 *   おかしみに掛ける倍率。**既定 1 で 0.9.0 と同じ**なので、既定の結果は不変。
 *   M-1 で合わせた値は `m1RoleCoefficients`（coefficientsM1.ts）。
 * - 0.11.0: 理解の段階で入力の理解しやすさをどれだけ使うかの `comp.comprehensibilityWeight`
 *   を追加（docs/deviations.md DV44）。c' = 1 − w × (1 − c)。**既定 1 で 0.10.0 と同じ**なので、
 *   既定の結果は不変。M-1 で合わせた値は `m1LengthCoefficients`（coefficientsM1.ts）。
 * - 0.12.0: 文ごとに「笑いが起きたか」を判定する `metric.eventLaughThreshold` を追加
 *   （docs/deviations.md DV45）。文の expressedLaughRate がこの値を超えたら
 *   EventMetrics.eventLaughed = true。**既定では未設定**で、eventLaughed は出ない。
 *   メトリクス専用（シミュレーションの動きには使わない）なので、既定の結果は不変。
 *   M-1 で合わせた値は `m1LaughLineCoefficients`（coefficientsM1.ts）。
 * - 1.0.0: 群衆エンジン `crowd` を追加（docs/deviations.md DV46）。観客を「反応の閾値が
 *   一人ずつ違う人の集まり」として扱い、文の強さ（入力の型 text / marks / claude）＋温まり＋
 *   演目の差で笑いを決める。`crowd` が無い係数セットでは従来の 8 段階のまま（既定の結果は不変）。
 *   M-1 で推定した値は `m1CrowdCoefficients(mode)`（coefficientsM1.ts）。
 * - 1.1.0: 群衆エンジンの M-1 係数を、重みと演目の差 actSd を一緒に推定し直した（docs/deviations.md DV47）。
 *   型ごとの `crowd.modes[型].roomOffset`（任意、既定 0）を追加し、M-1 の回（準々決勝・3 回戦・1 回戦）ごとの
 *   量と演目の差を `M1_CROWD_ROUNDS` / `m1CrowdCoefficients(mode, round)` で選べるようにした。
 *   `crowd` が無い係数セットの結果は不変。
 * - 1.2.0: 観客モデル「従来の 8 段階：M-1 の係数」（`m1LaughLineCoefficientsFor(round)`、回ごとの判定線）と、
 *   群衆モデルの実行の文ごとの `eventLaughed` を追加（docs/deviations.md DV48）。既定の結果は不変。
 *   旧エンジンと群衆エンジンの M-1 アンサンブル（Claude の型）は試したが入れていない（同 DV48）。
 * - 1.3.0: M-1 アンサンブルを、群衆エンジン側を台本チェックツールの LightGBM の確率（`ScriptEvent.lgbm`、任意）から
 *   η を作る型にして入れた（docs/deviations.md DV49、`src/simulation/crowd/lgbmLine.ts`）。`lgbm` が 8 割以上の文に
 *   付いていない台本では Claude の型で計算する。シミュレーション（8 段階・群衆エンジン）の動きと既定の結果は不変。
 * - 1.4.0: M-1 アンサンブルに、ブラウザの中で動く軽い LightGBM（`src/simulation/crowd/lightLgbm.ts`、M-1 の 404 演目で
 *   学習）を足した（docs/deviations.md DV50）。`lgbm` も Claude の採点もない日本語の台本で使う。
 *   シミュレーション（8 段階・群衆エンジン）の動きと既定の結果は不変。
 */
export const MODEL_VERSION = 'cas-model-1.4.0'

/** 時間モデル（docs/simulation_model.md §1） */
export interface TimeCoefficients {
  /** 1 tick の秒数。MVP は 0.25 固定（docs/assumptions.md A1、判断点 D4） */
  tickSeconds: number
  /** 台本終了後に減衰を収めるための余韻秒数。恣意的な初期値 */
  afterglowSeconds: number
}

/** Stage 1: 注意（docs/simulation_model.md §3 Stage 1） */
export interface AttentionCoefficients {
  /** 会場の集中（collectiveAttention）に引っ張られる度合い。恣意的な初期値。妥当域 0〜1 */
  venuePull: number
  /** 疲労による注意低下の重み。恣意的な初期値。妥当域 0〜1 */
  fatiguePenalty: number
  /** 音量・動きなど顕著性による注意ボーナス。恣意的な初期値。妥当域 0〜0.5 */
  saliencyBonus: number
}

/** Stage 2: 知覚のシグモイド形状（docs/simulation_model.md §3 Stage 2） */
export interface PerceptionCoefficients {
  /** シグモイドの傾き。恣意的な初期値 */
  k: number
  /** シグモイドの中点。恣意的な初期値。妥当域 0〜1 */
  mid: number
  /**
   * 最後列の seatFactor（前列 1.0 から線形減衰。simulation_model.md §3 Stage 2
   * 「行番号による減衰（MVPでは線形）」の具体化。DV13）。恣意的な初期値。妥当域 0.3〜1
   */
  backRowFactor: number
}

/** Stage 3: 理解（docs/simulation_model.md §3 Stage 3） */
export interface ComprehensionCoefficients {
  /** 処理負荷（comprehensionLoad）ペナルティの重み。恣意的な初期値 */
  loadWeight: number
  /** テンポ不一致ペナルティの重み。恣意的な初期値 */
  tempoMismatch: number
  /** お笑い視聴経験による理解補正ボーナス。恣意的な初期値 */
  exposureBonus: number
  /** 非理解時に physicality で部分的に先へ進める度合い（見た目で笑える）。恣意的な初期値 */
  physicalBypass: number
  /**
   * 入力の理解しやすさ（F.comprehensibility）を理解の段階でどれだけ使うか（0.11.0、DV44）。
   * c' = 1 − w × (1 − c) を c の代わりに使う。1（省略時）で従来どおり、0 で文の分かりにくさに
   * よる理解の失敗がなくなる
   */
  comprehensibilityWeight?: number
}

/** Stage 4: 期待差分（docs/simulation_model.md §3 Stage 4） */
export interface ExpectationCoefficients {
  /** 期待を超えた分の驚きボーナス。恣意的な初期値 */
  gapBonus: number
  /** callback ボーナスの重み。恣意的な初期値 */
  callbackWeight: number
}

/** Stage 5: 評価の重み（docs/simulation_model.md §3 Stage 5） */
export interface AppraisalCoefficients {
  /** 嗜好適合（prefFit）の重み。恣意的な初期値 */
  wPref: number
  /** ジャンル適合の重み。恣意的な初期値 */
  wGenre: number
  /** 共感の重み。恣意的な初期値 */
  wEmpathy: number
  /** 気分（mood）の重み。恣意的な初期値 */
  wMood: number
  /** 不快（offense）の重み。恣意的な初期値 */
  wOffense: number
  /** 気まずさが offense に寄与する重み。恣意的な初期値 */
  embarrassWeight: number
}

/** Stage 6: おかしみ（docs/simulation_model.md §3 Stage 6） */
export interface AmusementCoefficients {
  /** 不調和（incongruity）の重み。恣意的な初期値 */
  wIncong: number
  /** 実効驚き（effSurprise）の重み。恣意的な初期値 */
  wSurprise: number
  /** 緊張と解放（relief）の重み。恣意的な初期値 */
  reliefWeight: number
  /** 疲労による減衰の重み。恣意的な初期値 */
  fatigueDamp: number
  /** 演技（emotionalIntensity / pause）による増幅の重み。恣意的な初期値 */
  deliveryBoost: number
  /**
   * appraisalGate（単調増加の飽和関数）の半飽和点: gate(a) = a / (a + gateBias)
   * （simulation_model.md §3 Stage 6 の具体化。DV13）。恣意的な初期値
   */
  gateBias: number
  /**
   * noveltyTerm の振れ幅: 1 + noveltyWeight × F.novelty × (T.noveltySeeking − 0.5) × 2
   * （simulation_model.md §3 Stage 6 の具体化。DV13）。恣意的な初期値。妥当域 0〜0.5
   */
  noveltyWeight: number
  /**
   * (core + relief) 全体に掛ける倍率（0.9.0、docs/deviations.md DV42）。省略時 1。
   * 既定 1 で 0.8.0 と同じ。M-1 校正セット（coefficientsM1.ts）で 1 より大きくし、
   * 「不調和・意外さが 0.6 未満だとほぼ反応しない」急なしきいを緩める
   */
  coreGain?: number
  /**
   * 作り込み項の重み: core += elaborationWeight × F.cognitiveLoad（0.9.0、DV42）。省略時 0。
   * 漫才の実データで「長い・情報の多い文ほど笑う」向きを表す。Stage 3 の理解負荷
   * （comp.loadWeight）とは逆向きで、正味の向きはこの 2 つで決まる
   */
  elaborationWeight?: number
  /**
   * 笑いどころでない種類の文（setup / premise / exposition / silence / transition、
   * `NON_PUNCH_EVENT_TYPES`）のおかしみに掛ける倍率（0.10.0、DV43）。省略時 1。
   * 既定 1 で 0.9.0 と同じ。M-1 では前振り・相づちにはほとんど笑いが来ない
   */
  nonPunchGain?: number
}

/**
 * Stage 7: 社会的影響（docs/simulation_model.md §3 Stage 7）。
 * アンチカスケード設計の中核。contagionCeiling は「どんなネタでも全員笑う」
 * への退化を防ぐ構造的上限で、値の妥当性は感度分析（Phase 3 F21）の最優先対象
 * （docs/design_review.md R10）。
 */
export interface SocialCoefficients {
  /** 近傍の笑いによる局所伝播の重み。恣意的な初期値 */
  localWeight: number
  /** 会場全体の笑いによる広域伝播の重み。恣意的な初期値 */
  globalWeight: number
  /** 演者への信頼による押し上げの重み。恣意的な初期値 */
  trustWeight: number
  /**
   * 社会項単独で表出確率を押し上げられる上限。恣意的な初期値。
   *
   * 調整履歴:
   * - 初期値 0.35。
   * - **0.35 → 0.105（DV29、modelVersion 0.7.0）**。値の意味を変えたのではなく、
   *   `expr.gain` を 3.0 → 10.0 にしたことへの追随である。socialBoost は
   *   `gain × (amusement + socialBoost)` の形で効くため、gain を 3.33 倍すると
   *   **社会項の影響も自動的に 3.33 倍になり、アンチカスケード設計が同じだけ弱まる**。
   *   実測では ceiling がある状態でも表出率が 82.5% まで崩壊した（「どんなネタでも
   *   全員笑う」を防ぐという §3 Stage 7 の設計目的が達成できなくなる）。
   *   `0.35 × 3/10 = 0.105` として `gain × contagionCeiling` を校正前と同じ 1.05 に保つ。
   */
  contagionCeiling: number
  /** 会場項の飽和関数 sat(x)=x/(x+saturationBias) の半飽和点（DV15）。恣意的な初期値 */
  saturationBias: number
  /** つられ笑い強度上限の切片: maxContagionIntensity = base + scale×amusement（simulation_model.md §3 Stage 7 の規定値） */
  contagionIntensityBase: number
  /** つられ笑い強度上限の傾き（同上） */
  contagionIntensityScale: number
}

/**
 * Stage 8: 表出（docs/simulation_model.md §3 Stage 8）。
 * gain / bias は表出率の全体水準を支配する最敏感パラメータであり、
 * S6 で標準シナリオの表出率分布を見て手動調整する（docs/design_review.md R11）。
 * 調整履歴は本ファイルのコメントに残すこと。
 */
export interface ExpressionCoefficients {
  /**
   * シグモイドの傾き。恣意的な初期値。
   *
   * 調整履歴:
   * - 初期値 3.0。S6 R9 退化チェック（一般劇場客×大ホール×サンプル台本、
   *   静的 venue 近似）で overall expressedLaughRate=0.232 と範囲内のため無調整
   * - **3.0 → 10.0（DV29、modelVersion 0.7.0）**。`bias` の引き上げとセット。
   *   床（amusement=0 での表出確率）を下げるには bias を上げるしかないが、
   *   amusement の分布が狭い（理解した観客でも中央値 0.168 / p90 0.337 / max 0.62）
   *   ため、bias だけ上げると天井も一緒に落ちて「死んだ客席」になる
   *   （実測: gain 3.0 のまま bias 3.0 にすると最ウケ場面が 25.6% → 14.1%）。
   *   傾きを上げて床と天井を分離した。
   *   なお gain を上げすぎると sigmoid が階段関数に近づき表出が amusement の
   *   閾値判定に退化するため、graded な応答が残る 10.0 を採った（12.0 も候補だった）
   */
  gain: number
  /**
   * シグモイドのバイアス。恣意的な初期値。
   *
   * 調整履歴:
   * - 初期値 1.4。S6 R9 で無調整。観察: amusement=0 でも表出確率が
   *   約 0.18 残る床があり、silence でも rate≈0.17（強度はほぼ 0）。範囲内のため
   *   保留したが、S13 の水準確認で bias 引き上げ（例 2.0 前後）を検討する候補
   * - **1.4 → 3.0（DV29、modelVersion 0.7.0）**。上の「保留」を解消したもの。
   *   S7 調査で床の影響が定量化され、**表出の 57% が台本の内容と無関係**である
   *   ことが判明したため校正した。判定は `src/test/expressionCalibration.test.ts`
   *   が機械的に行う（silence イベントの表出率をアンカーにする）
   */
  bias: number
  /**
   * 笑いやすさ（laughterReadiness）の重み。恣意的な初期値。
   * 調整履歴: 0.3 → **1.0**（DV29。下の「素質項の再スケール」を参照）
   */
  wReadiness: number
  /**
   * 表出性（expressiveness）の重み。恣意的な初期値。
   * 調整履歴: 0.4 → **1.33**（DV29。下の「素質項の再スケール」を参照）
   */
  wExpress: number
  /**
   * 抑制（inhibition）の重み。恣意的な初期値。
   *
   * 調整履歴: 0.8 → **2.67**（DV29）。
   *
   * ## 素質項の再スケール（wReadiness / wExpress / wInhib、DV29、modelVersion 0.7.0）
   *
   * 3 つとも `gain` の変更比 **10/3 = 3.33 倍**を一律に適用した値である。
   * sigmoid の引数は
   * ```
   * gain × (amusement + socialBoost)
   *   + wReadiness×readiness + wExpress×expressiveness − wInhib×inhibitionEff − bias
   * ```
   * で、`gain` は amusement と socialBoost の**両方**に掛かるが素質項には掛からない。
   * そのため gain だけを 3.33 倍すると、**素質項の相対的な効きが 1/3.33 に薄まる**
   * という意図しない副作用が出る（amusement の重みだけを上げたつもりが、
   * 3 つの量の相対関係を全部動かしていた）。
   *
   * 実測された影響: inhibition を 0.1 → 0.9 に上げても表出率の差が 0.05 を下回り、
   * 単調性テストが落ちた。さらに `expressiveness` / `inhibition` は DV35 の
   * 国別表出順序（IN > US > JP > CN > GB）の源なので、その順序も崩れた。
   *
   * 3.33 倍することで `gain × amusement` 以外の項の相対的な効きが校正前と同じに戻り、
   * 「amusement の重みだけを変える」という当初の意図どおりになる。
   * 国別順序も回復することを実測で確認した（DV29 段階 1）。
   */
  wInhib: number
  /** 「笑ってよい」空気による抑制緩和。恣意的な初期値 */
  permissionRelief: number
  /** 反応遅延の基準秒数。実測の笑いの立ち上がり 0.2〜1.2 秒程度を参考にした初期値 */
  delayBase: number
  /** 理解速度による反応遅延の短縮。恣意的な初期値 */
  delaySpeed: number
  /**
   * 笑い持続時間の基準秒数: laughDuration = durationBase × intensity × (1 + relief 項)
   * （simulation_model.md §3 Stage 8 の base(C) の具体化。DV13）。恣意的な初期値
   */
  durationBase: number
  /**
   * 反応遅延の jitter 振幅（秒）: ±delayJitter の一様乱数
   * （simulation_model.md §3 Stage 8 の jitter(rng) の具体化。DV13）。恣意的な初期値
   */
  delayJitter: number
  /**
   * 温まり項の大きさ（logit 単位、0.9.0、DV42）。省略時 0（温まりなし＝0.8.0 と同じ）。
   * logit += warmupGain × (1 − exp(−r p)) / (1 − exp(−r))、p = 台本の進み（開始時刻 / 長さ）
   */
  warmupGain?: number
  /** 温まりの曲がり方 r（大きいほど早く温まりきる。0 で直線）。省略時 3 */
  warmupRate?: number
}

/**
 * Stage 10: 個人状態更新（docs/simulation_model.md §3 Stage 10）。
 * fatiguePerEvent 以外は simulation_model.md §9 で省略されていた EMA 時定数等を
 * S6 で追加したもの（DV4 / DV15）。すべて恣意的な初期値。
 */
export interface StateCoefficients {
  /** イベントごとの疲労蓄積の基準量。恣意的な初期値 */
  fatiguePerEvent: number
  /** tensionBuild による個人 tension の加算率。恣意的な初期値 */
  tensionGain: number
  /** 笑い（relief）による個人 tension の減算率。恣意的な初期値 */
  reliefDrop: number
  /** comprehensionLoad の指数減衰半減期（秒）。恣意的な初期値 */
  loadHalfLife: number
  /** mood の EMA 重み（イベントごと）。恣意的な初期値 */
  moodAlpha: number
  /** expectation の EMA 重み（tick ごと、会場笑い量に向かう）。恣意的な初期値 */
  expectationAlpha: number
  /** 笑った直後の laughterReadiness 上昇量（×強度）。恣意的な初期値 */
  readinessBoost: number
  /** laughterReadiness の指数減衰半減期（秒）。恣意的な初期値 */
  readinessHalfLife: number
  /** memory トレースの指数減衰半減期（秒）。恣意的な初期値 */
  memoryHalfLife: number
  /** これ未満に減衰した memory トレースは破棄する。恣意的な初期値 */
  memoryMinStrength: number
  /** 笑えたイベントでの performerTrust の微増量。恣意的な初期値 */
  trustGain: number
  /** スベり（会場全体が低反応）に立ち会ったときの performerTrust の微減量。恣意的な初期値 */
  trustLoss: number
  /** silence / transition イベントでの attention 回復量。恣意的な初期値 */
  attentionRecover: number
  /** exposition イベントでの attention 低下量。恣意的な初期値 */
  attentionDrop: number
}

/** 会場状態の更新時定数（docs/simulation_model.md §6。追加分は DV15） */
export interface VenueCoefficients {
  /** 会場笑い量（recentLaughterLevel）の指数減衰半減期（秒）。恣意的な初期値 */
  laughHalfLife: number
  /** roomWarmth の EMA 時定数（秒）。恣意的な初期値 */
  warmthTau: number
  /** socialPermissionToLaugh の EMA 時定数（秒）。恣意的な初期値 */
  permissionTau: number
  /** collectiveAttention（個人 attention 平均の EMA）の時定数（秒）。恣意的な初期値 */
  attentionTau: number
  /** roomFatigue の経過時間による増加率（毎秒）。恣意的な初期値 */
  fatigueTimeRate: number
  /** roomFatigue の笑い量による増加率（毎秒 × 笑い量）。恣意的な初期値 */
  fatigueLaughRate: number
  /** collectiveTension のイベント tensionBuild による加算率。恣意的な初期値 */
  tensionGain: number
  /** collectiveTension の笑いによる解放率（毎秒 × 笑い量）。恣意的な初期値 */
  tensionRelease: number
  /**
   * socialPermissionToLaugh の目標値の床 = permissionFloorShare × baselineWarmth
   * （0.9.0、docs/deviations.md DV42）。省略時 0（床なし＝0.8.0 と同じ）。
   * 1 にすると、笑いが少ない間も「笑ってよい」空気が会場の基準の温かさより下がらない
   */
  permissionFloorShare?: number
}

/**
 * 演者フィードバック（docs/simulation_model.md §7、docs/assumptions.md A8。
 * 補正対象は tempo / pauseAfter / confidence / emotionalIntensity — DV9 裁定。
 * 追加分は MVP 簡易版の具体化で DV15。すべて恣意的な初期値
 */
export interface PerformerCoefficients {
  /** 反応スコアを計算する直近イベント数 */
  feedbackWindow: number
  /** delivery 補正の上限（原値 ±maxDeliveryShift に clamp、不変条件 I8） */
  maxDeliveryShift: number
  /** ウケと判定する反応スコア（直近イベントの expressedLaughRate 平均）の下限 */
  ukeThreshold: number
  /** スベりと判定する反応スコアの上限 */
  flopThreshold: number
  /** ウケ/スベり 1 回あたりの confidence の増減量 */
  confidenceStep: number
  /** スベり 1 回あたりの stress の増加量（ウケで半分回復） */
  stressStep: number
  /** ウケ/スベり 1 回あたりの momentum の増減量 */
  momentumStep: number
  /** ウケ 1 回あたりの tempoAdjustment の変化量 */
  tempoStep: number
  /** スベり 1 回あたりの timingStability の低下量 */
  timingStep: number
  /** momentum から pauseAfter / emotionalIntensity 補正への結合係数 */
  momentumCouple: number
  /** confidence 状態から delivery.confidence 補正への結合係数 */
  confidenceCouple: number
  /** timingStability 低下による tempo 揺らぎの最大振幅（performer ストリームの rng） */
  instabilityJitter: number
}

/** 指標の閾値（docs/simulation_model.md §8） */
export interface MetricCoefficients {
  /**
   * amusementRate の閾値 θ（amusement ≥ θ を「面白かった」とみなす）。恣意的な初期値。
   *
   * 意味づけ: **理解できた観客のうち何%が「面白いと感じた」と判定されるか**。
   *
   * 調整履歴:
   * - 初期値 0.35。
   * - **0.35 → 0.25（DV29、modelVersion 0.7.0）**。0.35 は amusement 分布の
   *   p96 相当に位置しており、理解できた観客のうち「面白いと感じた」のは 7.6% しか
   *   いない計算になっていた。結果として「留守番のプロ」20 イベント中 14 件で
   *   amusementRate が 0% になり、指標として機能していなかった。
   *   0.25 では理解者の 27.5%（「理解できた人の約 3 割が面白いと感じた」）となり、
   *   同台本の 0% イベントは 8 件、イベント別 rate の中央値は 0.0% → 25.0% になる。
   *   0.20 まで下げると理解者の 41.2% が「面白い」となり suppressed（面白いが
   *   笑わない）が過剰に出るため 0.25 を採った。
   *
   * **この閾値は amusement 分布を動かさない**（Stage 6 の出力をどこで切るかだけ）。
   * したがって表出・理解・国別傾向には影響しない。
   */
  amusedThreshold: number
  /**
   * 非表出理由を 'offended' と判定するための offense の**絶対下限**。
   * これ未満の offense は「不快が主因」とみなさない（`offense > amusement` だけでは
   * 判定しない）。
   *
   * **なぜ必要か**: 判定は本来 `offense > amusement` の相対比較だけだった。この形だと
   * amusement がほぼ 0 のイベント（silence の「（間）」や導入の setup 行）で、
   * 無視できる大きさの offense でも常に amusement を上回ってしまい、
   * `understoodNotAmused` であるべき反応が 'offended' に横取りされる。
   * 実測では aggression=0 の setup 行が offenseRate 25%、silence が 27.5% になり、
   * offenseRate が「不快だった比率」ではなく「おかしみがゼロだった比率」を
   * 測る指標に化けていた（docs/deviations.md DV37）。
   *
   * **0.05 の根拠**（全 6 台本 × 観客 4 プリセット × 2 seed × 40 人 = 50,240 反応で実測）:
   * 1. aggression=0 のイベントで 'offended' と判定されていた 266 件が、下限 0.05 で
   *    4 件まで落ちる（98.5% 除去）。0.03 では 119 件が残り、除去しきれない。
   *    0.05〜0.15 の範囲では 4 件で横ばい＝ここが雑音と信号の境目。残る 4 件は
   *    embarrassment の高い題材（emb=0.5）で、意味のある不快として残すべきもの。
   * 2. offense は appraisal に `− C.appr.wOffense × offense`（= −0.6×offense）として
   *    入る。offense=0.05 でも appraisal への影響は 0.03（0〜1 スケール）にすぎず、
   *    これ未満はモデル自身の評価にとって数値的に無視できる。主因を名乗る根拠がない。
   * 3. 本コーパスで非攻撃的な題材が持つ embarrassment は最大 0.2。
   *    offenseSensitivity の中央値 0.45 で offense = 0.2×0.45×0.5 = 0.045 < 0.05 となり、
   *    「攻撃的でない題材が出しうる上限」のすぐ上に置いた形になる。
   *
   * 恣意的較正値であることは他の係数と同じく変わらない（design_review R10）。
   */
  offenseFloor: number
  /**
   * 「笑いが起きている」とみなす**表出者比率**の閾値（timeline.laughersFraction に対して）。
   * timeToFirstLaugh / laughDensity / sustainedLaughterDuration / longestDrySpell 等の
   * ScriptMetrics 判定に使う（メトリクス専用。シミュレーション動特性には不使用）。
   * 直感的意味: 「観客の (この値×100)% 以上が同時に笑っている状態」。
   * 調整履歴:
   * - S11（DV17）で従来の平均表出強度スケール（roomLaughThreshold=0.02、
   *   「平均強度0.02」が日本語で説明しにくかった）から比率ベースへ変更。標準シナリオ
   *   （3 台本 × 観客 3 プリセット × 人数 20/40/100）で laughersFraction のピークは
   *   0.20〜0.45、この閾値 0.10 で laughDensity が 0.02〜0.05 の非退化域に入ることを実測。
   * - **0.10 → 0.06（DV29、modelVersion 0.7.0）**。DV17 の 0.10 は
   *   **当時の表出水準に合わせて**校正した値なので、`expr.gain`/`bias` の校正で
   *   表出が下がると連動して壊れる。0.10 のままだと timeToFirstLaugh が null
   *   （「一度も笑いが起きなかった」判定）になる run が 7 台本 × 3 seed 中 4 件出た。
   *   0.06 で null 0 件・laughDensity 0.0455 と非退化域に戻る。
   *   **DV29 は 4 パラメータ（expr.gain / expr.bias / metric.amusedThreshold /
   *   metric.laughThresholdFraction）の同時決定**であり、この項を単独で戻すことはできない。
   * 恣意的較正値であることは変わらず Phase 3 感度分析の対象（design_review R10）。
   */
  laughThresholdFraction: number
  /**
   * 文（イベント）ごとに「笑いが起きた」とみなす**笑った人の割合**の線（0.12.0、DV45）。
   * その文の expressedLaughRate がこの値を**超えたら** EventMetrics.eventLaughed = true。
   * 未設定（既定）なら eventLaughed は出さない。
   * laughThresholdFraction は時間の刻みごとの会場の判定で、こちらは文ごとの判定。
   * 実データの「その文で聞き取れる笑いが起きたか」と比べるための線。
   * メトリクス専用（シミュレーションの動きには使わない）。
   */
  eventLaughThreshold?: number
}

/** CAS の全モデル係数 */
export interface ModelCoefficients {
  /** モデルバージョン。実行結果に記録される */
  modelVersion: string
  time: TimeCoefficients
  attn: AttentionCoefficients
  perc: PerceptionCoefficients
  comp: ComprehensionCoefficients
  exp: ExpectationCoefficients
  appr: AppraisalCoefficients
  amu: AmusementCoefficients
  soc: SocialCoefficients
  expr: ExpressionCoefficients
  state: StateCoefficients
  venue: VenueCoefficients
  performer: PerformerCoefficients
  metric: MetricCoefficients
  /**
   * 群衆エンジン（1.0.0、DV46）。指定したときだけ、笑うかどうかを群衆の閾値で決める
   * （それ以外の段階は状態の記録のためにそのまま走る）。省略時は従来の 8 段階
   */
  crowd?: CrowdCoefficients
}

/**
 * 既定係数（docs/simulation_model.md §9 の値をそのまま採用）。
 * すべて実測データで校正されていない恣意的な初期値である。
 */
export const defaultCoefficients: ModelCoefficients = {
  modelVersion: MODEL_VERSION,
  time: { tickSeconds: 0.25, afterglowSeconds: 4 },
  attn: { venuePull: 0.3, fatiguePenalty: 0.4, saliencyBonus: 0.15 },
  perc: { k: 6, mid: 0.35, backRowFactor: 0.7 },
  comp: {
    loadWeight: 0.35,
    tempoMismatch: 0.5,
    exposureBonus: 0.2,
    physicalBypass: 0.6,
    comprehensibilityWeight: 1,
  },
  exp: { gapBonus: 0.5, callbackWeight: 0.6 },
  appr: { wPref: 0.45, wGenre: 0.15, wEmpathy: 0.2, wMood: 0.1, wOffense: 0.6, embarrassWeight: 0.5 },
  amu: {
    wIncong: 0.5,
    wSurprise: 0.35,
    reliefWeight: 0.4,
    fatigueDamp: 0.35,
    deliveryBoost: 0.25,
    gateBias: 0.3,
    noveltyWeight: 0.2,
    coreGain: 1,
    elaborationWeight: 0,
    nonPunchGain: 1,
  },
  soc: {
    localWeight: 0.25,
    globalWeight: 0.2,
    trustWeight: 0.1,
    contagionCeiling: 0.105,
    saturationBias: 0.3,
    contagionIntensityBase: 0.3,
    contagionIntensityScale: 0.5,
  },
  expr: {
    gain: 10.0,
    bias: 3.0,
    wReadiness: 1.0,
    wExpress: 1.33,
    wInhib: 2.67,
    permissionRelief: 0.5,
    delayBase: 0.8,
    delaySpeed: 0.5,
    durationBase: 1.5,
    delayJitter: 0.15,
    warmupGain: 0,
    warmupRate: 3,
  },
  state: {
    fatiguePerEvent: 0.015,
    tensionGain: 0.3,
    reliefDrop: 0.5,
    loadHalfLife: 4,
    moodAlpha: 0.2,
    expectationAlpha: 0.15,
    readinessBoost: 0.4,
    readinessHalfLife: 3,
    memoryHalfLife: 90,
    memoryMinStrength: 0.05,
    trustGain: 0.02,
    trustLoss: 0.01,
    attentionRecover: 0.08,
    attentionDrop: 0.04,
  },
  venue: {
    laughHalfLife: 2.0,
    warmthTau: 20,
    permissionTau: 10,
    attentionTau: 5,
    fatigueTimeRate: 0.0003,
    fatigueLaughRate: 0.01,
    tensionGain: 0.15,
    tensionRelease: 0.1,
    permissionFloorShare: 0,
  },
  performer: {
    feedbackWindow: 3,
    maxDeliveryShift: 0.15,
    ukeThreshold: 0.35,
    flopThreshold: 0.12,
    confidenceStep: 0.05,
    stressStep: 0.06,
    momentumStep: 0.08,
    tempoStep: 0.02,
    timingStep: 0.05,
    momentumCouple: 0.1,
    confidenceCouple: 0.2,
    instabilityJitter: 0.05,
  },
  metric: { amusedThreshold: 0.25, offenseFloor: 0.05, laughThresholdFraction: 0.06 },
}

// ---------------------------------------------------------------------------
// 文化別係数セット（国別対応の準備。docs/deviations.md DV34）
// ---------------------------------------------------------------------------

/**
 * 文化（国・地域）の識別子。
 *
 * **現時点では 'universal' のみ**で、係数の中身は文化間で分けていない。
 * 観客プリセット（AudiencePreset）は文化差を trait 分布で表現しており、
 * 係数（モデルの式に掛かる重み）まで文化別にする必要はまだ生じていない。
 *
 * このラッパを先に入れておく目的は、**後から係数を文化別にしたくなったときに
 * 型と参照経路の変更を伴わずに済ませる**こと。将来 'us' / 'gb' 等を足す場合は、
 * この Union と `coefficientsByCulture` にエントリを追加するだけでよい。
 */
export type CultureId = 'universal'

/** 文化未指定時に使う係数セット */
export const DEFAULT_CULTURE_ID: CultureId = 'universal'

export type CoefficientsByCulture = Record<CultureId, ModelCoefficients>

/**
 * 文化 → 係数セットの登録簿。
 * `Record<CultureId, ...>` により、CultureId を増やしたのに係数を足し忘れると
 * コンパイルエラーになる（キー漏れの検出）。
 */
export const coefficientsByCulture: CoefficientsByCulture = {
  universal: defaultCoefficients,
}

/**
 * 文化に対応する係数セットを引く。未指定なら既定（'universal'）。
 *
 * `CultureId` は閉じた Union で `Record<CultureId, ...>` は全域なので、
 * 見つからないケースは型上ありえない（フォールバックは書かない）。
 * 現時点ではどの文化を渡しても `defaultCoefficients` と**同一オブジェクト**が返る
 * （＝挙動は従来とまったく変わらない。src/test/coefficientsCulture.test.ts で固定）。
 */
export function coefficientsForCulture(cultureId: CultureId = DEFAULT_CULTURE_ID): ModelCoefficients {
  return coefficientsByCulture[cultureId]
}
