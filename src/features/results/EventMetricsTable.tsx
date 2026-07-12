import type { ReactElement } from 'react'
import { InfoTip } from '../../components/InfoTip'
import type { EventMetrics, ScriptEvent } from '../../simulation/models/types'
import { EVENT_METRIC_COLUMNS, pct } from './resultsFormat'

const CONFUSION_HIGH = 0.4
const OFFENSE_HIGH = 0.05

/** イベント別反応表（F10・局所 8 指標、docs/ui_design.md §3） */
export function EventMetricsTable({
  eventMetrics,
  events,
  selectedEventId,
  onSelectEvent,
}: {
  eventMetrics: EventMetrics[]
  events: ScriptEvent[]
  selectedEventId: string | null
  onSelectEvent: (id: string | null) => void
}): ReactElement {
  const textById = new Map(events.map((e) => [e.id, e]))

  return (
    <div className="table-scroll">
      <table className="event-metrics-table">
        <thead>
          <tr>
            <th scope="col">イベント</th>
            {EVENT_METRIC_COLUMNS.map((col) => (
              <th key={col.key} scope="col">
                {col.label}
                <InfoTip label={col.label}>{col.hint}</InfoTip>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {eventMetrics.map((m) => {
            const ev = textById.get(m.eventId)
            const flagged =
              (m.confusionRate != null && m.confusionRate >= CONFUSION_HIGH) ||
              (m.offenseRate != null && m.offenseRate >= OFFENSE_HIGH)
            const selected = m.eventId === selectedEventId
            return (
              <tr
                key={m.eventId}
                className={`${flagged ? 'row-flagged' : ''}${selected ? ' row-selected' : ''}`}
              >
                <td>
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
                {EVENT_METRIC_COLUMNS.map((col) => (
                  <td key={col.key} className="metric-cell">
                    {pct(m[col.key])}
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
