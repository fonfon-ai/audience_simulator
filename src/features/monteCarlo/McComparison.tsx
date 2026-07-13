import type { ReactElement } from 'react'
import type { ConditionComparison } from '../../simulation/monteCarlo'
import { MetricInfoTip } from '../results/MetricInfoTip'
import { MC_METRICS } from './monteCarloFormat'

/**
 * A/B 比較表（docs/ui_design.md §4）。同一 seed 列のペア差分（B−A）と、その不確実性
 * （ペア差分の SD と p10–p90 幅）を併記する。常設の「統計的検定は行っていません」文言は
 * 呼び出し側（A/B セクション）が表示する。「成功率」の語は用いない。
 */
export function McComparison({ comparison }: { comparison: ConditionComparison }): ReactElement {
  return (
    <div>
      <p className="field-hint" role="note">
        差分は <b>同一 seed 列でペアリングした差（paired difference）</b>です。A と B で同じ乱数列を使うため、
        差のばらつきは独立に実行した差より小さくなります（分散減少法）。
      </p>
      <div className="table-scroll">
        <table className="data-table mc-ab-table">
          <caption className="visually-hidden">条件 A/B のペア差分比較</caption>
          <thead>
            <tr>
              <th scope="col">指標</th>
              <th scope="col">A 平均</th>
              <th scope="col">B 平均</th>
              <th scope="col">差分 (B−A)</th>
              <th scope="col">差の SD</th>
              <th scope="col">差の p10–p90</th>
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
                    {m.label}
                    <MetricInfoTip label={m.label} info={m.info} />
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
