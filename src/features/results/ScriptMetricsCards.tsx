import type { ReactElement } from 'react'
import { InfoTip } from '../../components/InfoTip'
import type { ScriptMetrics } from '../../simulation/models/types'
import { num, pct, sec, SCRIPT_METRIC_HINTS } from './resultsFormat'

interface Card {
  key: keyof ScriptMetrics
  label: string
  value: string
}

/** 台本構成指標カード（F10、docs/ui_design.md §3） */
export function ScriptMetricsCards({ metrics }: { metrics: ScriptMetrics }): ReactElement {
  const cards: Card[] = [
    { key: 'timeToFirstLaugh', label: 'つかみ（初笑い）', value: sec(metrics.timeToFirstLaugh) },
    { key: 'laughDensity', label: '笑い密度', value: pct(metrics.laughDensity) },
    {
      key: 'maximumLaughPeak',
      label: '最大ピーク',
      value:
        metrics.maximumLaughPeak == null
          ? '—'
          : `${pct(metrics.maximumLaughPeak.value)} @ ${sec(metrics.maximumLaughPeak.time)}`,
    },
    { key: 'sustainedLaughterDuration', label: '最長持続', value: sec(metrics.sustainedLaughterDuration) },
    {
      key: 'longestDrySpell',
      label: '最長の中だるみ',
      value:
        metrics.longestDrySpell == null
          ? '—'
          : `${sec(metrics.longestDrySpell.durationSeconds)}（${sec(metrics.longestDrySpell.start)}〜${sec(metrics.longestDrySpell.end)}）`,
    },
    { key: 'setupEfficiency', label: 'フリの効率', value: num(metrics.setupEfficiency) },
    { key: 'callbackLift', label: 'callback 効果', value: num(metrics.callbackLift) },
    { key: 'escalationStrength', label: '畳みかけ勾配', value: num(metrics.escalationStrength) },
    { key: 'pacingVariation', label: 'テンポの揺らぎ', value: num(metrics.pacingVariation) },
    { key: 'endingLift', label: '尻上がり度', value: num(metrics.endingLift) },
  ]

  return (
    <div className="metric-cards">
      {cards.map((c) => (
        <div key={c.key} className="metric-card">
          <span className="metric-card-label">
            {c.label}
            <InfoTip label={c.label}>{SCRIPT_METRIC_HINTS[c.key]}</InfoTip>
          </span>
          <span className="metric-card-value">{c.value}</span>
        </div>
      ))}
    </div>
  )
}
