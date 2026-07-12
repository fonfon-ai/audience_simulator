import type { ReactElement } from 'react'
import type { SimulationResult } from '../../simulation/models/types'
import { findAudiencePreset } from '../../simulation/presets/audiencePresets'
import { findVenuePreset } from '../../simulation/presets/venuePresets'

/** Results ヘッダ: 実行条件と整合表示（docs/ui_design.md §3、product_spec F11） */
export function RunHeader({
  result,
  scriptTitle,
}: {
  result: SimulationResult
  scriptTitle: string
}): ReactElement {
  const { config, modelVersion, warnings } = result
  const audienceName = findAudiencePreset(config.audiencePresetId)?.name ?? config.audiencePresetId
  const venueName = findVenuePreset(config.venuePresetId)?.name ?? config.venuePresetId

  return (
    <div className="results-header">
      <dl className="run-conditions">
        <div>
          <dt>台本</dt>
          <dd>{scriptTitle}</dd>
        </div>
        <div>
          <dt>seed</dt>
          <dd className="mono">{config.seed}</dd>
        </div>
        <div>
          <dt>観客</dt>
          <dd>
            {audienceName} / {config.audienceSize} 人
          </dd>
        </div>
        <div>
          <dt>会場</dt>
          <dd>{venueName}</dd>
        </div>
        <div>
          <dt>modelVersion</dt>
          <dd className="mono">{modelVersion}</dd>
        </div>
        <div>
          <dt>係数ハッシュ</dt>
          <dd className="mono">{config.coefficientsHash}</dd>
        </div>
      </dl>
      <p className="results-consistency" role="status">
        この結果は現在の設定で計算されています（seed 固定で再現可能）。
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
