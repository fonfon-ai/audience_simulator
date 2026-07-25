import type { ReactElement } from 'react'
import type { ScriptEvent, ScriptMetrics, TimelinePoint } from '../../simulation/models/types'
import { useT } from '../../i18n/locale'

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
  const t = useT()
  // 台本尺 [0, durationSeconds] に限定（公演後の afterglow 余韻は描画しない。中だるみ網掛けが
  // 公演後に出ないように。Simulation の TimelinePanel と同じ範囲）。
  const scoped = timeline.filter((p) => p.time <= durationSeconds + 1e-9)
  const maxTime = Math.max(tickSeconds, durationSeconds)
  const xForTime = (time: number): number => (Math.max(0, Math.min(maxTime, time)) / maxTime) * W
  const y = (v: number): number => H - Math.max(0, Math.min(1, v)) * H

  // 曲線・網掛け・イベント目盛を同一の時間軸（xForTime）に統一
  const points =
    scoped.length === 0
      ? ''
      : scoped.length === 1
        ? `0,${y(scoped[0]?.laughersFraction ?? 0)} ${W},${y(scoped[0]?.laughersFraction ?? 0)}`
        : scoped.map((p) => `${xForTime(p.time).toFixed(2)},${y(p.laughersFraction).toFixed(2)}`).join(' ')

  return (
    <svg
      className="results-laughter-svg"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={t.results.laughterChart.ariaLabel}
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
