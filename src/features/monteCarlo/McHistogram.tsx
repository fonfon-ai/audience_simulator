import { useMemo, type ReactElement } from 'react'
import { useT } from '../../i18n/locale'
import type { McMetricDef } from './monteCarloFormat'

const BINS = 10
const W = 480
const H = 180
const PAD_L = 8
const PAD_R = 8
const PAD_T = 12
const PAD_B = 28

interface Bin {
  lo: number
  hi: number
  count: number
}

function buildBins(samples: number[]): { bins: Bin[]; min: number; max: number } {
  const min = Math.min(...samples)
  const max = Math.max(...samples)
  if (min === max) {
    return { bins: [{ lo: min, hi: max, count: samples.length }], min, max }
  }
  const width = (max - min) / BINS
  const bins: Bin[] = Array.from({ length: BINS }, (_, i) => ({
    lo: min + i * width,
    hi: min + (i + 1) * width,
    count: 0,
  }))
  for (const v of samples) {
    // 最大値は最終ビンへ（floor だと index=BINS になり溢れる）
    const idx = Math.min(BINS - 1, Math.floor((v - min) / width))
    const bin = bins[idx]
    if (bin !== undefined) bin.count += 1
  }
  return { bins, min, max }
}

/**
 * 指標 1 つの分布ヒストグラム（docs/ui_design.md §4「分布として見せる」）。
 * null（非標本）は除外し、有効標本数と除外数を注記する。
 */
export function McHistogram({
  values,
  metric,
}: {
  values: (number | null)[]
  metric: McMetricDef
}): ReactElement {
  const t = useT()
  const h = t.monteCarlo.histogram
  const label = t.monteCarlo.mcMetricLabels[metric.key]
  const samples = useMemo(() => values.filter((v): v is number => v !== null), [values])
  const nullCount = values.length - samples.length

  if (samples.length === 0) {
    return (
      <p className="field-hint" role="note">
        {h.noSamplesHint(label)}
      </p>
    )
  }

  const { bins, min, max } = buildBins(samples)
  const maxCount = Math.max(...bins.map((b) => b.count), 1)
  const plotW = W - PAD_L - PAD_R
  const plotH = H - PAD_T - PAD_B
  const barGap = 2
  const barW = plotW / bins.length

  return (
    <figure className="mc-histogram">
      <figcaption>
        {h.caption(label, samples.length, nullCount > 0 ? h.nullExcludedSuffix(nullCount) : '')}
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={h.ariaLabel(label, metric.format(min), metric.format(max), maxCount)}
        className="mc-histogram-svg"
      >
        <line x1={PAD_L} y1={PAD_T + plotH} x2={PAD_L + plotW} y2={PAD_T + plotH} className="mc-axis" />
        {bins.map((b, i) => {
          const barH = (b.count / maxCount) * plotH
          const x = PAD_L + i * barW
          const y = PAD_T + plotH - barH
          return (
            <rect
              key={b.lo}
              x={x + barGap / 2}
              y={y}
              width={Math.max(0, barW - barGap)}
              height={barH}
              className="mc-histogram-bar"
            >
              <title>{h.binTitle(metric.format(b.lo), metric.format(b.hi), b.count)}</title>
            </rect>
          )
        })}
        <text x={PAD_L} y={H - 8} className="mc-axis-label" textAnchor="start">
          {metric.format(min)}
        </text>
        <text x={PAD_L + plotW} y={H - 8} className="mc-axis-label" textAnchor="end">
          {metric.format(max)}
        </text>
      </svg>
    </figure>
  )
}
