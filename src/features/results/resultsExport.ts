/**
 * Results のエクスポート（docs/ui_design.md §3、product_spec F11）。
 * result JSON（完全）と CSV（eventMetrics / segmentMetrics）を文字列で組み立てる純関数。
 */
import type { SimulationResult } from '../../simulation/models/types'

/** result 全体を JSON 文字列に（2 スペースインデント） */
export function resultJson(result: SimulationResult): string {
  return JSON.stringify(result, null, 2)
}

/** CSV セル: null/undefined は空欄、それ以外は文字列化（数値は full precision） */
function cell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  const s = String(value)
  // 値に , " 改行が含まれる場合のみ引用（ID/数値は通常不要だが防御的に）
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function toCsv(header: readonly string[], rows: readonly (string | number | null)[][]): string {
  const lines = [header.join(',')]
  for (const row of rows) lines.push(row.map(cell).join(','))
  return lines.join('\n')
}

/**
 * eventMetrics を CSV に（1 行 = 1 イベント）。
 * 文ごとの笑いの判定線（metric.eventLaughThreshold、0.12.0）か群衆モデル（1.2.0 から）の実行だけ、末尾に eventLaughed（1/0）列を足す。
 */
export function eventMetricsCsv(result: SimulationResult): string {
  const header = [
    'eventId',
    'attentionRate',
    'comprehensionRate',
    'amusementRate',
    'expressedLaughRate',
    'averageLaughIntensity',
    'socialContagionShare',
    'confusionRate',
    'offenseRate',
  ]
  const withLaughed = result.eventMetrics.some((m) => m.eventLaughed !== undefined)
  if (withLaughed) header.push('eventLaughed')
  const rows = result.eventMetrics.map((m) => {
    const row: (string | number | null)[] = [
      m.eventId,
      m.attentionRate,
      m.comprehensionRate,
      m.amusementRate,
      m.expressedLaughRate,
      m.averageLaughIntensity,
      m.socialContagionShare,
      m.confusionRate,
      m.offenseRate,
    ]
    if (withLaughed) row.push(m.eventLaughed == null ? null : m.eventLaughed ? 1 : 0)
    return row
  })
  return toCsv(header, rows)
}

/** segmentMetrics を CSV に（1 行 = 1 セグメント） */
export function segmentMetricsCsv(result: SimulationResult): string {
  const header = [
    'axis',
    'segmentKey',
    'n',
    'comprehensionRate',
    'expressedLaughRate',
    'meanIntensity',
    'disengagement',
  ]
  const rows = result.segmentMetrics.map((s) => [
    s.axis,
    s.segmentKey,
    s.n,
    s.comprehensionRate,
    s.expressedLaughRate,
    s.meanIntensity,
    s.disengagement,
  ])
  return toCsv(header, rows)
}

/** ダウンロード用ファイル名 */
export function resultFileName(
  result: SimulationResult,
  kind: 'json' | 'events' | 'segments',
): string {
  const safeId = result.config.scriptId.replace(/[^a-zA-Z0-9_-]/g, '_')
  const seed = result.config.seed
  switch (kind) {
    case 'json':
      return `cas-result-${safeId}-seed${seed}.json`
    case 'events':
      return `cas-eventMetrics-${safeId}-seed${seed}.csv`
    case 'segments':
      return `cas-segmentMetrics-${safeId}-seed${seed}.csv`
    default:
      return `cas-result-${safeId}.txt`
  }
}
