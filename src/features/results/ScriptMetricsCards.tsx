import type { ReactElement } from 'react'
import type { ScriptMetrics } from '../../simulation/models/types'
import { useT } from '../../i18n/locale'
import { num, pct, sec, SCRIPT_METRIC_INFO } from './resultsFormat'
import { MetricInfoTip } from './MetricInfoTip'

interface Card {
  key: keyof ScriptMetrics
  label: string
  value: string
}

/** 台本構成指標カード（F10、docs/ui_design.md §3） */
export function ScriptMetricsCards({ metrics }: { metrics: ScriptMetrics }): ReactElement {
  const t = useT()
  const sl = t.results.scriptMetricLabels
  const cards: Card[] = [
    { key: 'timeToFirstLaugh', label: sl.timeToFirstLaugh, value: sec(metrics.timeToFirstLaugh) },
    { key: 'laughDensity', label: sl.laughDensity, value: pct(metrics.laughDensity) },
    {
      key: 'maximumLaughPeak',
      label: sl.maximumLaughPeak,
      value:
        metrics.maximumLaughPeak == null
          ? '—'
          : `${pct(metrics.maximumLaughPeak.value)} @ ${sec(metrics.maximumLaughPeak.time)}`,
    },
    { key: 'sustainedLaughterDuration', label: sl.sustainedLaughterDuration, value: sec(metrics.sustainedLaughterDuration) },
    {
      key: 'longestDrySpell',
      label: sl.longestDrySpell,
      value:
        metrics.longestDrySpell == null
          ? '—'
          : t.results.scriptMetricsCards.drySpellRange(
              sec(metrics.longestDrySpell.durationSeconds),
              sec(metrics.longestDrySpell.start),
              sec(metrics.longestDrySpell.end),
            ),
    },
    { key: 'setupEfficiency', label: sl.setupEfficiency, value: num(metrics.setupEfficiency) },
    { key: 'callbackLift', label: sl.callbackLift, value: num(metrics.callbackLift) },
    { key: 'escalationStrength', label: sl.escalationStrength, value: num(metrics.escalationStrength) },
    { key: 'pacingVariation', label: sl.pacingVariation, value: num(metrics.pacingVariation) },
    { key: 'endingLift', label: sl.endingLift, value: num(metrics.endingLift) },
  ]

  return (
    <div className="metric-cards">
      {cards.map((c) => (
        <div key={c.key} className="metric-card">
          <span className="metric-card-label">
            {c.label}
            <MetricInfoTip label={c.label} info={SCRIPT_METRIC_INFO[c.key]} />
          </span>
          <span className="metric-card-value">{c.value}</span>
        </div>
      ))}
    </div>
  )
}
