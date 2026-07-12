import type { ReactElement } from 'react'
import type { EventMetrics } from '../../simulation/models/types'

/**
 * 理解率と表出笑い率の差（F10、docs/ui_design.md §3）。
 * イベント別に comprehensionRate（薄）と expressedLaughRate（濃）を重ね、
 * 「理解されたが笑いにならない」乖離を可視化する。
 */
export function ComprehensionExpressionChart({
  eventMetrics,
}: {
  eventMetrics: EventMetrics[]
}): ReactElement {
  return (
    <div className="ce-chart" role="img" aria-label="イベント別の理解率と表出笑い率の比較">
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
              title={`${m.eventId}: 理解 ${Math.round(comp * 100)}% / 表出 ${Math.round(expr * 100)}%`}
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
