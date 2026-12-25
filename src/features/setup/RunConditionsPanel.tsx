import type { ReactElement } from 'react'
import { InfoTip } from '../../components/InfoTip'
import { COMEDY_FORMATS, type ComedyFormat } from '../../simulation/models/types'
import {
  AUDIENCE_TYPE_PRESETS,
  findAudienceTypePreset,
} from '../../simulation/presets/audiencePresets'
import { REGION_PRESETS, findRegionPreset } from '../../simulation/presets/regionPresets'
import { VENUE_PRESETS, findVenuePreset } from '../../simulation/presets/venuePresets'
import {
  AUDIENCE_MODEL_CHOICES,
  audienceModelOf,
  CROWD_ROUND_CHOICES,
  crowdRoundOf,
  claudeScoreCoverage,
  type AudienceModelChoice,
} from '../../simulation/crowd/audienceModel'
import type { M1Round } from '../../simulation/models/coefficientsM1'
import { useConfigDispatch, useConfigState } from '../../app/store/configStore'
import { useT } from '../../i18n/locale'
import { audiencePresetDisplay, regionPresetDisplay, venuePresetDisplay } from './presetDisplay'

const MAX_AUDIENCE = 300

/** ランダム seed（UI 操作。決定性は不要なので Math.random で可） */
function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31)
}

/** Setup 左カラム: 実行条件（docs/ui_design.md §1） */
export function RunConditionsPanel(): ReactElement {
  const t = useT()
  const rc = t.setup.runConditions
  const { config } = useConfigState()
  const dispatch = useConfigDispatch()
  const { script, audienceSpec, venuePresetId, seed } = config

  const audiencePreset = findAudienceTypePreset(audienceSpec.typePresetId)
  // null は「未指定（文化を特定しない）」。差分を重ねない状態を表す（DV38）
  const regionPreset =
    audienceSpec.regionPresetId === null ? null : findRegionPreset(audienceSpec.regionPresetId)
  const venuePreset = findVenuePreset(venuePresetId)
  const audienceDescription =
    audiencePreset !== undefined ? audiencePresetDisplay(t, audiencePreset.id).description : ''
  const regionDescription =
    regionPreset === null
      ? rc.regionUnspecifiedDesc
      : regionPreset !== undefined
        ? regionPresetDisplay(t, regionPreset.id).description
        : ''
  const venueDescription =
    venuePreset !== undefined ? venuePresetDisplay(t, venuePreset.id).description : ''
  const audienceModel = audienceModelOf(config.coefficientsOverride)
  const crowdRound = crowdRoundOf(config.coefficientsOverride)
  const coverage = claudeScoreCoverage(script)

  return (
    <div className="setup-panel" aria-labelledby="run-conditions-heading">
      <h3 id="run-conditions-heading">{rc.heading}</h3>

      <label className="field">
        <span className="field-label">{rc.titleLabel}</span>
        <input
          type="text"
          value={script.title}
          onChange={(e) => dispatch({ type: 'setTitle', title: e.target.value })}
        />
      </label>

      <label className="field">
        <span className="field-label">{rc.formatLabel}</span>
        <select
          value={script.format}
          onChange={(e) => dispatch({ type: 'setFormat', format: e.target.value as ComedyFormat })}
        >
          {COMEDY_FORMATS.map((f) => (
            <option key={f} value={f}>
              {t.setup.fields.format[f]}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span className="field-label">{rc.durationLabel}</span>
        <input
          type="number"
          min={1}
          step={1}
          value={script.durationSeconds}
          aria-label={rc.durationLabel}
          onChange={(e) =>
            dispatch({ type: 'setDurationSeconds', durationSeconds: Number(e.target.value) })
          }
        />
      </label>

      <div className="field">
        <span className="field-label">
          {rc.audienceSizeLabel}
          <InfoTip label={rc.audienceSizeLabel}>{rc.audienceSizeHint}</InfoTip>
        </span>
        <input
          type="number"
          min={0}
          max={MAX_AUDIENCE}
          step={1}
          value={audienceSpec.size}
          aria-label={rc.audienceSizeLabel}
          onChange={(e) => dispatch({ type: 'setAudienceSize', size: Number(e.target.value) })}
        />
      </div>
      {audienceSpec.size === 0 ? (
        <p className="field-warning" role="note">
          {rc.audienceSizeZeroWarning}
        </p>
      ) : null}

      <div className="field">
        <span className="field-label">{rc.seedLabel}</span>
        <div className="field-inline">
          <input
            type="number"
            step={1}
            value={seed}
            aria-label={rc.seedLabel}
            onChange={(e) => dispatch({ type: 'setSeed', seed: Number(e.target.value) })}
          />
          <button
            type="button"
            className="btn btn-icon"
            aria-label={rc.randomSeedAriaLabel}
            onClick={() => dispatch({ type: 'randomizeSeed', seed: randomSeed() })}
          >
            🎲
          </button>
        </div>
      </div>

      {/* 観客は「タイプ」×「国・言語圏」の 2 軸（docs/deviations.md DV38）。
          2 つを合成してから観客を生成する。 */}
      <label className="field">
        <span className="field-label">{rc.audienceTypePresetLabel(AUDIENCE_TYPE_PRESETS.length)}</span>
        <select
          value={audienceSpec.typePresetId}
          onChange={(e) => dispatch({ type: 'setAudienceTypePreset', presetId: e.target.value })}
        >
          {AUDIENCE_TYPE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {audiencePresetDisplay(t, p.id).name}
            </option>
          ))}
        </select>
      </label>
      {audiencePreset !== undefined ? (
        // 辞書に対応エントリが無い場合（本来起きない。i18n.test.tsx の完全性テストで検出する）
        // 空文字が返るため、空の <p> を出さないよう明示的にガードする
        audienceDescription !== '' && <p className="field-desc">{audienceDescription}</p>
      ) : (
        <p className="field-warning" role="note">
          {rc.unknownAudiencePreset(audienceSpec.typePresetId)}
        </p>
      )}

      <label className="field">
        <span className="field-label">{rc.audienceRegionPresetLabel(REGION_PRESETS.length + 1)}</span>
        <select
          value={audienceSpec.regionPresetId ?? ''}
          onChange={(e) =>
            dispatch({
              type: 'setAudienceRegionPreset',
              // 空文字は「未指定」。config 上は null で持つ
              presetId: e.target.value === '' ? null : e.target.value,
            })
          }
        >
          <option value="">{rc.regionUnspecifiedLabel}</option>
          {REGION_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {regionPresetDisplay(t, p.id).name}
            </option>
          ))}
        </select>
      </label>
      {regionPreset !== undefined ? (
        regionDescription !== '' && <p className="field-desc">{regionDescription}</p>
      ) : (
        <p className="field-warning" role="note">
          {rc.unknownAudienceRegionPreset(String(audienceSpec.regionPresetId))}
        </p>
      )}

      <label className="field">
        <span className="field-label">{rc.venuePresetLabel(VENUE_PRESETS.length)}</span>
        <select
          value={venuePresetId}
          onChange={(e) => dispatch({ type: 'setVenuePreset', presetId: e.target.value })}
        >
          {VENUE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {venuePresetDisplay(t, p.id).name}
            </option>
          ))}
        </select>
      </label>
      {venuePreset !== undefined ? (
        venueDescription !== '' && <p className="field-desc">{venueDescription}</p>
      ) : (
        <p className="field-warning" role="note">
          {rc.unknownVenuePreset(venuePresetId)}
        </p>
      )}

      {/* 観客モデル（1.0.0、DV46）。群衆モデルは coefficientsOverride.crowd として持つ */}
      <div className="field">
        <span className="field-label">
          {rc.audienceModelLabel}
          <InfoTip label={rc.audienceModelLabel}>{rc.audienceModelHint}</InfoTip>
        </span>
        <select
          value={audienceModel}
          aria-label={rc.audienceModelLabel}
          onChange={(e) =>
            dispatch({ type: 'setAudienceModel', choice: e.target.value as AudienceModelChoice })
          }
        >
          {AUDIENCE_MODEL_CHOICES.map((c) => (
            <option key={c} value={c}>
              {rc.audienceModelOptions[c]}
            </option>
          ))}
        </select>
      </div>
      <p className="field-desc">{rc.audienceModelDesc[audienceModel]}</p>
      {audienceModel === 'claude' && coverage.scored < coverage.lines ? (
        <p className="field-warning" role="note">
          {rc.claudeScoresMissing(coverage.scored, coverage.lines)}
        </p>
      ) : null}
      {audienceModel !== 'legacy' && crowdRound !== undefined ? (
        <>
          {/* 回ごとの量と演目の差（1.1.0、DV47） */}
          <div className="field">
            <span className="field-label">
              {rc.crowdRoundLabel}
              <InfoTip label={rc.crowdRoundLabel}>
                {audienceModel === 'legacyM1' ? rc.legacyRoundHint : rc.crowdRoundHint}
              </InfoTip>
            </span>
            <select
              value={crowdRound}
              aria-label={rc.crowdRoundLabel}
              onChange={(e) => dispatch({ type: 'setCrowdRound', round: e.target.value as M1Round })}
            >
              {crowdRound === 'custom' ? (
                <option value="custom" disabled>
                  {rc.crowdRoundOptions.custom}
                </option>
              ) : null}
              {CROWD_ROUND_CHOICES.map((r) => (
                <option key={r} value={r}>
                  {rc.crowdRoundOptions[r]}
                </option>
              ))}
            </select>
          </div>
          <p className="field-desc">
            {audienceModel === 'legacyM1' ? rc.legacyRoundDesc[crowdRound] : rc.crowdRoundDesc[crowdRound]}
          </p>
          {audienceModel !== 'legacyM1' ? (
            <p className="field-hint" role="note">
              {rc.crowdRunsVaryNote}
            </p>
          ) : null}
        </>
      ) : null}

      <p className="field-hint" role="note">
        {rc.reapplyHint}
      </p>
    </div>
  )
}
