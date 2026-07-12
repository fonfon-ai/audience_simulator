/**
 * Results 画面の整形ヘルパーと指標 ⓘ 辞書（docs/ui_design.md §3、§0）。
 * S11 の完了条件「指標ⓘ辞書完備」に対応する簡易辞書（意味 + 解釈上の注意）。
 */
import type { EventMetrics, NoLaughReason, ScriptMetrics } from '../../simulation/models/types'

/** 0..1 を % 表記（null は「—」） */
export function pct(value: number | null | undefined): string {
  return value == null ? '—' : `${Math.round(value * 100)}%`
}

/** 数値を小数 n 桁（null は「—」） */
export function num(value: number | null | undefined, digits = 2): string {
  return value == null ? '—' : value.toFixed(digits)
}

/** 秒表記（null は「—」） */
export function sec(value: number | null | undefined): string {
  return value == null ? '—' : `${value.toFixed(1)}s`
}

/** イベント別 8 指標の列定義（表示順・ラベル・説明） */
export const EVENT_METRIC_COLUMNS: {
  key: keyof Omit<EventMetrics, 'eventId'>
  label: string
  hint: string
}[] = [
  { key: 'attentionRate', label: '注意', hint: '注意が向いていた観客の割合。分母は観客総数。' },
  { key: 'comprehensionRate', label: '理解', hint: 'ネタを理解できた観客の割合。低いと「理解低下」区間。' },
  { key: 'amusementRate', label: 'おかしみ', hint: '内的おかしみ amusement が閾値以上だった割合（社会影響前）。' },
  { key: 'expressedLaughRate', label: '表出', hint: '実際に声・表情に出して笑った観客の割合。' },
  {
    key: 'averageLaughIntensity',
    label: '平均強度',
    hint: '表出した観客の平均笑い強度（分母は表出者数）。',
  },
  {
    key: 'socialContagionShare',
    label: 'つられ',
    hint: '表出者のうち社会項の寄与が 0.5 超（つられ笑い寄り）の割合。',
  },
  { key: 'confusionRate', label: '混乱', hint: '理解できなかった観客の割合。高い行は要注意。' },
  { key: 'offenseRate', label: '不快', hint: '不快が上回った観客の割合。高い行は要注意。' },
]

/**
 * 台本構成指標の説明（ⓘ 用）。
 * 「笑いが起きている」= 観客の約 10% 以上が同時に笑っている状態（表出者比率ベース。DV17）。
 */
export const SCRIPT_METRIC_HINTS: Record<keyof ScriptMetrics, string> = {
  timeToFirstLaugh: '観客の約 10% 以上が初めて同時に笑った時刻（つかみの速さ）。',
  laughDensity: '台本全体のうち「観客の約 10% 以上が笑っていた」時間の比率。',
  maximumLaughPeak: '同時に笑った観客の割合の最大値とその時刻（一番ウケた瞬間）。',
  sustainedLaughterDuration: '観客の約 10% 以上が笑っている状態が最も長く続いた時間（畳みかけの持続）。',
  longestDrySpell: '観客の約 10% 未満しか笑っていない状態が最も長く続いた区間（＝中だるみ）。',
  setupEfficiency: 'setup 系イベントの総時間あたりの後続 joke 群の amusement 総量。',
  callbackLift: 'callback の反実仮想比較による推定効果（同一 seed で参照無しと比較した差。A13）。',
  escalationStrength: 'escalation 連鎖内での laughIntensity の勾配（畳みかけの効き）。',
  pacingVariation: 'イベント間隔と笑いカーブの分散指標（テンポの揺らぎ）。',
  cognitiveLoadCurve: '平均処理負荷の時系列（グラフ用）。',
  audienceFatigueCurve: '平均疲労の時系列（グラフ用）。',
  endingLift: '終盤 20% の平均笑い量 ÷ 全体平均（>1 で尻上がり）。',
}

/** 笑わなかった理由（NoLaughReason 7 分類）の日本語ラベルと色 */
export const NO_LAUGH_REASONS: { key: NoLaughReason; label: string; color: string }[] = [
  { key: 'notAttending', label: '注意逸れ', color: '#9aa4af' },
  { key: 'notPerceived', label: '聞き取れず', color: '#b6c2cf' },
  { key: 'notUnderstood', label: '理解できず', color: '#8250df' },
  { key: 'understoodNotAmused', label: '理解したが不発', color: '#57606a' },
  { key: 'offended', label: '不快', color: '#b91c1c' },
  { key: 'suppressed', label: '抑制（声に出さず）', color: '#1f6feb' },
  { key: 'fatigued', label: '疲労・飽和', color: '#d4a72c' },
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

/** n<5 は「参考値」バッジ対象（docs/ui_design.md §3） */
export const SMALL_SEGMENT_THRESHOLD = 5
