import { useState, type ReactElement } from 'react'
import { InfoTip } from '../../components/InfoTip'
import {
  type EventType,
  type ScriptEvent,
} from '../../simulation/models/types'
import { eventTypeSchema } from '../../schemas'
import { useConfigDispatch, useConfigState } from '../../app/store/configStore'
import { useT } from '../../i18n/locale'
import { EventDetailEditor } from './EventDetailEditor'

const EVENT_TYPES = eventTypeSchema.options

/** イベントより前（startTime が小さい）に開始したイベント一覧 */
function earlierThan(events: readonly ScriptEvent[], target: ScriptEvent): ScriptEvent[] {
  return events.filter((e) => e.id !== target.id && e.startTime < target.startTime)
}

/** Setup 中央カラム: 台本エディタ（表・追加/複製/削除/ソート・詳細）（docs/ui_design.md §1） */
export function ScriptEditorPanel(): ReactElement {
  const t = useT()
  const se = t.setup.scriptEditor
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
      <h3 id="script-editor-heading">{se.heading}</h3>

      <div className="editor-toolbar">
        <button type="button" className="btn" onClick={handleAdd}>
          {se.addEvent}
        </button>
        <button
          type="button"
          className="btn"
          disabled={selected === null}
          onClick={() => selected !== null && dispatch({ type: 'duplicateEvent', id: selected.id })}
        >
          {se.duplicate}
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
          {se.delete}
        </button>
        <button type="button" className="btn" onClick={() => dispatch({ type: 'sortEventsByTime' })}>
          {se.sortByTime}
        </button>
        <span className="editor-count">{se.eventCount(script.events.length)}</span>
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
        <p className="field-hint">{se.emptyHint}</p>
      ) : (
        <div className="table-scroll">
          <table className="event-table">
            <thead>
              <tr>
                <th scope="col">{se.columnSelect}</th>
                <th scope="col">{se.columnStart}</th>
                <th scope="col">{se.columnDuration}</th>
                <th scope="col">{se.columnPerformer}</th>
                <th scope="col">
                  {se.columnType}
                  <InfoTip label={se.columnTypeInfoLabel}>{se.columnTypeHint}</InfoTip>
                </th>
                <th scope="col">{se.columnText}</th>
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
                      aria-label={se.selectRowAriaLabel(e.id)}
                      onClick={() => setSelectedId(e.id)}
                    >
                      {e.id === selectedId ? se.selected : se.select}
                    </button>
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      step={0.25}
                      value={e.startTime}
                      aria-label={se.startTimeAriaLabel(e.id)}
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
                      aria-label={se.durationAriaLabel(e.id)}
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
                      aria-label={se.performerAriaLabel(e.id)}
                      onChange={(ev) =>
                        dispatch({
                          type: 'updateEvent',
                          id: e.id,
                          patch: { performerId: ev.target.value === '' ? null : ev.target.value },
                        })
                      }
                    >
                      <option value="">{se.performerNoneOption}</option>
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
                      aria-label={se.typeAriaLabel(e.id)}
                      onChange={(ev) =>
                        dispatch({
                          type: 'updateEvent',
                          id: e.id,
                          patch: { eventType: ev.target.value as EventType },
                        })
                      }
                    >
                      {EVENT_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {t.setup.fields.eventType[type]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      value={e.text}
                      aria-label={se.textAriaLabel(e.id)}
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
        <p className="field-hint">{se.detailHint}</p>
      )}
    </div>
  )
}
