import type { ReactElement } from 'react'
import { InfoTip } from '../../components/InfoTip'
import type {
  Delivery,
  FeatureVector,
  Performer,
  ScriptEvent,
} from '../../simulation/models/types'
import { useConfigDispatch } from '../../app/store/configStore'
import {
  DELIVERY_HINTS,
  DELIVERY_LABELS,
  FEATURE_HINTS,
  FEATURE_LABELS,
} from './labels'

const FEATURE_KEYS = Object.keys(FEATURE_LABELS) as (keyof FeatureVector)[]
const DELIVERY_KEYS = Object.keys(DELIVERY_LABELS) as (keyof Delivery)[]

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
    <div className="event-detail" aria-label={`イベント ${event.id} の詳細`}>
      <div className="event-detail-head">
        <label className="field">
          <span className="field-label">performer（silence のみ無しを許可）</span>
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
            <option value="">（なし / silence）</option>
            {performers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}（{p.id}）
              </option>
            ))}
          </select>
        </label>
      </div>

      {REFERENCING_TYPES.has(event.eventType) ? (
        <fieldset className="target-fieldset">
          <legend>
            参照先イベント（callback / tsukkomi / reveal）
            <InfoTip label="参照先">自分より前に開始したイベントのみ選択できます（整合性ルール 2）</InfoTip>
          </legend>
          {earlierEvents.length === 0 ? (
            <p className="field-hint">前に開始したイベントがありません</p>
          ) : (
            earlierEvents.map((e) => (
              <label key={e.id} className="target-option">
                <input
                  type="checkbox"
                  checked={(event.targetEventIds ?? []).includes(e.id)}
                  onChange={(ev) => toggleTarget(e.id, ev.target.checked)}
                />
                <span>
                  {e.id}（{e.startTime}s・{e.eventType}）
                </span>
              </label>
            ))
          )}
        </fieldset>
      ) : null}

      <div className="slider-groups">
        <fieldset className="slider-group">
          <legend>featureVector（17 次元・0〜1）</legend>
          {FEATURE_KEYS.map((key) => (
            <Slider
              key={key}
              label={FEATURE_LABELS[key]}
              hint={FEATURE_HINTS[key]}
              value={event.featureVector[key]}
              onChange={(v) => patchFeature(key, v)}
            />
          ))}
        </fieldset>
        <fieldset className="slider-group">
          <legend>delivery（8 次元・0〜1、tempo は 0.5 が標準）</legend>
          {DELIVERY_KEYS.map((key) => (
            <Slider
              key={key}
              label={DELIVERY_LABELS[key]}
              hint={DELIVERY_HINTS[key]}
              value={event.delivery[key]}
              onChange={(v) => patchDelivery(key, v)}
            />
          ))}
        </fieldset>
      </div>
    </div>
  )
}
