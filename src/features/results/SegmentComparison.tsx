import { useMemo, useState, type ReactElement } from 'react'
import type { SegmentMetrics } from '../../simulation/models/types'
import {
  pct,
  SEGMENT_AXIS_LABELS,
  SEGMENT_METRIC_INFO,
  SMALL_SEGMENT_THRESHOLD,
} from './resultsFormat'
import { MetricInfoTip } from './MetricInfoTip'

/** 観客層別比較（F10、docs/ui_design.md §3）。軸切替 + n併記 + n<5 参考値バッジ。 */
export function SegmentComparison({
  segmentMetrics,
}: {
  segmentMetrics: SegmentMetrics[]
}): ReactElement {
  const axes = useMemo(() => {
    const seen: string[] = []
    for (const s of segmentMetrics) if (!seen.includes(s.axis)) seen.push(s.axis)
    return seen
  }, [segmentMetrics])

  const [axis, setAxis] = useState<string>(axes[0] ?? '')
  const rows = segmentMetrics.filter((s) => s.axis === axis)

  if (axes.length === 0) {
    return <p className="field-hint">観客 0 人のため観客層別データはありません。</p>
  }

  return (
    <div className="segment-comparison">
      <div className="segment-axes" role="group" aria-label="セグメント軸">
        {axes.map((a) => (
          <button
            type="button"
            key={a}
            className={`btn btn-small${a === axis ? ' btn-primary' : ''}`}
            aria-pressed={a === axis}
            onClick={() => setAxis(a)}
          >
            {SEGMENT_AXIS_LABELS[a] ?? a}
          </button>
        ))}
      </div>
      <div className="table-scroll">
        <table className="segment-table">
          <thead>
            <tr>
              <th scope="col">セグメント（n）</th>
              <th scope="col">
                理解
                <MetricInfoTip label="理解" info={SEGMENT_METRIC_INFO.comprehension} />
              </th>
              <th scope="col">
                表出
                <MetricInfoTip label="表出" info={SEGMENT_METRIC_INFO.expression} />
              </th>
              <th scope="col">
                平均強度
                <MetricInfoTip label="平均強度" info={SEGMENT_METRIC_INFO.intensity} />
              </th>
            </tr>
          </thead>
          <tbody>
          {rows.map((s) => (
            <tr key={`${s.axis}-${s.segmentKey}`}>
              <td>
                {s.segmentKey}（n={s.n}）
                {s.n < SMALL_SEGMENT_THRESHOLD ? (
                  <span className="ref-badge" title="標本数が少なく参考値です">
                    参考値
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
