import type { ReactElement } from 'react'
import type { EventMetrics, ScriptEvent } from '../../simulation/models/types'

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
  const labelById = new Map(events.map((e) => [e.id, `${e.eventType}『${e.text.slice(0, 12) || '無言'}』`]))
  return (
    <div className="ce-chart" role="group" aria-label="イベント別の理解率と表出笑い率の比較">
      <div className="ce-legend">
        <span className="ce-legend-item">
          <span className="ce-swatch ce-comprehension" /> 理解率
        </span>
        <span className="ce-legend-item">
          <span className="ce-swatch ce-expression" /> 表出笑い率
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
              title={`${labelById.get(m.eventId) ?? m.eventId}: 理解 ${Math.round(comp * 100)}% / 表出 ${Math.round(expr * 100)}%`}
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
