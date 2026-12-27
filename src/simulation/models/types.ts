/**
 * CAS ドメイン型定義（docs/domain_model.md）。
 *
 * 設計方針（docs/domain_model.md §0）:
 * - 固定属性（traits）と可変状態（state）を型レベルで分離する。
 *   traits は run 中に不変、state のみ engine が更新する。
 * - ID は文字列（`scr_` / `evt_` / `agt_` プレフィックス）。参照は必ず ID で行う。
 * - すべてのトップレベル入出力型に schemaVersion を持たせる。
 * - 係数は型に埋め込まず ModelCoefficients に集約する（./coefficients）。
 * - 値は注記のない限り 0〜1 に正規化。
 */
import type { ModelCoefficients } from './coefficients'

// ---------------------------------------------------------------------------
// §1 台本
// ---------------------------------------------------------------------------

/** 正準順（サンプリング等の走査順の決定性に使用。docs/simulation_model.md §1 の再現性方針） */
export const COMEDY_FORMATS = ['manzai', 'conte', 'pin', 'rakugo', 'other'] as const

export type ComedyFormat = (typeof COMEDY_FORMATS)[number]

export interface Script {
  schemaVersion: 1
  id: string
  title: string
  format: ComedyFormat
  /** 秒。> 0。最終イベント終了時刻以上であること */
  durationSeconds: number
  /** 1〜4 人（MVP、docs/assumptions.md A7） */
  performers: Performer[]
  /** startTime 昇順に正規化して保持する */
  events: ScriptEvent[]
  metadata?: {
    author?: string
    description?: string
    /** 'ja' 既定 */
    language?: string
    /** ISO 8601 */
    createdAt?: string
  }
}

export interface Performer {
  id: string
  name: string
  role?: 'boke' | 'tsukkomi' | 'solo' | 'other'
  /** 観客の performerFamiliarity と掛け合わせる事前期待の素点 */
  basePopularity: number
}

export type EventType =
  | 'setup'
  | 'premise'
  | 'exposition'
  | 'joke'
  | 'tsukkomi'
  | 'callback'
  | 'reveal'
  | 'escalation'
  | 'actOut'
  | 'silence'
  | 'transition'
  | 'ending'

export interface ScriptEvent {
  id: string
  /** 秒。>= 0 */
  startTime: number
  /** 秒。> 0 */
  duration: number
  /**
   * performers 内に存在すること。eventType='silence' のときのみ null を許容する
   * （整合性ルール 1 + 8。DV3 裁定済み、スキーマ検証で強制）
   */
  performerId: string | null
  /**
   * 表示・ログ用。従来の 8 段階では特徴量計算に使わない（明示 featureVector が正）。
   * 群衆エンジン（1.0.0、DV46）の text / marks 入力の型は、この文字から長さ・ツッコミ語などを作る
   */
  text: string
  eventType: EventType
  /** callback / tsukkomi / reveal の参照先。存在検証必須・自分より前のイベントのみ */
  targetEventIds?: string[]
  featureVector: FeatureVector
  delivery: Delivery
  /**
   * Claude の採点（任意、1.0.0、DV46）。群衆エンジンの `claude` 入力の型だけが使う。
   * 採点は scripts/scoreWithClaude.ts（M-1_2026 の m1_llm_score.py と同じプロンプト）で付ける
   */
  claude?: ClaudeLineScore
  /**
   * 台本チェックツール（M-1_2026 scripts/m1_script_check.py、Claude あり＋文字の並びの手がかり `claude_tg`）の
   * LightGBM が出した、この文の後に笑いが起きる確率 0〜1（任意、1.3.0、DV49）。M-1 アンサンブルだけが使う。
   * 付けるのは M-1_2026 scripts/m1_cas_from_check.py（ツールの report の出力を CAS の台本にする）
   */
  lgbm?: number
}

/** Claude が付ける文の役割（M-1_2026 m1_llm_score.py の enum と同じ） */
export type ClaudeLineRole = 'setup' | 'boke' | 'tsukkomi' | 'reaction' | 'intro_outro' | 'other'

export interface ClaudeLineScore {
  role: ClaudeLineRole
  /** この文の直後に笑いが起きる可能性 0〜10 */
  laugh: number
}

/** コンテンツ特徴。すべて 0〜1（docs/domain_model.md §1 FeatureVector） */
export interface FeatureVector {
  /** 不調和・ズレの大きさ。amusement の主要ドライバ */
  incongruity: number
  /** 展開としての意外性。expectation との差分計算の素点 */
  surprise: number
  /** 前提知識なしでの分かりやすさ。理解確率に効く */
  comprehensibility: number
  /** 目新しさ。noveltySeeking との適合 */
  novelty: number
  /** あるある度・共感喚起。empathy 系嗜好との適合 */
  relatability: number
  /** 不条理度。非嗜好層には理解負荷側にも作用 */
  absurdity: number
  /** 攻撃性・毒。offense 計算、攻撃嗜好層には正にも作用 */
  aggression: number
  /** 気まずさ・恥。offense / 緊張。嗜好次第で正負 */
  embarrassment: number
  /** 言葉遊び度。言語嗜好との適合 */
  wordplay: number
  /** 動き・見た目の面白さ。理解負荷を上げずに効く成分 */
  physicality: number
  /** 文化文脈依存度。knowledgeProfile との照合で理解を減衰 */
  culturalDependency: number
  /** 特定知識依存度。同上 */
  knowledgeDependency: number
  /** 緊張の積み上げ。直接は笑いを生まない */
  tensionBuild: number
  /** 緊張解放の寄与。蓄積 tension × これ で解放ボーナス */
  reliefPotential: number
  /** 参照の効き（callback 時）。参照先を記憶している観客にボーナス */
  callbackStrength: number
  /** 先読みされやすさ。surprise 実効値を減衰 */
  predictability: number
  /** 処理負荷。comprehensionLoad 蓄積、理解確率減衰 */
  cognitiveLoad: number
}

/**
 * 演技特徴。すべて 0〜1、tempo のみ 0.5 が「標準」。
 * 演者フィードバックは tempo / pauseAfter / confidence / emotionalIntensity のみを
 * ±maxDeliveryShift の範囲で補正する（docs/assumptions.md A8。
 * DV9 裁定で pauseAfter に確定 — 「笑い待ち」はパンチライン後の間）。
 */
export interface Delivery {
  tempo: number
  pauseBefore: number
  pauseAfter: number
  volume: number
  emotionalIntensity: number
  facialExpression: number
  gesture: number
  confidence: number
}

// ---------------------------------------------------------------------------
// §2 観客
// ---------------------------------------------------------------------------

export interface AudienceAgent {
  id: string
  /** 不変（run 中に一切変更されない。不変条件 I10） */
  traits: AudienceTraits
  /** engine のみが更新する */
  state: AudienceState
  seat: SeatPosition
  /** 近傍 agent id（生成時に座席から導出、固定。docs/assumptions.md A18） */
  socialNeighbors: string[]
}

/** 正準順（サンプリングの走査順の決定性に使用） */
export const AGE_BANDS = ['10s', '20s', '30s', '40s', '50s', '60s+'] as const

export type AgeBand = (typeof AGE_BANDS)[number]

/** 正準順（サンプリングの走査順の決定性に使用） */
export const GENDERS = ['female', 'male', 'unspecified'] as const

/** プリセット記述用。反応式に直接は使わず humorPreferences 等を経由（docs/assumptions.md A5） */
export type Gender = (typeof GENDERS)[number]

export interface AudienceTraits {
  // 属性
  ageBand: AgeBand
  gender: Gender
  /** お笑い視聴経験 */
  comedyExposure: number
  /** performerId -> 0..1 */
  performerFamiliarity: Record<string, number>
  // 嗜好
  genrePreferences: Record<ComedyFormat, number>
  humorPreferences: HumorPreferences
  knowledgeProfile: { general: number; subculture: number; wordSense: number }
  // 認知・社会特性
  comprehensionSpeed: number
  noveltySeeking: number
  empathy: number
  /** 周囲同調 */
  conformity: number
  /** 表出しやすさ */
  expressiveness: number
  /** 表出抑制（expressiveness と独立に持つ） */
  inhibition: number
  offenseSensitivity: number
  fatigueSensitivity: number
  attentionStability: number
}

/** featureVector のキーのうち嗜好照合に使う 8 キーのサブ空間に対する重み（適合内積用） */
export interface HumorPreferences {
  incongruity: number
  wordplay: number
  relatability: number
  absurdity: number
  aggression: number
  embarrassment: number
  physicality: number
  novelty: number
}

/**
 * HumorPreferences キーの正準順（サンプリングの走査順の決定性に使用）。
 * キー空間との完全一致は型レベルテストで担保する。
 */
export const HUMOR_PREFERENCE_KEYS = [
  'incongruity',
  'wordplay',
  'relatability',
  'absurdity',
  'aggression',
  'embarrassment',
  'physicality',
  'novelty',
] as const satisfies readonly (keyof HumorPreferences)[]

/** row 0 = 最前列 */
export interface SeatPosition {
  row: number
  col: number
}

export interface AudienceState {
  attention: number
  fatigue: number
  /** 0.5 中立 */
  mood: number
  tension: number
  engagement: number
  /** 「次に面白いことが起きる」主観確率 */
  expectation: number
  /** 処理負荷の蓄積 */
  comprehensionLoad: number
  /** 笑いやすさの短期状態（直前に笑うと上がる） */
  laughterReadiness: number
  performerTrust: Record<string, number>
  /** 会場から受けている影響の現在値（表示用に保持） */
  roomInfluence: number
  /** callback 判定用 */
  memory: MemoryTrace[]
  /** 直近 N イベントの表出記録 */
  recentLaughHistory: LaughRecord[]
}

export interface MemoryTrace {
  eventId: string
  strength: number
  understood: boolean
}

export interface LaughRecord {
  eventId: string
  intensity: number
  tick: number
}

// ---------------------------------------------------------------------------
// §3 会場・演者
// ---------------------------------------------------------------------------

/** プリセット由来・不変 */
export interface VenueTraits {
  capacity: number
  /** 小箱ほど高い（伝播係数に効く） */
  intimacy: number
  baselineWarmth: number
  /** 'contest' 等、UI 表示用 */
  contextLabel: string
}

export interface VenueState {
  roomWarmth: number
  collectiveAttention: number
  collectiveTension: number
  /** 直近数秒の会場笑い量（減衰付き） */
  recentLaughterLevel: number
  socialPermissionToLaugh: number
  performerMomentum: number
  roomFatigue: number
}

export interface PerformerState {
  performerId: string
  confidence: number
  timingStability: number
  /** -0.15..+0.15（例外的に符号付き） */
  tempoAdjustment: number
  /** MVP ではログ表示のみ、行動に未使用 */
  improvisationTendency: number
  stress: number
  momentum: number
}

// ---------------------------------------------------------------------------
// §4 反応
// ---------------------------------------------------------------------------

export type NoLaughReason =
  /** 注意が向いていなかった */
  | 'notAttending'
  /** 聞き取れなかった / 見えなかった */
  | 'notPerceived'
  /** 理解できなかった */
  | 'notUnderstood'
  /** 理解したが面白くなかった */
  | 'understoodNotAmused'
  /** 不快が上回った */
  | 'offended'
  /** 面白いが声には出さなかった */
  | 'suppressed'
  /** 疲労・飽和 */
  | 'fatigued'

export interface AudienceReaction {
  agentId: string
  eventId: string
  understood: boolean
  comprehensionConfidence: number
  /** 嗜好照合後の評価 */
  appraisal: number
  /** 内的おかしみ（社会影響前） */
  amusement: number
  offense: number
  surprise: number
  empathy: number
  laughProbability: number
  laughed: boolean
  /** laughed=false なら 0（不変条件 I3） */
  laughIntensity: number
  /** 秒 */
  laughDuration: number
  /** 秒 */
  reactionDelay: number
  /** 表出のうち社会項の寄与割合 0..1 */
  socialContagionContribution: number
  /** 表出 / 非表出の主因（機械可読キー） */
  primaryReason: string
  secondaryReasons: string[]
  /** laughed=false のとき必須 */
  noLaughReason?: NoLaughReason
}

// ---------------------------------------------------------------------------
// §5 実行設定と結果
// ---------------------------------------------------------------------------

export interface SimulationConfig {
  schemaVersion: 1
  seed: number
  script: Script
  audienceSpec: {
    /** 観客タイプ（8 種）。絶対分布を持つ側（docs/deviations.md DV38） */
    typePresetId: string
    /**
     * 国・言語圏（5 種）。タイプに重ねる差分を持つ側。
     * `null` は「未指定（文化を特定しない）」＝タイプ側の分布をそのまま使う。
     * 2 軸化前の設定はこの状態に移行され、旧 result が再現される（DV38 段階 3）。
     */
    regionPresetId: string | null
    /** 0〜300（docs/assumptions.md A4 / A10） */
    size: number
    overrides?: Partial<AudiencePresetParams>
  }
  venuePresetId: string
  /** 上級者向け。既定は空（docs/assumptions.md A17） */
  coefficientsOverride?: Partial<ModelCoefficients>
  /** MVP 固定（docs/assumptions.md A1） */
  tickSeconds: 0.25
}

/** 実行条件の要約（Results 画面ヘッダと整合表示に使用） */
export interface SimulationConfigDigest {
  seed: number
  scriptId: string
  /** 観客タイプ側の id（DV38 の 2 軸化で 1 フィールドから分割） */
  audienceTypePresetId: string
  /** 国・言語圏側の id。null は「未指定（文化を特定しない）」 */
  audienceRegionPresetId: string | null
  venuePresetId: string
  audienceSize: number
  /** 使用した係数のハッシュ（docs/simulation_model.md §9 規約） */
  coefficientsHash: string
}

/**
 * エンジンが積む実行時警告のコード（docs/deviations.md DV31）。
 *
 * **文言ではなくコードを持つ理由**:
 * - `src/simulation/**` はモデル層であり、表示言語を知るべきではない。文言を持たせると
 *   engine が i18n 辞書に依存し、Worker チャンクへ辞書ツリー全体が同梱されてしまう
 *   （実測 82 KiB。DV31）。
 * - export される result JSON が UI 言語で変わってしまうのを防ぐ。同じ実行は
 *   どの言語で開いていても同じ JSON になるべき（再現性）。
 */
export type RunWarningCode = 'emptyAudience'

export interface SimulationResult {
  schemaVersion: 1
  /** 例 'cas-model-0.1.0' */
  modelVersion: string
  config: SimulationConfigDigest
  /** event × agent */
  reactions: AudienceReaction[]
  /** tick ごとの会場集計 */
  timeline: TimelinePoint[]
  /** 局所性能 */
  eventMetrics: EventMetrics[]
  /** 台本構成 */
  scriptMetrics: ScriptMetrics
  /** 観客適合 */
  segmentMetrics: SegmentMetrics[]
  /** tick サンプリング */
  performerTrace: PerformerState[][]
  /**
  * 実行時警告の**コード**（表示文言そのものではない）。
  * 表示は UI 層で `t.results.runWarnings[code]` を引いて行う（DV31）。
  */
  warnings: RunWarningCode[]
}

/**
 * tick ごとの会場集計点（グラフ用）。
 * フィールド構成は S6〜S7（engine / metrics 実装）で確定する暫定定義。
 */
export interface TimelinePoint {
  tick: number
  /** 秒 */
  time: number
  /** 全観客の平均表出強度（0=無音, 1=全員最大）。社会項・会場更新の内部ドライバ */
  roomLaughterLevel: number
  /** 笑っている（表出強度 > 0）観客の割合（0〜1）。ScriptMetrics の閾値判定と表示に使う */
  laughersFraction: number
  roomWarmth: number
  collectiveAttention: number
  collectiveTension: number
  roomFatigue: number
}

// ---------------------------------------------------------------------------
// §5 補: 指標の三層（docs/simulation_model.md §8）
// ---------------------------------------------------------------------------

/**
 * 局所性能（各イベント）。分母は常に観客総数、average のみ表出者数。
 * 分母 0 は null（0 と区別する。docs/design_review.md R3）。
 */
export interface EventMetrics {
  eventId: string
  attentionRate: number | null
  comprehensionRate: number | null
  /** amusement ≥ θ の比率 */
  amusementRate: number | null
  expressedLaughRate: number | null
  /** 表出者平均 */
  averageLaughIntensity: number | null
  /** 表出者のうち contribution > 0.5 の比率 */
  socialContagionShare: number | null
  /** notUnderstood 比率 */
  confusionRate: number | null
  offenseRate: number | null
  /**
   * 文ごとの「笑いが起きたか」（0.12.0、DV45）。expressedLaughRate > metric.eventLaughThreshold。
   * 線が未設定ならこのフィールドは出ない。観客 0 人なら null。
   */
  eventLaughed?: boolean | null
}

/** 台本構成（docs/simulation_model.md §8 ScriptMetrics） */
export interface ScriptMetrics {
  /** 会場笑い量が閾値を初めて超えた時刻（超えなければ null） */
  timeToFirstLaugh: number | null
  /** 閾値超え時間比率。台本長 0 のときは null（分母 0 は null 規約、design_review.md R3） */
  laughDensity: number | null
  /** 会場笑い量の最大値と時刻（笑いが一度もなければ null） */
  maximumLaughPeak: { value: number; time: number } | null
  /** 閾値超えの最長連続時間（秒） */
  sustainedLaughterDuration: number
  /** 閾値未満の最長連続時間（= 中だるみ区間。区間座標も返す） */
  longestDrySpell: { durationSeconds: number; start: number; end: number } | null
  /** setup 系イベント総時間に対する後続 joke 群の amusement 総量 */
  setupEfficiency: number | null
  /** callback の反実仮想比較による差（docs/assumptions.md A13） */
  callbackLift: number | null
  /** escalation 連鎖内での laughIntensity 勾配 */
  escalationStrength: number | null
  /** イベント間隔と laugh カーブの分散指標 */
  pacingVariation: number | null
  /** 平均 state 時系列（グラフ用配列） */
  cognitiveLoadCurve: number[]
  audienceFatigueCurve: number[]
  /** 終盤 20% の平均笑い量 ÷ 全体平均（>1 で尻上がり） */
  endingLift: number | null
}

/** セグメント軸（docs/simulation_model.md §8 SegmentMetrics） */
export type SegmentAxis =
  | 'ageBand'
  | 'gender'
  | 'comedyExposure'
  | 'humorPreference'
  | 'genrePreference'
  | 'performerFamiliarity'

/** 観客適合。セグメント人数 n を常に併記し、n<5 は UI で「参考値」バッジを付ける */
export interface SegmentMetrics {
  axis: SegmentAxis
  /** セグメントの値（例: '20s'、'high' 等） */
  segmentKey: string
  n: number
  comprehensionRate: number | null
  expressedLaughRate: number | null
  meanIntensity: number | null
  /** 終盤の attention + engagement 平均の低下幅（docs/assumptions.md A11） */
  disengagement: number | null
}

// ---------------------------------------------------------------------------
// §6 プリセット型
// ---------------------------------------------------------------------------

/**
 * 数値 trait の分布指定（mean / sd / clamp）。S4 で確定。
 * 「全員同一属性」テストは sd をすべて 0 にして表現する。
 * mean / min / max は [0,1]、sd は非負（スキーマで強制）。サンプルは
 * clamp(min ?? 0, max ?? 1) で範囲へ収める（docs/assumptions.md A21）。
 */
export interface NumericDistribution {
  mean: number
  sd: number
  min?: number
  max?: number
}

/** カテゴリ trait の重み指定 */
export type CategoricalWeights<T extends string> = Record<T, number>

/**
 * 観客プリセットの分布パラメータ（S4 で確定。docs/deviations.md DV5 追記）。
 * 数値 trait は NumericDistribution、ageBand / gender はカテゴリ重み、
 * performerFamiliarity は単一分布（生成時に演者ごとサンプル。A19）。
 * 直列化形式の正は src/schemas/presets.ts。
 */
export interface AudiencePresetParams {
  ageBand: CategoricalWeights<AgeBand>
  gender: CategoricalWeights<Gender>
  comedyExposure: NumericDistribution
  performerFamiliarity: NumericDistribution
  genrePreferences: Record<ComedyFormat, NumericDistribution>
  humorPreferences: Record<keyof HumorPreferences, NumericDistribution>
  knowledgeProfile: {
    general: NumericDistribution
    subculture: NumericDistribution
    wordSense: NumericDistribution
  }
  comprehensionSpeed: NumericDistribution
  noveltySeeking: NumericDistribution
  empathy: NumericDistribution
  conformity: NumericDistribution
  expressiveness: NumericDistribution
  inhibition: NumericDistribution
  offenseSensitivity: NumericDistribution
  fatigueSensitivity: NumericDistribution
  attentionStability: NumericDistribution
}

// ---------------------------------------------------------------------------
// 観客プリセットの 2 軸化（「観客タイプ」×「国・言語圏」。docs/deviations.md DV38）
// ---------------------------------------------------------------------------
//
// **なぜ差分（案B）なのか**: 当初は「2 つのプリセットが担当するフィールドを完全に
// 分離する」案A を検討したが、実測の結果**国側 5 種が主張する 17 個の葉フィールドは
// 17 個すべてがタイプ側 8 種のいずれかと衝突**しており（国側だけが触る葉はゼロ）、
// 分離は成立しないことが分かった。強行すると「言葉遊び好き」から wordplay と
// wordSense を、「共感ネタ好き」から relatability / aggression / offenseSensitivity を
// 取り上げることになり、8 種のうち 5 種が実質的に定義を失う。
//
// 差分方式なら担当の分離そのものが不要になり、両軸が必ず寄与する。
// 例: 「アメリカ × 言葉遊び好き」= wordplay 0.9（タイプ）+ (−0.10)（国）= 0.80。
// タイプ側の性格を保ったまま国の傾向が乗る。

/**
 * `NumericDistribution` への差分（国・言語圏プリセットが持つ量）。
 *
 * 絶対値ではなく差分にすることで、同じ国プリセットをどのタイプに重ねても
 * 「その国らしい方向へずらす」意味が保たれる。
 */
export interface DistributionDelta {
  /** mean に加算する量（負可）。合成後に clamp(0,1)。省略時 0 */
  deltaMean?: number
  /**
   * sd に掛ける係数（非負）。省略時 1。
   * 「その国では個人差が小さい / 大きい」を表す（例: 母語話者の subculture は
   * 全員が共有しているので分散が小さい）。
   */
  sdScale?: number
}

/** `AudiencePresetParams` の構造を保ったまま、末端を `DistributionDelta` に置き換える */
export type DeltaOf<T> = T extends NumericDistribution
  ? DistributionDelta
  : { [K in keyof T]?: DeltaOf<T[K]> }

/**
 * 国・言語圏プリセットが持つ差分。
 *
 * `ageBand` / `gender` は**対象外**である。カテゴリ重みへの差分は正規化を伴い
 * 意味が定まらないうえ、既存の国別 5 種はどれもこの 2 つを触っていない
 * （＝この 2 フィールドに限っては担当の分離が実際に成立している）。
 * 年齢・性別構成はタイプ側の担当として残す。
 */
export type RegionPresetDeltas = {
  [K in Exclude<keyof AudiencePresetParams, 'ageBand' | 'gender'>]?: DeltaOf<
    AudiencePresetParams[K]
  >
}

/** 国・言語圏プリセット（観客タイプに重ねて使う。単体では観客を生成できない） */
export interface RegionPreset {
  id: string
  name: string
  description: string
  /**
   * 言語に依存しない差分（嗜好・表出・ジャンル等）。
   * `knowledgeProfile.subculture` は**含めない**（下の `subcultureByLanguage` が担当）。
   */
  deltas: RegionPresetDeltas
  /**
   * 台本の言語ごとの `knowledgeProfile.subculture` 差分（docs/deviations.md DV39）。
   *
   * `subculture` は「**その台本が前提とする言語文化**への親しみ」であり、
   * どの言語かを指定しないと値が決まらない量である。したがって言語非依存の
   * `deltas` ではなくここに置く。キーは `metadata.language` の正規化済みタグ
   * （'ja' / 'en' 等）。**未収録の言語は差分なし**＝タイプ側の値のまま。
   *
   * これが無かった頃は `subculture` を「日本語文脈への親しみ」と読む運用に依存しており、
   * 英語の同音異義に依存する台本で「日本の観客が最も理解できる」という逆転が
   * 実測された（DV39）。
   */
  subcultureByLanguage: Partial<Record<string, DistributionDelta>>
  /**
   * Erin Meyer 「Culture Map」の相対順位から導いた差分（docs/culture_map_deltas.md）。
   *
   * `deltas` とは**物理的に分けて持つ**。理由は 2 つ:
   * 1. `deltas` は DV34 で機械的に置いた初期値で、出所が「作った時の勘」である。
   *    Culture Map 由来の値と混ぜると、どの数字がどの根拠から来たのかが追えなくなる。
   * 2. このフィールドを外すだけで校正前後を A/B 比較できる（本番フラグが要らない）。
   *
   * 合成時は**同じフィールドを上書きする（加算しない）**。`deltas.expressiveness` と
   * ここの `expressiveness` は「その国は表出的か」という**同じ主張**を別の値で言って
   * いるので、足すと二重計上になる。上書きは `DistributionDelta` の**プロパティ単位**で、
   * `deltaMean` だけ書けば `deltas` 側の `sdScale` は残る（Culture Map からは順位しか
   * 取れず、分散について主張できる根拠が無いため）。
   *
   * **転用そのものが仮説である。** Culture Map はビジネス上の協働について測ったもので、
   * 「客席での笑いの表出」を測ったものではない。順位が笑いにもそのまま効くという保証は
   * どこにも無い。採用しなかった軸と理由は `composeAudience.ts` の
   * `resolveCultureMapDeltas` 付近を参照。
   */
  cultureMapDeltas?: RegionPresetDeltas
}

export interface AudiencePreset {
  id: string
  name: string
  description: string
  /** 各 trait の分布指定からseed 付き RNG でサンプルする */
  paramDistributions: AudiencePresetParams
}

export interface VenuePreset {
  id: string
  name: string
  description: string
  traits: VenueTraits
  initialState: Partial<VenueState>
}

/** 完全オリジナルの台本のみ同梱する（docs/product_spec.md §7） */
export interface ScriptPreset {
  id: string
  name: string
  script: Script
}
