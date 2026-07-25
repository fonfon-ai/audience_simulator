import type { ReactElement } from 'react'
import type { SimulationResult } from '../../simulation/models/types'
import { findAudiencePreset } from '../../simulation/presets/audiencePresets'
import { findVenuePreset } from '../../simulation/presets/venuePresets'
import { useT } from '../../i18n/locale'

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
  const audienceName = findAudiencePreset(config.audiencePresetId)?.name ?? config.audiencePresetId
  const venueName = findVenuePreset(config.venuePresetId)?.name ?? config.venuePresetId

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
          <dd>{rh.audienceValue(audienceName, config.audienceSize)}</dd>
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
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
