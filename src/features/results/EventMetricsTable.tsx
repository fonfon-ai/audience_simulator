import type { ReactElement } from 'react'
import type { EventMetrics, ScriptEvent } from '../../simulation/models/types'
import { useT } from '../../i18n/locale'
import { InfoTip } from '../../components/InfoTip'
import { EVENT_METRIC_COLUMNS, pct, pct1 } from './resultsFormat'
import { MetricInfoTip } from './MetricInfoTip'

const CONFUSION_HIGH = 0.4
/**
 * 群衆モデルでは意味を持たない指標（1.2.0、DV48）。群衆の判定は笑わなかった人をみな「理解したが笑わない」に寄せ、
 * つられも 0 にするので、注意・つられ・混乱・不快は見かけの値になる。表では「—」にする。
 */
const CROWD_NOT_MEANINGFUL = new Set(['attentionRate', 'socialContagionShare', 'confusionRate', 'offenseRate'])
const OFFENSE_HIGH = 0.05

/** イベント別反応表（F10・局所 8 指標、docs/ui_design.md §3） */
export function EventMetricsTable({
  eventMetrics,
  events,
  selectedEventId,
  onSelectEvent,
  expectedById,
}: {
  eventMetrics: EventMetrics[]
  events: ScriptEvent[]
  selectedEventId: string | null
  onSelectEvent: (id: string | null) => void
  /** 群衆モデルの笑いの見込み（期待値）。群衆モデルのときだけ渡す（1.0.0、DV46） */
  expectedById?: ReadonlyMap<string, number>
}): ReactElement {
  const t = useT()
  const textById = new Map(events.map((e) => [e.id, e]))
  const crowdMode = expectedById !== undefined

  return (
    <div className="table-scroll">
      {crowdMode ? (
        <p className="field-hint" role="note">
          {t.results.eventMetricsTable.crowdNotMeaningfulNote}
        </p>
      ) : null}
      <table className="event-metrics-table">
        <thead>
          <tr>
            <th scope="col">{t.results.eventMetricsTable.eventColumnHeader}</th>
            {expectedById !== undefined ? (
              <th scope="col">
                {t.results.eventMetricsTable.expectedColumnHeader}
                <InfoTip label={t.results.eventMetricsTable.expectedColumnHeader}>
                  {t.results.eventMetricsTable.expectedColumnInfo}
                </InfoTip>
              </th>
            ) : null}
            {EVENT_METRIC_COLUMNS.map((col) => {
              const label = t.results.eventMetrics[col.key].label
              return (
                <th key={col.key} scope="col">
                  {label}
                  <MetricInfoTip label={label} info={col.info} />
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {eventMetrics.map((m) => {
            const ev = textById.get(m.eventId)
            const flagged =
              !crowdMode &&
              ((m.confusionRate != null && m.confusionRate >= CONFUSION_HIGH) ||
                (m.offenseRate != null && m.offenseRate >= OFFENSE_HIGH))
            const selected = m.eventId === selectedEventId
            return (
              <tr
                key={m.eventId}
                className={`${flagged ? 'row-flagged' : ''}${selected ? ' row-selected' : ''}`}
              >
                <td>
                  {flagged ? (
                    <span
                      className="flag-marker"
                      title={t.results.eventMetricsTable.flagTitle}
                      aria-label={t.results.eventMetricsTable.flagAriaLabel}
                    >
                      ⚠
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className="linklike"
                    aria-pressed={selected}
                    onClick={() => onSelectEvent(selected ? null : m.eventId)}
                  >
                    <span className="event-badge">{ev?.eventType ?? '—'}</span>{' '}
                    {ev?.text ? ev.text.slice(0, 18) : m.eventId}
                  </button>
                </td>
                {expectedById !== undefined ? (
                  <td className="metric-cell">{pct1(expectedById.get(m.eventId) ?? null)}</td>
                ) : null}
                {EVENT_METRIC_COLUMNS.map((col) => (
                  <td key={col.key} className="metric-cell">
                    {crowdMode && CROWD_NOT_MEANINGFUL.has(col.key) ? '—' : pct(m[col.key])}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
