import { useMemo, useState, type ReactElement } from 'react'
import type { SegmentMetrics } from '../../simulation/models/types'
import { useT } from '../../i18n/locale'
import { pct, SEGMENT_METRIC_INFO, SMALL_SEGMENT_THRESHOLD } from './resultsFormat'
import { MetricInfoTip } from './MetricInfoTip'

/** 観客層別比較（F10、docs/ui_design.md §3）。軸切替 + n併記 + n<5 参考値バッジ。 */
export function SegmentComparison({
  segmentMetrics,
}: {
  segmentMetrics: SegmentMetrics[]
}): ReactElement {
  const t = useT()
  const sc = t.results.segmentComparison
  const axes = useMemo(() => {
    const seen: string[] = []
    for (const s of segmentMetrics) if (!seen.includes(s.axis)) seen.push(s.axis)
    return seen
  }, [segmentMetrics])

  const [axis, setAxis] = useState<string>(axes[0] ?? '')
  const rows = segmentMetrics.filter((s) => s.axis === axis)

  if (axes.length === 0) {
    return <p className="field-hint">{sc.noAudienceHint}</p>
  }

  return (
    <div className="segment-comparison">
      <div className="segment-axes" role="group" aria-label={sc.axisGroupAriaLabel}>
        {axes.map((a) => (
          <button
            type="button"
            key={a}
            className={`btn btn-small${a === axis ? ' btn-primary' : ''}`}
            aria-pressed={a === axis}
            onClick={() => setAxis(a)}
          >
            {t.results.segmentAxisLabels[a as keyof typeof t.results.segmentAxisLabels] ?? a}
          </button>
        ))}
      </div>
      <div className="table-scroll">
        <table className="segment-table">
          <thead>
            <tr>
              <th scope="col">{sc.segmentColumnHeader}</th>
              <th scope="col">
                {sc.comprehensionColumnHeader}
                <MetricInfoTip label={sc.comprehensionColumnHeader} info={SEGMENT_METRIC_INFO.comprehension} />
              </th>
              <th scope="col">
                {sc.expressionColumnHeader}
                <MetricInfoTip label={sc.expressionColumnHeader} info={SEGMENT_METRIC_INFO.expression} />
              </th>
              <th scope="col">
                {sc.intensityColumnHeader}
                <MetricInfoTip label={sc.intensityColumnHeader} info={SEGMENT_METRIC_INFO.intensity} />
              </th>
            </tr>
          </thead>
          <tbody>
          {rows.map((s) => (
            <tr key={`${s.axis}-${s.segmentKey}`}>
              <td>
                {sc.rowLabel(s.segmentKey, s.n)}
                {s.n < SMALL_SEGMENT_THRESHOLD ? (
                  <span className="ref-badge" title={sc.refBadgeTitle}>
                    {sc.refBadgeText}
                  </span>
                ) : null}
              </td>
              <td className="metric-cell">
                <span className="seg-bar-wrap">
                  <span
                    className="seg-bar seg-comprehension"
                    style={{ width: `${(s.comprehensionRate ?? 0) * 100}%` }}
                  />
                </span>
                {pct(s.comprehensionRate)}
              </td>
              <td className="metric-cell">
                <span className="seg-bar-wrap">
                  <span
                    className="seg-bar seg-expression"
                    style={{ width: `${(s.expressedLaughRate ?? 0) * 100}%` }}
                  />
                </span>
                {pct(s.expressedLaughRate)}
              </td>
              <td className="metric-cell">{pct(s.meanIntensity)}</td>
            </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
