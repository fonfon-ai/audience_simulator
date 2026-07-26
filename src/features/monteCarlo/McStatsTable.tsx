import type { ReactElement } from 'react'
import type { DistributionStats, MonteCarloResult } from '../../simulation/monteCarlo'
import { useT } from '../../i18n/locale'
import { MetricInfoTip } from '../results/MetricInfoTip'
import { MC_METRICS } from './monteCarloFormat'

/**
 * 分布統計表（docs/ui_design.md §4）: 指標ごとに 平均 / 中央値 / SD / p10 / p25 / p75 / p90。
 * 「成功率」ではなく分布の記述統計として提示する。各指標に 4 項目ⓘ（ui_design §0）。
 */
export function McStatsTable({ result }: { result: MonteCarloResult }): ReactElement {
  const t = useT()
  const st = t.monteCarlo.statsTable
  return (
    <div className="table-scroll">
      <table className="data-table mc-stats-table">
        <caption className="visually-hidden">{st.caption}</caption>
        <thead>
          <tr>
            <th scope="col">{st.metricColumn}</th>
            <th scope="col">n</th>
            <th scope="col">{st.meanColumn}</th>
            <th scope="col">{st.medianColumn}</th>
            <th scope="col">SD</th>
            <th scope="col">p10</th>
            <th scope="col">p25</th>
            <th scope="col">p75</th>
            <th scope="col">p90</th>
          </tr>
        </thead>
        <tbody>
          {MC_METRICS.map((m) => {
            const s: DistributionStats = result.stats[m.key]
            return (
              <tr key={m.key}>
                <th scope="row" className="mc-metric-name">
                  {t.monteCarlo.mcMetricLabels[m.key]}
                  <MetricInfoTip label={t.monteCarlo.mcMetricLabels[m.key]} info={m.info} />
                </th>
                <td className="mono">{s.n}</td>
                <td className="mono">{m.format(s.mean)}</td>
                <td className="mono">{m.format(s.median)}</td>
                <td className="mono">{m.format(s.sd)}</td>
                <td className="mono">{m.format(s.p10)}</td>
                <td className="mono">{m.format(s.p25)}</td>
                <td className="mono">{m.format(s.p75)}</td>
                <td className="mono">{m.format(s.p90)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
