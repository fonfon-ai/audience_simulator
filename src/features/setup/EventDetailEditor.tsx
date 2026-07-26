import type { ReactElement } from 'react'
import { InfoTip } from '../../components/InfoTip'
import type {
  Delivery,
  FeatureVector,
  Performer,
  ScriptEvent,
} from '../../simulation/models/types'
import { useConfigDispatch } from '../../app/store/configStore'
import { useT } from '../../i18n/locale'
import { ja } from '../../i18n/dictionaries/ja'

// ja 辞書から取り出しているのは「キー集合」のみで表示文言は使わない（キー構造は
// 全ロケールで型により同一なので言語非依存。表示ラベルは useT() 経由で引く）。
const FEATURE_KEYS = Object.keys(ja.setup.fields.featureLabel) as (keyof FeatureVector)[]
const DELIVERY_KEYS = Object.keys(ja.setup.fields.deliveryLabel) as (keyof Delivery)[]

/** callback 等、参照先を持ちうる eventType */
const REFERENCING_TYPES = new Set(['callback', 'tsukkomi', 'reveal'])

function Slider({
  label,
  hint,
  value,
  onChange,
}: {
  label: string
  hint: string
  value: number
  onChange: (v: number) => void
}): ReactElement {
  return (
    <div className="slider-row">
      <span className="slider-label">
        {label}
        <InfoTip label={label}>{hint}</InfoTip>
      </span>
      <input
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output className="slider-value">{value.toFixed(2)}</output>
    </div>
  )
}

/** Setup 中央: 選択イベントの詳細編集（featureVector 17 + delivery 8 + 参照先） */
export function EventDetailEditor({
  event,
  performers,
  earlierEvents,
}: {
  event: ScriptEvent
  performers: readonly Performer[]
  earlierEvents: readonly ScriptEvent[]
}): ReactElement {
  const t = useT()
  const ed = t.setup.eventDetail
  const dispatch = useConfigDispatch()

  function patchFeature(key: keyof FeatureVector, v: number): void {
    dispatch({
      type: 'updateEvent',
      id: event.id,
      patch: { featureVector: { ...event.featureVector, [key]: v } },
    })
  }
  function patchDelivery(key: keyof Delivery, v: number): void {
    dispatch({
      type: 'updateEvent',
      id: event.id,
      patch: { delivery: { ...event.delivery, [key]: v } },
    })
  }
  function toggleTarget(id: string, checked: boolean): void {
    const current = new Set(event.targetEventIds ?? [])
    if (checked) current.add(id)
    else current.delete(id)
    const next = [...current]
    dispatch({
      type: 'updateEvent',
      id: event.id,
      patch: { targetEventIds: next.length > 0 ? next : undefined },
    })
  }

  return (
    <div className="event-detail" aria-label={ed.ariaLabel(event.id)}>
      <div className="event-detail-head">
        <label className="field">
          <span className="field-label">{ed.performerLabel}</span>
          <select
            value={event.performerId ?? ''}
            onChange={(e) =>
              dispatch({
                type: 'updateEvent',
                id: event.id,
                patch: { performerId: e.target.value === '' ? null : e.target.value },
              })
            }
          >
            <option value="">{ed.performerNoneOption}</option>
            {performers.map((p) => (
              <option key={p.id} value={p.id}>
                {ed.performerOptionLabel(p.name, p.id)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {REFERENCING_TYPES.has(event.eventType) ? (
        <fieldset className="target-fieldset">
          <legend>
            {ed.targetLegend}
            <InfoTip label={ed.targetInfoLabel}>{ed.targetHint}</InfoTip>
          </legend>
          {earlierEvents.length === 0 ? (
            <p className="field-hint">{ed.targetEmptyHint}</p>
          ) : (
            earlierEvents.map((e) => (
              <label key={e.id} className="target-option">
                <input
                  type="checkbox"
                  checked={(event.targetEventIds ?? []).includes(e.id)}
                  onChange={(ev) => toggleTarget(e.id, ev.target.checked)}
                />
                <span>{ed.targetOptionLabel(e.id, e.startTime, e.eventType)}</span>
              </label>
            ))
          )}
        </fieldset>
      ) : null}

      <div className="slider-groups">
        <fieldset className="slider-group">
          <legend>{ed.featureVectorLegend}</legend>
          {FEATURE_KEYS.map((key) => (
            <Slider
              key={key}
              label={t.setup.fields.featureLabel[key]}
              hint={t.setup.fields.featureHint[key]}
              value={event.featureVector[key]}
              onChange={(v) => patchFeature(key, v)}
            />
          ))}
        </fieldset>
        <fieldset className="slider-group">
          <legend>{ed.deliveryLegend}</legend>
          {DELIVERY_KEYS.map((key) => (
            <Slider
              key={key}
              label={t.setup.fields.deliveryLabel[key]}
              hint={t.setup.fields.deliveryHint[key]}
              value={event.delivery[key]}
              onChange={(v) => patchDelivery(key, v)}
            />
          ))}
        </fieldset>
      </div>
    </div>
  )
}
