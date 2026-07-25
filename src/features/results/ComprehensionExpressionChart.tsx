import type { ReactElement } from 'react'
import type { EventMetrics, ScriptEvent } from '../../simulation/models/types'
import { useT } from '../../i18n/locale'

/**
 * 理解率と表出笑い率の差（F10、docs/ui_design.md §3）。
 * イベント別に comprehensionRate（薄）と expressedLaughRate（濃）を重ね、
 * 「理解されたが笑いにならない」乖離を可視化する。
 * 各棒の数値はイベント別反応表（アクセシブルな表）にも同じ値がある。
 */
export function ComprehensionExpressionChart({
  eventMetrics,
  events,
}: {
  eventMetrics: EventMetrics[]
  events: ScriptEvent[]
}): ReactElement {
  const t = useT()
  const ce = t.results.comprehensionExpressionChart
  const labelById = new Map(events.map((e) => [e.id, t.results.screen.eventLabel(e.eventType, e.text.slice(0, 12))]))
  return (
    <div className="ce-chart" role="group" aria-label={ce.ariaLabel}>
      <div className="ce-legend">
        <span className="ce-legend-item">
          <span className="ce-swatch ce-comprehension" /> {ce.comprehensionLegend}
        </span>
        <span className="ce-legend-item">
          <span className="ce-swatch ce-expression" /> {ce.expressionLegend}
        </span>
      </div>
      <div className="ce-bars">
        {eventMetrics.map((m) => {
          const comp = m.comprehensionRate ?? 0
          const expr = m.expressedLaughRate ?? 0
          return (
            <div
              key={m.eventId}
              className="ce-col"
              title={ce.barTitle(labelById.get(m.eventId) ?? m.eventId, Math.round(comp * 100), Math.round(expr * 100))}
            >
              <div className="ce-track">
                <div className="ce-bar ce-comprehension" style={{ height: `${comp * 100}%` }} />
                <div className="ce-bar ce-expression" style={{ height: `${expr * 100}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
