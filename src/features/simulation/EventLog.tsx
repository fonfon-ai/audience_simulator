import { useMemo, useState, type ReactElement } from 'react'
import type { EventMetrics, ScriptEvent } from '../../simulation/models/types'
import { currentEventAt, type PlaybackModel } from '../../simulation/playback'
import { useT } from '../../i18n/locale'
import { formatMmSs } from './display'

type LogFilter = 'all' | 'laughed' | 'lowComprehension' | 'offended' | 'performerChange'

const FILTER_KEYS: LogFilter[] = ['all', 'laughed', 'lowComprehension', 'offended', 'performerChange']

const LAUGH_MIN = 0.15
const COMPREHENSION_LOW = 0.6
const OFFENSE_MIN = 0.05
const PERFORMER_DELTA = 0.02

interface LogEntry {
  event: ScriptEvent
  metrics: EventMetrics | undefined
  performerChanged: boolean
}

function pct(value: number | null | undefined): string {
  return value == null ? '—' : `${Math.round(value * 100)}%`
}

function buildEntries(model: PlaybackModel): LogEntry[] {
  const emById = new Map(model.result.eventMetrics.map((m) => [m.eventId, m]))
  const trace = model.result.performerTrace
  const lastTick = trace.length - 1
  return model.events.map((event) => {
    const metrics = emById.get(event.id)
    let performerChanged = false
    if (event.performerId != null && lastTick >= 0) {
      const startTick = Math.max(0, Math.min(lastTick, Math.round(event.startTime / model.tickSeconds)))
      const endTick = Math.max(
        0,
        Math.min(lastTick, Math.round((event.startTime + event.duration) / model.tickSeconds)),
      )
      const s = trace[startTick]?.find((p) => p.performerId === event.performerId)
      const e = trace[endTick]?.find((p) => p.performerId === event.performerId)
      if (s !== undefined && e !== undefined) {
        performerChanged =
          Math.abs(e.confidence - s.confidence) >= PERFORMER_DELTA ||
          Math.abs(e.momentum - s.momentum) >= PERFORMER_DELTA
      }
    }
    return { event, metrics, performerChanged }
  })
}

function matchesFilter(entry: LogEntry, filter: LogFilter): boolean {
  const m = entry.metrics
  switch (filter) {
    case 'all':
      return true
    case 'laughed':
      return m?.expressedLaughRate != null && m.expressedLaughRate >= LAUGH_MIN
    case 'lowComprehension':
      return m?.comprehensionRate != null && m.comprehensionRate < COMPREHENSION_LOW
    case 'offended':
      return m?.offenseRate != null && m.offenseRate >= OFFENSE_MIN
    case 'performerChange':
      return entry.performerChanged
    default:
      return true
  }
}

/** Simulation イベントログ（F8、docs/ui_design.md §2） */
export function EventLog({
  model,
  displayTick,
}: {
  model: PlaybackModel
  displayTick: number
}): ReactElement {
  const t = useT()
  const el = t.simulation.eventLog
  const [filter, setFilter] = useState<LogFilter>('all')
  const entries = useMemo(() => buildEntries(model), [model])
  const shown = entries.filter((e) => matchesFilter(e, filter))
  const currentTime = displayTick * model.tickSeconds
  // VenueView/Inspector と同じ「time 以下で最後に開始したイベント」を現在行とする（S10レビュー #8）
  const currentEventId = currentEventAt(model.events, currentTime)?.id ?? null

  return (
    <div className="setup-panel event-log" aria-labelledby="event-log-heading">
      <h3 id="event-log-heading">{el.heading}</h3>
      <div className="log-filters" role="group" aria-label={el.filterGroupAriaLabel}>
        {FILTER_KEYS.map((key) => (
          <button
            type="button"
            key={key}
            className={`btn btn-small${key === filter ? ' btn-primary' : ''}`}
            aria-pressed={key === filter}
            onClick={() => setFilter(key)}
          >
            {el.filterLabels[key]}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="field-hint">{el.emptyHint}</p>
      ) : (
        <ul className="log-list">
          {shown.map((entry) => {
            const { event, metrics } = entry
            const isCurrent = event.id === currentEventId
            return (
              <li key={event.id} className={`log-item${isCurrent ? ' log-item--current' : ''}`}>
                <span className="log-time">[{formatMmSs(event.startTime)}]</span>{' '}
                <span className="event-badge">{event.eventType}</span>{' '}
                <span className="log-text">『{event.text || t.simulation.silenceFallback}』</span>
                <span className="log-metrics">
                  {el.logMetricsLine(pct(metrics?.expressedLaughRate), pct(metrics?.comprehensionRate))}
                  {metrics?.offenseRate != null && metrics.offenseRate >= OFFENSE_MIN
                    ? el.offenseSuffix(pct(metrics.offenseRate))
                    : ''}
                  {entry.performerChanged ? el.performerChangeSuffix : ''}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
