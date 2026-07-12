import type { ReactElement } from 'react'
import type { ScriptEvent, ScriptMetrics, TimelinePoint } from '../../simulation/models/types'

const W = 100
const H = 44

/** 笑い量時系列（静的）+ longestDrySpell 区間の網掛け（F10・中だるみ可視化） */
export function ResultsLaughterChart({
  timeline,
  tickSeconds,
  events,
  longestDrySpell,
  durationSeconds,
}: {
  timeline: TimelinePoint[]
  tickSeconds: number
  events: ScriptEvent[]
  longestDrySpell: ScriptMetrics['longestDrySpell']
  durationSeconds: number
}): ReactElement {
  const n = timeline.length
  const maxTime = Math.max(tickSeconds, (n - 1) * tickSeconds)
  const xForTime = (t: number): number => (Math.max(0, Math.min(maxTime, t)) / maxTime) * W
  const y = (v: number): number => H - Math.max(0, Math.min(1, v)) * H

  const points =
    n === 0
      ? ''
      : n === 1
        ? `0,${y(timeline[0]?.laughersFraction ?? 0)} ${W},${y(timeline[0]?.laughersFraction ?? 0)}`
        : timeline
            .map((p, i) => `${((i / (n - 1)) * W).toFixed(2)},${y(p.laughersFraction).toFixed(2)}`)
            .join(' ')

  return (
    <svg
      className="results-laughter-svg"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label="会場の笑い量の時系列（中だるみ区間を網掛け表示）"
    >
      {longestDrySpell != null ? (
        <rect
          x={xForTime(longestDrySpell.start)}
          y={0}
          width={Math.max(0, xForTime(longestDrySpell.end) - xForTime(longestDrySpell.start))}
          height={H}
          fill="#e1e6ea"
          opacity={0.8}
        />
      ) : null}
      {durationSeconds > 0
        ? events.map((e) => (
            <line
              key={e.id}
              x1={xForTime(e.startTime)}
              y1={0}
              x2={xForTime(e.startTime)}
              y2={H}
              stroke="#eef1f4"
              strokeWidth={0.5}
            />
          ))
        : null}
      <polyline points={points} fill="none" stroke="#dc2626" strokeWidth={1.2} />
    </svg>
  )
}
