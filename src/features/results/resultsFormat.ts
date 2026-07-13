/**
 * Results 画面の整形ヘルパーと指標 ⓘ 辞書（docs/ui_design.md §0/§3）。
 * S11 の完了条件「指標ⓘ辞書完備」に対応し、各指標に **意味 / 計算方法 / 前提となる仮定 /
 * 解釈上の注意** の 4 項目（ui_design §0）を持たせる。
 */
import type { EventMetrics, NoLaughReason, ScriptMetrics } from '../../simulation/models/types'

/** 0..1 を % 表記（null は「—」） */
export function pct(value: number | null | undefined): string {
  return value == null ? '—' : `${Math.round(value * 100)}%`
}

/**
 * 0..1 を小数 1 桁の % 表記（null は「—」）。整数 % だと潰れる小さな差
 * （A/B ペア差分・SD・パーセンタイル）を残すための高粒度版。
 */
export function pct1(value: number | null | undefined): string {
  return value == null ? '—' : `${(value * 100).toFixed(1)}%`
}

/** 数値を小数 n 桁（null は「—」） */
export function num(value: number | null | undefined, digits = 2): string {
  return value == null ? '—' : value.toFixed(digits)
}

/** 秒表記（null は「—」） */
export function sec(value: number | null | undefined): string {
  return value == null ? '—' : `${value.toFixed(1)}s`
}

/** 指標 ⓘ の 4 項目（ui_design §0） */
export interface MetricInfo {
  /** 意味 */
  meaning: string
  /** 計算方法 */
  method: string
  /** 前提となる仮定 */
  assumption: string
  /** 解釈上の注意 */
  caution: string
}

const RATE_ASSUMPTION = '分母は観客総数。分母 0（観客 0 人等）は 0 と区別して null（—）。'

/** イベント別 8 指標（列定義 + 4 項目 ⓘ） */
export const EVENT_METRIC_COLUMNS: {
  key: keyof Omit<EventMetrics, 'eventId'>
  label: string
  info: MetricInfo
}[] = [
  {
    key: 'attentionRate',
    label: '注意',
    info: {
      meaning: 'そのイベントで舞台に注意が向いていた観客の割合。',
      method: 'attention が閾値以上の観客数 ÷ 観客総数。',
      assumption: RATE_ASSUMPTION,
      caution: '低いと以降の理解・表出が伸びない前提条件になる。',
    },
  },
  {
    key: 'comprehensionRate',
    label: '理解',
    info: {
      meaning: 'ネタを理解できた観客の割合。',
      method: 'understood=true の観客数 ÷ 観客総数。',
      assumption: RATE_ASSUMPTION,
      caution: '低い行は「理解低下」区間。理解しても笑うとは限らない（表出と別指標）。',
    },
  },
  {
    key: 'amusementRate',
    label: 'おかしみ',
    info: {
      meaning: '内的な「おかしい」と感じた観客の割合（社会影響を受ける前）。',
      method: 'amusement ≥ θ（既定 0.35）の観客数 ÷ 観客総数。',
      assumption: RATE_ASSUMPTION + ' θ は恣意的較正値。',
      caution: '内的評価であり、声・表情に出すか（表出）は抑制・社会項で変わる。',
    },
  },
  {
    key: 'expressedLaughRate',
    label: '表出',
    info: {
      meaning: '実際に声・表情に出して笑った観客の割合。',
      method: 'laughed=true の観客数 ÷ 観客総数。',
      assumption: RATE_ASSUMPTION,
      caution: 'おかしみと表出の差が「理解したが声に出さない（抑制）」を示す。',
    },
  },
  {
    key: 'averageLaughIntensity',
    label: '平均強度',
    info: {
      meaning: '表出した観客の平均的な笑いの強さ（0〜1）。',
      method: '表出者の laughIntensity の平均。',
      assumption: '分母は**表出者数**（観客総数ではない）。表出 0 人なら null。',
      caution: '少人数が強く笑うと高くなる。表出率と併せて読む。',
    },
  },
  {
    key: 'socialContagionShare',
    label: 'つられ',
    info: {
      meaning: '表出者のうち「つられ笑い寄り」（社会項の寄与が大きい）の割合。',
      method: '表出者のうち socialContagionContribution > 0.5 の割合。',
      assumption: '分母は表出者数。会場の笑いが個人の表出を後押しした度合いのモデル値。',
      caution: '高いほど自発でなく場の空気で笑っている解釈。境界 0.5 は較正値。',
    },
  },
  {
    key: 'confusionRate',
    label: '混乱',
    info: {
      meaning: '理解できなかった観客の割合。',
      method: 'notUnderstood の観客数 ÷ 観客総数（= 1 − 理解率 に相当）。',
      assumption: RATE_ASSUMPTION,
      caution: '高い行はハイライト。文化・知識依存の高いネタで上がりやすい。',
    },
  },
  {
    key: 'offenseRate',
    label: '不快',
    info: {
      meaning: '不快感が面白さを上回った観客の割合。',
      method: 'offended（offense > amusement 等）の観客数 ÷ 観客総数。',
      assumption: RATE_ASSUMPTION + ' 不快の感じ方はプリセットの仮定。',
      caution: '高い行はハイライト。攻撃性・気まずさの高いネタで上がる。',
    },
  },
]

const FRACTION_NOTE = '「笑いが起きている」= 観客の約 10% 以上が同時に笑っている状態（表出者比率ベース。DV17）。'

/** 台本構成 10 指標の 4 項目 ⓘ */
export const SCRIPT_METRIC_INFO: Record<keyof ScriptMetrics, MetricInfo> = {
  timeToFirstLaugh: {
    meaning: 'つかみの速さ。最初に会場が笑った時刻。',
    method: 'laughersFraction（笑っている観客の割合）が初めて閾値（既定 10%）を超えた時刻。',
    assumption: FRACTION_NOTE,
    caution: '一度も超えなければ null。短いほど早くウケた。',
  },
  laughDensity: {
    meaning: '公演中どれだけの時間、会場が笑っていたか（笑いの密度）。',
    method: 'laughersFraction が閾値超えだった tick 数 ÷ 全 tick 数（= 時間比率）。',
    assumption: FRACTION_NOTE + ' 対象は台本尺 [0, durationSeconds]。',
    caution: '短いバースト型の笑いでは小さめに出る。標準で 0.02〜0.05 程度。',
  },
  maximumLaughPeak: {
    meaning: '一番ウケた瞬間（最も多くの観客が同時に笑った割合とその時刻）。',
    method: 'laughersFraction の最大値と、その時刻。',
    assumption: FRACTION_NOTE,
    caution: '値は「同時に笑った観客の割合」。閾値には依存しない生の最大値。',
  },
  sustainedLaughterDuration: {
    meaning: '畳みかけの持続。笑いが最も長く続いた時間。',
    method: 'laughersFraction が閾値超えのまま連続した最長時間（秒）。',
    assumption: FRACTION_NOTE,
    caution: '一発の大きさでなく「続いたか」を見る。',
  },
  longestDrySpell: {
    meaning: '最長の中だるみ。会場が最も長く笑っていなかった区間。',
    method: 'laughersFraction が閾値未満のまま連続した最長区間（台本尺内、秒と区間）。',
    assumption: FRACTION_NOTE + ' 対象は台本尺内（公演後の余韻は除外）。',
    caution: '長い中だるみは構成上の弱点候補。冒頭のつかみ前も含まれる。',
  },
  setupEfficiency: {
    meaning: 'フリ（setup 系）の効率。振りの時間あたりにどれだけ笑いを生んだか。',
    method: 'Σ(joke 系イベントの amusement) ÷ Σ(setup 系イベントの duration)。',
    assumption: 'joke 系 = joke/tsukkomi/callback/reveal/escalation/actOut、setup 系 = setup/premise/exposition。時間的前後は問わない。',
    caution: '大きいほど短い振りで多くの笑いを生んだ解釈。setup が無いと null。',
  },
  callbackLift: {
    meaning: 'callback（伏線回収）がどれだけ笑いを底上げしたかの推定。',
    method: '反実仮想比較。同一 seed で「callback あり」と「callback 無し」を再評価した amusement の差の平均（A13）。',
    assumption: '参照が無い場合との差分を決定的に計算した推定値。Stage4〜6 の純関数再評価（DV14）。',
    caution: '実測でなくモデル上の推定。callback イベントが無ければ null。',
  },
  escalationStrength: {
    meaning: '畳みかけ（escalation）の効き。連鎖内で笑いが増していったか。',
    method: 'escalation イベント列での laughIntensity 平均の勾配（末尾−先頭 ÷ 区間数）。',
    assumption: 'escalation イベントが 2 つ以上必要。',
    caution: '正で盛り上がり、負で失速。台本に escalation が無ければ null。',
  },
  pacingVariation: {
    meaning: 'テンポの揺らぎ。笑い量の時系列がどれだけ上下したか。',
    method: 'laughersFraction 曲線の標準偏差。',
    assumption: '笑い量カーブのばらつきのみを見る（イベント間隔そのものは使わない）。',
    caution: '大きいほど山谷が激しい。平坦だと小さい。',
  },
  cognitiveLoadCurve: {
    meaning: '観客の平均的な処理負荷の時系列（グラフ用）。',
    method: '各 tick の全観客 comprehensionLoad の平均。',
    assumption: '個人の内部状態の平均。',
    caution: '高いほど理解に負荷。表示用の補助データ。',
  },
  audienceFatigueCurve: {
    meaning: '観客の平均的な疲労の時系列（グラフ用）。',
    method: '各 tick の全観客 fatigue の平均。',
    assumption: '個人の内部状態の平均。',
    caution: '終盤に上がりやすい。表示用の補助データ。',
  },
  endingLift: {
    meaning: '尻上がり度。終盤に向けて盛り上がったか。',
    method: '終盤 20%（時刻 ≥ 0.8×尺）の laughersFraction 平均 ÷ 全体平均。',
    assumption: FRACTION_NOTE + ' 対象は台本尺内。',
    caution: '>1 で尻上がり、<1 で失速。全体平均 0 なら null。',
  },
}

/** 笑わなかった理由（NoLaughReason 7 分類）の日本語ラベル・説明・色 */
export const NO_LAUGH_REASONS: { key: NoLaughReason; label: string; hint: string; color: string }[] =
  [
    { key: 'notAttending', label: '注意逸れ', hint: 'そもそも注意が舞台に向いていなかった。', color: '#9aa4af' },
    { key: 'notPerceived', label: '聞き取れず', hint: '発話が聞き取れない／見えない状態だった。', color: '#b6c2cf' },
    { key: 'notUnderstood', label: '理解できず', hint: '内容を理解できなかった（理解の 4 区別の 1 つ）。', color: '#8250df' },
    {
      key: 'understoodNotAmused',
      label: '理解したが不発',
      hint: '理解はしたが面白いと感じなかった（4 区別）。',
      color: '#57606a',
    },
    { key: 'offended', label: '不快', hint: '不快が面白さを上回った。', color: '#b91c1c' },
    { key: 'suppressed', label: '抑制', hint: '面白いが声・表情に出さなかった（4 区別）。', color: '#1f6feb' },
    { key: 'fatigued', label: '疲労・飽和', hint: '疲労・飽和で反応が鈍った。', color: '#d4a72c' },
  ]

/** セグメント軸の日本語ラベル */
export const SEGMENT_AXIS_LABELS: Record<string, string> = {
  ageBand: '年齢帯',
  gender: '性別',
  comedyExposure: 'お笑い経験',
  humorPreference: '嗜好',
  genrePreference: 'ジャンル選好',
  performerFamiliarity: '演者馴染み',
}

/** セグメント指標の ⓘ（イベント別と同じ指標のためそれを流用＋n の注意） */
export const SEGMENT_METRIC_INFO: { comprehension: MetricInfo; expression: MetricInfo; intensity: MetricInfo } =
  {
    comprehension: {
      meaning: 'そのセグメントで理解できた観客の割合。',
      method: 'セグメント内 understood=true ÷ セグメント人数 n。',
      assumption: '分母はセグメント人数 n。',
      caution: 'n が小さいと不安定（n<5 は「参考値」）。',
    },
    expression: {
      meaning: 'そのセグメントで表出して笑った観客の割合。',
      method: 'セグメント内 laughed=true ÷ セグメント人数 n。',
      assumption: '分母はセグメント人数 n。',
      caution: 'n が小さいと不安定（n<5 は「参考値」）。',
    },
    intensity: {
      meaning: 'そのセグメントの平均的な笑いの強さ。',
      method: 'セグメント内表出者の平均強度。',
      assumption: '属性ごとの差はプリセット上の仮定であり実在集団の性質ではない。',
      caution: 'n が小さいと不安定（n<5 は「参考値」）。',
    },
  }

/** n<5 は「参考値」バッジ対象（docs/ui_design.md §3） */
export const SMALL_SEGMENT_THRESHOLD = 5
