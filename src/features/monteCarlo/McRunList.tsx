import type { ReactElement } from 'react'
import type { McMetricKey, MonteCarloResult } from '../../simulation/monteCarlo'
import { useT } from '../../i18n/locale'
import { MC_METRIC_BY_KEY } from './monteCarloFormat'

/** 個別 run 一覧に出す代表指標（seed の再現に十分な少数） */
const PREVIEW_KEYS: McMetricKey[] = ['meanExpressedLaughRate', 'laughDensity', 'maximumLaughPeak']

/**
 * 個別 run 一覧（docs/ui_design.md §4）。seed をクリックすると config へ転送して Setup へ遷移し、
 * その seed の単発シミュレーションを再現できる（分布のどの run を掘り下げるかの導線）。
 */
export function McRunList({
  result,
  onTransferSeed,
}: {
  result: MonteCarloResult
  onTransferSeed: (seed: number) => void
}): ReactElement {
  const t = useT()
  return (
    <div className="table-scroll mc-run-list-scroll">
      <table className="data-table mc-run-list">
        <caption className="visually-hidden">{t.monteCarlo.runList.caption}</caption>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">seed</th>
            {PREVIEW_KEYS.map((key) => (
              <th key={key} scope="col">
                {t.monteCarlo.mcMetricLabels[key]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.seeds.map((seed, i) => (
            // 行の同一性は run 番号 i そのもの（一覧は結果ごとに丸ごと差し替わり並び替え・挿入は無い）。
            // seed をキーにすると deriveRunSeed の稀な衝突で重複キーになりうる（S12 レビュー #7）。
            // eslint-disable-next-line react/no-array-index-key
            <tr key={i}>
              <td className="mono">{i + 1}</td>
              <td>
                <button
                  type="button"
                  className="linklike mc-seed-button mono"
                  aria-label={t.monteCarlo.runList.transferSeedAriaLabel(seed)}
                  onClick={() => onTransferSeed(seed)}
                >
                  {seed}
                </button>
              </td>
              {PREVIEW_KEYS.map((key) => (
                <td key={key} className="mono">
                  {MC_METRIC_BY_KEY[key].format(result.perRun[key][i])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
