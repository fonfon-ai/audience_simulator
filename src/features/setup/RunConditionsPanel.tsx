import type { ReactElement } from 'react'
import { InfoTip } from '../../components/InfoTip'
import { COMEDY_FORMATS, type ComedyFormat } from '../../simulation/models/types'
import { AUDIENCE_PRESETS, findAudiencePreset } from '../../simulation/presets/audiencePresets'
import { VENUE_PRESETS, findVenuePreset } from '../../simulation/presets/venuePresets'
import { useConfigDispatch, useConfigState } from '../../app/store/configStore'
import { FORMAT_LABELS } from './labels'

const MAX_AUDIENCE = 300

/** ランダム seed（UI 操作。決定性は不要なので Math.random で可） */
function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31)
}

/** Setup 左カラム: 実行条件（docs/ui_design.md §1） */
export function RunConditionsPanel(): ReactElement {
  const { config } = useConfigState()
  const dispatch = useConfigDispatch()
  const { script, audienceSpec, venuePresetId, seed } = config

  const audiencePreset = findAudiencePreset(audienceSpec.presetId)
  const venuePreset = findVenuePreset(venuePresetId)

  return (
    <div className="setup-panel" aria-labelledby="run-conditions-heading">
      <h3 id="run-conditions-heading">実行条件</h3>

      <label className="field">
        <span className="field-label">台本タイトル</span>
        <input
          type="text"
          value={script.title}
          onChange={(e) => dispatch({ type: 'setTitle', title: e.target.value })}
        />
      </label>

      <label className="field">
        <span className="field-label">ジャンル（format）</span>
        <select
          value={script.format}
          onChange={(e) => dispatch({ type: 'setFormat', format: e.target.value as ComedyFormat })}
        >
          {COMEDY_FORMATS.map((f) => (
            <option key={f} value={f}>
              {FORMAT_LABELS[f]}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span className="field-label">台本の総尺（秒）</span>
        <input
          type="number"
          min={1}
          step={1}
          value={script.durationSeconds}
          aria-label="台本の総尺（秒）"
          onChange={(e) =>
            dispatch({ type: 'setDurationSeconds', durationSeconds: Number(e.target.value) })
          }
        />
      </label>

      <div className="field">
        <span className="field-label">
          観客人数
          <InfoTip label="観客人数">0〜300 人。0 はテスト・デモ用（集計指標は null / 空になります）</InfoTip>
        </span>
        <input
          type="number"
          min={0}
          max={MAX_AUDIENCE}
          step={1}
          value={audienceSpec.size}
          aria-label="観客人数"
          onChange={(e) => dispatch({ type: 'setAudienceSize', size: Number(e.target.value) })}
        />
      </div>
      {audienceSpec.size === 0 ? (
        <p className="field-warning" role="note">
          観客 0 人はテスト・デモ用です。集計指標は null / 空になります（A10）
        </p>
      ) : null}

      <div className="field">
        <span className="field-label">Seed</span>
        <div className="field-inline">
          <input
            type="number"
            step={1}
            value={seed}
            aria-label="Seed"
            onChange={(e) => dispatch({ type: 'setSeed', seed: Number(e.target.value) })}
          />
          <button
            type="button"
            className="btn btn-icon"
            aria-label="ランダムな seed を生成"
            onClick={() => dispatch({ type: 'randomizeSeed', seed: randomSeed() })}
          >
            🎲
          </button>
        </div>
      </div>

      <label className="field">
        <span className="field-label">観客プリセット（{AUDIENCE_PRESETS.length} 種）</span>
        <select
          value={audienceSpec.presetId}
          onChange={(e) => dispatch({ type: 'setAudiencePreset', presetId: e.target.value })}
        >
          {AUDIENCE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {audiencePreset !== undefined ? (
        <p className="field-desc">{audiencePreset.description}</p>
      ) : (
        <p className="field-warning" role="note">
          未知の観客プリセット ID です: {audienceSpec.presetId}
        </p>
      )}

      <label className="field">
        <span className="field-label">会場プリセット（{VENUE_PRESETS.length} 種）</span>
        <select
          value={venuePresetId}
          onChange={(e) => dispatch({ type: 'setVenuePreset', presetId: e.target.value })}
        >
          {VENUE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {venuePreset !== undefined ? (
        <p className="field-desc">{venuePreset.description}</p>
      ) : (
        <p className="field-warning" role="note">
          未知の会場プリセット ID です: {venuePresetId}
        </p>
      )}

      <p className="field-hint" role="note">
        観客・会場・台本系の変更は、Simulation 画面の Reset で再生成されて反映されます
      </p>
    </div>
  )
}
