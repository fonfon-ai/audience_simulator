import { useState, type ReactElement } from 'react'
import { InfoTip } from '../../components/InfoTip'
import {
  type EventType,
  type ScriptEvent,
} from '../../simulation/models/types'
import { eventTypeSchema } from '../../schemas'
import { useConfigDispatch, useConfigState } from '../../app/store/configStore'
import { EventDetailEditor } from './EventDetailEditor'
import { EVENT_TYPE_LABELS } from './labels'

const EVENT_TYPES = eventTypeSchema.options

/** イベントより前（startTime が小さい）に開始したイベント一覧 */
function earlierThan(events: readonly ScriptEvent[], target: ScriptEvent): ScriptEvent[] {
  return events.filter((e) => e.id !== target.id && e.startTime < target.startTime)
}

/** Setup 中央カラム: 台本エディタ（表・追加/複製/削除/ソート・詳細）（docs/ui_design.md §1） */
export function ScriptEditorPanel(): ReactElement {
  const { config } = useConfigState()
  const dispatch = useConfigDispatch()
  const { script } = config
  const [selectedId, setSelectedId] = useState<string | null>(script.events[0]?.id ?? null)

  const selected = script.events.find((e) => e.id === selectedId) ?? null
  const totalSpan = Math.max(script.durationSeconds, 1)

  function handleAdd(): void {
    dispatch({ type: 'addEvent' })
  }

  return (
    <div className="setup-panel setup-panel--wide" aria-labelledby="script-editor-heading">
      <h3 id="script-editor-heading">台本エディタ</h3>

      <div className="editor-toolbar">
        <button type="button" className="btn" onClick={handleAdd}>
          ＋ イベント追加
        </button>
        <button
          type="button"
          className="btn"
          disabled={selected === null}
          onClick={() => selected !== null && dispatch({ type: 'duplicateEvent', id: selected.id })}
        >
          複製
        </button>
        <button
          type="button"
          className="btn btn-danger"
          disabled={selected === null}
          onClick={() => {
            if (selected === null) return
            dispatch({ type: 'deleteEvent', id: selected.id })
            setSelectedId(null)
          }}
        >
          削除
        </button>
        <button type="button" className="btn" onClick={() => dispatch({ type: 'sortEventsByTime' })}>
          時刻順ソート
        </button>
        <span className="editor-count">{script.events.length} イベント</span>
      </div>

      <div className="timeline-bar" aria-hidden="true">
        {script.events.map((e) => (
          <span
            key={e.id}
            className={`timeline-tick${e.id === selectedId ? ' timeline-tick--active' : ''}`}
            style={{ left: `${(e.startTime / totalSpan) * 100}%`, width: `${Math.max((e.duration / totalSpan) * 100, 0.6)}%` }}
          />
        ))}
      </div>

      {script.events.length === 0 ? (
        <p className="field-hint">イベントがありません。「＋ イベント追加」で作成してください。</p>
      ) : (
        <div className="table-scroll">
          <table className="event-table">
            <thead>
              <tr>
                <th scope="col">選択</th>
                <th scope="col">開始(s)</th>
                <th scope="col">長さ(s)</th>
                <th scope="col">performer</th>
                <th scope="col">
                  種別
                  <InfoTip label="eventType">callback / tsukkomi / reveal は参照先を持てます</InfoTip>
                </th>
                <th scope="col">テキスト</th>
              </tr>
            </thead>
            <tbody>
              {script.events.map((e) => (
                <tr key={e.id} className={e.id === selectedId ? 'row-selected' : undefined}>
                  <td>
                    <button
                      type="button"
                      className="btn btn-small"
                      aria-pressed={e.id === selectedId}
                      aria-label={`イベント ${e.id} を選択して詳細を編集`}
                      onClick={() => setSelectedId(e.id)}
                    >
                      {e.id === selectedId ? '選択中' : '選択'}
                    </button>
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      step={0.25}
                      value={e.startTime}
                      aria-label={`${e.id} の開始時刻`}
                      onChange={(ev) =>
                        dispatch({
                          type: 'updateEvent',
                          id: e.id,
                          patch: { startTime: Math.max(0, Number(ev.target.value)) },
                        })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0.25}
                      step={0.25}
                      value={e.duration}
                      aria-label={`${e.id} の長さ`}
                      onChange={(ev) =>
                        dispatch({
                          type: 'updateEvent',
                          id: e.id,
                          patch: { duration: Number(ev.target.value) },
                        })
                      }
                    />
                  </td>
                  <td>
                    <select
                      value={e.performerId ?? ''}
                      aria-label={`${e.id} の performer`}
                      onChange={(ev) =>
                        dispatch({
                          type: 'updateEvent',
                          id: e.id,
                          patch: { performerId: ev.target.value === '' ? null : ev.target.value },
                        })
                      }
                    >
                      <option value="">（なし）</option>
                      {script.performers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select
                      value={e.eventType}
                      aria-label={`${e.id} の種別`}
                      onChange={(ev) =>
                        dispatch({
                          type: 'updateEvent',
                          id: e.id,
                          patch: { eventType: ev.target.value as EventType },
                        })
                      }
                    >
                      {EVENT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {EVENT_TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      value={e.text}
                      aria-label={`${e.id} のテキスト`}
                      onChange={(ev) =>
                        dispatch({ type: 'updateEvent', id: e.id, patch: { text: ev.target.value } })
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected !== null ? (
        <EventDetailEditor
          event={selected}
          performers={script.performers}
          earlierEvents={earlierThan(script.events, selected)}
        />
      ) : (
        <p className="field-hint">行を選択すると featureVector / delivery を編集できます。</p>
      )}
    </div>
  )
}
