import type { ReactElement } from 'react'
import type { PlaybackControls, PlaybackSpeed } from './usePlayback'
import { useT } from '../../i18n/locale'
import { formatMmSs } from './display'

const SPEEDS: PlaybackSpeed[] = [0.5, 1, 2, 4]

/** Simulation 上部コントロールバー（F5、docs/ui_design.md §2） */
export function ControlBar({
  controls,
  totalTicks,
  tickSeconds,
  durationSeconds,
}: {
  controls: PlaybackControls
  totalTicks: number
  tickSeconds: number
  durationSeconds: number
}): ReactElement {
  const t = useT()
  const { displayTick, playing, speed } = controls
  const currentSeconds = displayTick * tickSeconds
  const progress = totalTicks > 0 ? displayTick / totalTicks : 0

  return (
    <div className="sim-controlbar">
      <div className="sim-controls">
        {playing ? (
          <button type="button" className="btn" onClick={controls.pause}>
            ⏸ Pause
          </button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={controls.play}>
            ▶ Start
          </button>
        )}
        <button type="button" className="btn" onClick={controls.step} disabled={playing}>
          ⏭ Step
        </button>
        <button type="button" className="btn" onClick={controls.reset}>
          ⟲ Reset
        </button>
      </div>

      <div className="sim-speed" role="group" aria-label={t.simulation.controlBar.speedGroupAriaLabel}>
        {SPEEDS.map((s) => (
          <button
            type="button"
            key={s}
            className={`btn btn-small${s === speed ? ' btn-primary' : ''}`}
            aria-pressed={s === speed}
            onClick={() => controls.setSpeed(s)}
          >
            {s}x
          </button>
        ))}
      </div>

      <div className="sim-time" aria-label={t.simulation.controlBar.timeAriaLabel}>
        <span className="sim-time-text">
          {formatMmSs(currentSeconds)} / {formatMmSs(durationSeconds)}
        </span>
        <div
          className="sim-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <span className="sim-progress-fill" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
    </div>
  )
}
