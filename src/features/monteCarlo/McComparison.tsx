import type { ReactElement } from 'react'
import type { ConditionComparison } from '../../simulation/monteCarlo'
import { useT } from '../../i18n/locale'
import { MetricInfoTip } from '../results/MetricInfoTip'
import { MC_METRICS } from './monteCarloFormat'

/**
 * A/B 比較表（docs/ui_design.md §4）。同一 seed 列のペア差分（B−A）と、その不確実性
 * （ペア差分の SD と p10–p90 幅）を併記する。常設の「統計的検定は行っていません」文言は
 * 呼び出し側（A/B セクション）が表示する。「成功率」の語は用いない。
 */
export function McComparison({ comparison }: { comparison: ConditionComparison }): ReactElement {
  const t = useT()
  const cc = t.monteCarlo.comparison
  return (
    <div>
      <p className="field-hint" role="note">
        {cc.notePre}
        <b>{cc.noteStrong}</b>
        {cc.notePost}
      </p>
      <div className="table-scroll">
        <table className="data-table mc-ab-table">
          <caption className="visually-hidden">{cc.caption}</caption>
          <thead>
            <tr>
              <th scope="col">{cc.metricColumn}</th>
              <th scope="col">{cc.aMeanColumn}</th>
              <th scope="col">{cc.bMeanColumn}</th>
              <th scope="col">{cc.diffColumn}</th>
              <th scope="col">{cc.diffSdColumn}</th>
              <th scope="col">{cc.diffRangeColumn}</th>
            </tr>
          </thead>
          <tbody>
            {MC_METRICS.map((m) => {
              const c = comparison.comparisons[m.key]
              // 差分・不確実性は高粒度整形（率系の小さな差が整数 % で 0% に潰れないように）。
              // 符号は対称: 正のみ手前に '+' を付け、負は formatDiff 側の '-' に任せる（+0% と 0% の非対称を解消）。
              const diffLabel =
                c.diffMean === null
                  ? '—'
                  : `${c.diffMean > 0 ? '+' : ''}${m.formatDiff(c.diffMean)}`
              return (
                <tr key={m.key}>
                  <th scope="row" className="mc-metric-name">
                    {t.monteCarlo.mcMetricLabels[m.key]}
                    <MetricInfoTip label={t.monteCarlo.mcMetricLabels[m.key]} info={m.info} />
                  </th>
                  <td className="mono">{m.formatDiff(c.a.mean)}</td>
                  <td className="mono">{m.formatDiff(c.b.mean)}</td>
                  <td className="mono mc-diff">{diffLabel}</td>
                  <td className="mono">{m.formatDiff(c.diffSd)}</td>
                  <td className="mono">
                    {c.diffP10 === null || c.diffP90 === null
                      ? '—'
                      : `[${m.formatDiff(c.diffP10)}, ${m.formatDiff(c.diffP90)}]`}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
