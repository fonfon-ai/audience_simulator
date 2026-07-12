import type { ReactElement } from 'react'
import { InfoTip } from '../../components/InfoTip'
import type { MetricInfo } from './resultsFormat'

/** 指標名の横の ⓘ。意味 / 計算方法 / 前提となる仮定 / 解釈上の注意 の 4 項目（ui_design §0） */
export function MetricInfoTip({ label, info }: { label: string; info: MetricInfo }): ReactElement {
  return (
    <InfoTip label={label}>
      <span className="metric-info">
        <span className="metric-info-row">
          <b>意味</b> {info.meaning}
        </span>
        <span className="metric-info-row">
          <b>計算方法</b> {info.method}
        </span>
        <span className="metric-info-row">
          <b>前提</b> {info.assumption}
        </span>
        <span className="metric-info-row">
          <b>注意</b> {info.caution}
        </span>
      </span>
    </InfoTip>
  )
}
