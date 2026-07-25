import { useMemo, useState, type ReactElement } from 'react'
import { useConfigState } from '../../app/store/configStore'
import { validateSimulationConfig } from '../../schemas'
import { buildPlaybackModelFromConfig, frameAt } from '../../simulation/playback'
import { useT } from '../../i18n/locale'
import { usePlayback } from './usePlayback'
import { ControlBar } from './ControlBar'
import { VenueView, type VenueToggles } from './VenueView'
import { TimelinePanel } from './TimelinePanel'
import { EventLog } from './EventLog'
import { InspectorPanel } from './InspectorPanel'

/**
 * Simulation 画面（docs/ui_design.md §2、product_spec F5〜F9）。
 * 現在の設定を一度実行して再生モデルを作り、Start/Pause/Step/Reset・速度で再生する。
 * 表示は 4tick(1秒) 間引き + 8 段階量子化、Step のみ全精度（design_review R13）。
 */
export function SimulationScreen(): ReactElement {
  const t = useT()
  const ss = t.simulation.screen
  const { config } = useConfigState()
  const validation = useMemo(() => validateSimulationConfig(config), [config])
  const build = useMemo(
    () => (validation.ok ? buildPlaybackModelFromConfig(config) : null),
    [config, validation],
  )
  const model = build?.ok === true ? (build.model ?? null) : null

  const controls = usePlayback(model?.totalTicks ?? 0, model?.tickSeconds ?? 0.25)
  const [toggles, setToggles] = useState<VenueToggles>({
    showNotUnderstood: false,
    showOffended: false,
    showNotAttending: false,
  })
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const frame = useMemo(
    () => (model !== null ? frameAt(model, controls.displayTick) : null),
    [model, controls.displayTick],
  )

  return (
    <section className="screen sim-screen" aria-labelledby="simulation-heading">
      <h2 id="simulation-heading">{ss.heading}</h2>

      {!validation.ok ? (
        <p className="field-warning" role="alert">
          {ss.configError}
        </p>
      ) : build?.ok === false ? (
        <p className="field-warning" role="alert">
          {ss.buildError(build.error)}
        </p>
      ) : model !== null && frame !== null ? (
        <>
          <ControlBar
            controls={controls}
            totalTicks={model.totalTicks}
            tickSeconds={model.tickSeconds}
            durationSeconds={model.durationSeconds}
          />

          <div className="sim-toggles" role="group" aria-label={ss.togglesGroupAriaLabel}>
            <label>
              <input
                type="checkbox"
                checked={toggles.showNotUnderstood}
                onChange={(e) => setToggles((prev) => ({ ...prev, showNotUnderstood: e.target.checked }))}
              />
              {ss.toggleNotUnderstood}
            </label>
            <label>
              <input
                type="checkbox"
                checked={toggles.showOffended}
                onChange={(e) => setToggles((prev) => ({ ...prev, showOffended: e.target.checked }))}
              />
              {ss.toggleOffended}
            </label>
            <label>
              <input
                type="checkbox"
                checked={toggles.showNotAttending}
                onChange={(e) => setToggles((prev) => ({ ...prev, showNotAttending: e.target.checked }))}
              />
              {ss.toggleNotAttending}
            </label>
          </div>

          <div className="sim-columns">
            <VenueView
              model={model}
              frame={frame}
              fullPrecision={controls.fullPrecision}
              toggles={toggles}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
            <TimelinePanel model={model} displayTick={controls.displayTick} />
          </div>

          <div className="sim-columns">
            <EventLog model={model} displayTick={controls.displayTick} />
            <InspectorPanel
              model={model}
              selectedId={selectedId}
              currentEventId={frame.currentEvent?.id ?? null}
            />
          </div>
        </>
      ) : (
        <p className="field-hint">{ss.preparing}</p>
      )}
    </section>
  )
}
