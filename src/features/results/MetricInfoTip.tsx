import type { ReactElement } from 'react'
import { InfoTip } from '../../components/InfoTip'
import { useLocale, useT } from '../../i18n/locale'
import type { LocalizedMetricInfo } from './resultsFormat'

/** 指標名の横の ⓘ。意味 / 計算方法 / 前提となる仮定 / 解釈上の注意 の 4 項目（ui_design §0） */
export function MetricInfoTip({ label, info }: { label: string; info: LocalizedMetricInfo }): ReactElement {
  const t = useT()
  const locale = useLocale()
  const m = info[locale]
  const l = t.results.metricInfoLabels
  return (
    <InfoTip label={label}>
      <span className="metric-info">
        <span className="metric-info-row">
          <b>{l.meaning}</b> {m.meaning}
        </span>
        <span className="metric-info-row">
          <b>{l.method}</b> {m.method}
        </span>
        <span className="metric-info-row">
          <b>{l.assumption}</b> {m.assumption}
        </span>
        <span className="metric-info-row">
          <b>{l.caution}</b> {m.caution}
        </span>
      </span>
    </InfoTip>
  )
}
