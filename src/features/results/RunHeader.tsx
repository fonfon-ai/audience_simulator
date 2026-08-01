import type { ReactElement } from 'react'
import type { SimulationResult } from '../../simulation/models/types'
import { useT } from '../../i18n/locale'
import { audiencePresetDisplay, regionPresetDisplay, venuePresetDisplay } from '../setup/presetDisplay'

/** Results ヘッダ: 実行条件と整合表示（docs/ui_design.md §3、product_spec F11） */
export function RunHeader({
  result,
  scriptTitle,
}: {
  result: SimulationResult
  scriptTitle: string
}): ReactElement {
  const t = useT()
  const rh = t.results.runHeader
  const { config, modelVersion, warnings } = result
  // 未知の presetId の場合、presetDisplay のフォールバックが id をそのまま返す（従来と同じ表示）
  const audienceName = audiencePresetDisplay(t, config.audienceTypePresetId).name
  const regionName =
    config.audienceRegionPresetId === null
      ? t.setup.runConditions.regionUnspecifiedLabel
      : regionPresetDisplay(t, config.audienceRegionPresetId).name
  const venueName = venuePresetDisplay(t, config.venuePresetId).name

  return (
    <div className="results-header">
      <dl className="run-conditions">
        <div>
          <dt>{rh.scriptLabel}</dt>
          <dd>{scriptTitle}</dd>
        </div>
        <div>
          <dt>seed</dt>
          <dd className="mono">{config.seed}</dd>
        </div>
        <div>
          <dt>{rh.audienceLabel}</dt>
          <dd>{rh.audienceValue(audienceName, regionName, config.audienceSize)}</dd>
        </div>
        <div>
          <dt>{rh.venueLabel}</dt>
          <dd>{venueName}</dd>
        </div>
        <div>
          <dt>modelVersion</dt>
          <dd className="mono">{modelVersion}</dd>
        </div>
        <div>
          <dt>{rh.coeffHashLabel}</dt>
          <dd className="mono">{config.coefficientsHash}</dd>
        </div>
      </dl>
      <p className="results-consistency" role="status">
        {rh.consistencyNote}
      </p>
      {warnings.length > 0 ? (
        <ul className="results-warnings" role="note">
          {/* engine はコードを積むだけで、和訳はここで行う（DV31） */}
          {warnings.map((code) => (
            <li key={code}>{t.results.runWarnings[code]}</li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
