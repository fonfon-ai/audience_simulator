/**
 * Results 画面の整形ヘルパーと指標 ⓘ 辞書（docs/ui_design.md §0/§3）。
 * S11 の完了条件「指標ⓘ辞書完備」に対応し、各指標に **意味 / 計算方法 / 前提となる仮定 /
 * 解釈上の注意** の 4 項目（ui_design §0）を持たせる。
 * 文言本体は src/i18n/dictionaries/{ja,en}/results.ts に集約し（P2-2 / P2-3）、ここでは
 * `key`（データ結合用・非文言）と色・書式だけを持つ。ラベルは消費側が `t` から引き、
 * `info` は `{ ja, en }`（LocalizedMetricInfo）として MetricInfoTip が locale で選ぶ。
 */
import type { EventMetrics, NoLaughReason, ScriptMetrics } from '../../simulation/models/types'
import { dictionaries, LOCALES, type Dictionary, type Locale } from '../../i18n/dictionaries'
import type { MetricInfo } from '../../i18n/dictionaries/ja/results'

export type { MetricInfo }

/**
 * MetricInfo の locale 別ラップ（`{ ja, en }`。docs/i18n.md §3）。
 * MetricInfoTip が `useLocale()` で現在言語を選ぶため、ⓘ の内容は言語切替に即応する。
 * Locale が増えれば Record の要求キーも自動で増え、埋め忘れはコンパイルエラーになる。
 */
export type LocalizedMetricInfo = Record<Locale, MetricInfo>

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

/**
 * 全ロケールの辞書から MetricInfo を 1 つ選び `{ ja, en }` に束ねる。
 * `pick` は「辞書 → その言語の MetricInfo」を返す純関数。LOCALES を回すため、
 * ロケールが増えても呼び出し側の変更なしに全言語分が揃う。
 */
export function localizeMetricInfo(pick: (dict: Dictionary) => MetricInfo): LocalizedMetricInfo {
  const out = {} as LocalizedMetricInfo
  for (const locale of LOCALES) out[locale] = pick(dictionaries[locale])
  return out
}

/**
 * `Record<K, MetricInfo>` 形の辞書ノードを丸ごと `Record<K, LocalizedMetricInfo>` にする。
 * 戻り値の型はキー集合 K をそのまま引き継ぐため（`as` キャストなし）、呼び出し側の型注釈と
 * 不一致であれば tsc がコンパイルエラーで検出する（辞書からキーが抜けた場合に実行時
 * クラッシュへ倒れることを防ぐ。P2-2 レビュー指摘）。
 */
function localizeAll<K extends string>(
  pickNode: (dict: Dictionary) => Record<K, MetricInfo>,
): Record<K, LocalizedMetricInfo> {
  const jaNode = pickNode(dictionaries.ja)
  const out = {} as Record<K, LocalizedMetricInfo>
  for (const key of Object.keys(jaNode) as K[]) out[key] = localizeMetricInfo((dict) => pickNode(dict)[key])
  return out
}

/**
 * イベント別 8 指標の列定義（表示順 + 4 項目 ⓘ）。
 * ラベルは言語依存のためここには持たず、消費側が `t.results.eventMetrics[key].label` で引く。
 */
export const EVENT_METRIC_COLUMNS: {
  // eventLaughed（0.12.0、DV45）は割合ではない判定なので表の列にしない（CSV には出る）
  key: keyof Omit<EventMetrics, 'eventId' | 'eventLaughed'>
  info: LocalizedMetricInfo
}[] = (
  Object.keys(dictionaries.ja.results.eventMetrics) as (keyof typeof dictionaries.ja.results.eventMetrics)[]
).map((key) => ({
  key,
  info: localizeMetricInfo((dict) => dict.results.eventMetrics[key].info),
}))

/** 台本構成 10 指標の 4 項目 ⓘ */
export const SCRIPT_METRIC_INFO: Record<keyof ScriptMetrics, LocalizedMetricInfo> = localizeAll(
  (dict) => dict.results.scriptMetrics,
)

/**
 * 笑わなかった理由（NoLaughReason 7 分類）の表示順と色。
 * ラベル・説明は言語依存のため辞書側（`t.results.noLaughReason.reasons`）から引く。
 */
export const NO_LAUGH_REASONS: { key: NoLaughReason; color: string }[] = [
  { key: 'notAttending', color: '#9aa4af' },
  { key: 'notPerceived', color: '#b6c2cf' },
  { key: 'notUnderstood', color: '#8250df' },
  { key: 'understoodNotAmused', color: '#57606a' },
  { key: 'offended', color: '#b91c1c' },
  { key: 'suppressed', color: '#1f6feb' },
  { key: 'fatigued', color: '#d4a72c' },
]

/** セグメント指標の ⓘ（イベント別と同じ指標のためそれを流用＋n の注意） */
export const SEGMENT_METRIC_INFO: {
  comprehension: LocalizedMetricInfo
  expression: LocalizedMetricInfo
  intensity: LocalizedMetricInfo
} = {
  comprehension: localizeMetricInfo((dict) => dict.results.segmentMetrics.comprehension),
  expression: localizeMetricInfo((dict) => dict.results.segmentMetrics.expression),
  intensity: localizeMetricInfo((dict) => dict.results.segmentMetrics.intensity),
}

/** n<5 は「参考値」バッジ対象（docs/ui_design.md §3） */
export const SMALL_SEGMENT_THRESHOLD = 5
