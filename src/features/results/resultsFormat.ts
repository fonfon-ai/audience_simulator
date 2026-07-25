/**
 * Results 画面の整形ヘルパーと指標 ⓘ 辞書（docs/ui_design.md §0/§3）。
 * S11 の完了条件「指標ⓘ辞書完備」に対応し、各指標に **意味 / 計算方法 / 前提となる仮定 /
 * 解釈上の注意** の 4 項目（ui_design §0）を持たせる。
 * 文言本体は src/i18n/dictionaries/ja/results.ts に集約し（P2-2）、ここでは
 * `key`（データ結合用・非文言）と結びつけた列定義の形へ組み立てるだけにする。
 * `info` は `{ ja: MetricInfo }` の形（将来 `{ ja, en }` にできる。ui_design §6）。
 */
import type { EventMetrics, NoLaughReason, ScriptMetrics } from '../../simulation/models/types'
import { ja } from '../../i18n/dictionaries/ja'
import type { MetricInfo } from '../../i18n/dictionaries/ja/results'

export type { MetricInfo }

/** MetricInfo の locale 別ラップ（現状 ja のみ。docs/i18n.md 参照） */
export interface LocalizedMetricInfo {
  ja: MetricInfo
}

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

/** イベント別 8 指標（列定義 + 4 項目 ⓘ） */
export const EVENT_METRIC_COLUMNS: {
  key: keyof Omit<EventMetrics, 'eventId'>
  label: string
  info: LocalizedMetricInfo
}[] = (Object.keys(ja.results.eventMetrics) as (keyof typeof ja.results.eventMetrics)[]).map((key) => ({
  key,
  label: ja.results.eventMetrics[key].label,
  info: { ja: ja.results.eventMetrics[key].info },
}))

/**
 * オブジェクトの全キーを `{ ja: value }` でラップする。戻り値の型はキー集合 K をそのまま
 * 引き継ぐため（`as` キャストなし）、呼び出し側の型注釈と不一致であれば tsc がコンパイル
 * エラーで検出する（辞書からキーが抜けた場合に実行時クラッシュへ倒れることを防ぐ。P2-2 レビュー指摘）。
 */
function localizeAll<K extends string, V>(source: Record<K, V>): Record<K, { ja: V }> {
  const out = {} as Record<K, { ja: V }>
  for (const key of Object.keys(source) as K[]) out[key] = { ja: source[key] }
  return out
}

/** 台本構成 10 指標の 4 項目 ⓘ */
export const SCRIPT_METRIC_INFO: Record<keyof ScriptMetrics, LocalizedMetricInfo> = localizeAll(
  ja.results.scriptMetrics,
)

/** 笑わなかった理由（NoLaughReason 7 分類）の日本語ラベル・説明・色 */
export const NO_LAUGH_REASONS: { key: NoLaughReason; label: string; hint: string; color: string }[] = [
  { key: 'notAttending', color: '#9aa4af', ...ja.results.noLaughReason.reasons.notAttending },
  { key: 'notPerceived', color: '#b6c2cf', ...ja.results.noLaughReason.reasons.notPerceived },
  { key: 'notUnderstood', color: '#8250df', ...ja.results.noLaughReason.reasons.notUnderstood },
  { key: 'understoodNotAmused', color: '#57606a', ...ja.results.noLaughReason.reasons.understoodNotAmused },
  { key: 'offended', color: '#b91c1c', ...ja.results.noLaughReason.reasons.offended },
  { key: 'suppressed', color: '#1f6feb', ...ja.results.noLaughReason.reasons.suppressed },
  { key: 'fatigued', color: '#d4a72c', ...ja.results.noLaughReason.reasons.fatigued },
]

/** セグメント軸の日本語ラベル */
export const SEGMENT_AXIS_LABELS: Record<string, string> = ja.results.segmentAxisLabels

/** セグメント指標の ⓘ（イベント別と同じ指標のためそれを流用＋n の注意） */
export const SEGMENT_METRIC_INFO: {
  comprehension: LocalizedMetricInfo
  expression: LocalizedMetricInfo
  intensity: LocalizedMetricInfo
} = {
  comprehension: { ja: ja.results.segmentMetrics.comprehension },
  expression: { ja: ja.results.segmentMetrics.expression },
  intensity: { ja: ja.results.segmentMetrics.intensity },
}

/** n<5 は「参考値」バッジ対象（docs/ui_design.md §3） */
export const SMALL_SEGMENT_THRESHOLD = 5
