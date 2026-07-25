import { useMemo, type ReactElement } from 'react'
import type { PlaybackFrame, PlaybackModel } from '../../simulation/playback'
import { classifyReaction, reactionFor } from '../../simulation/playback'
import { useT } from '../../i18n/locale'
import { quantizeIntensity, REACTION_CLASS_LABEL, REACTION_CLASS_MARKER } from './display'

export interface VenueToggles {
  showNotUnderstood: boolean
  showOffended: boolean
  showNotAttending: boolean
}

const SEAT = 22
const PAD = 14
// 半径は色に依存しない冗長チャネル。段階差を判読可能にするためレンジを広く取る（S10レビュー #5）
const BASE_R = 3
const MAX_R = SEAT / 2 - 1

/**
 * 強度段階(0..8)の塗り色（白→暖色）。color のみに依存しないよう半径も併用する。
 * 低段階でも彩度を上げて視認性を確保し、上段は濃い残り火色へ抜ける（S12 スタイリング）。
 * level 0 は「静音の席がそこにある」ことが分かる冷色寄りニュートラル。
 */
const LEVEL_COLORS = [
  '#eef1f4', // 0 静音
  '#ffe8a3', // 1
  '#ffd166', // 2
  '#ffb43d', // 3
  '#fb9223', // 4
  '#f2751a', // 5
  '#e35513', // 6
  '#cf330e', // 7
  '#a81d09', // 8
]

function levelColor(level: number): string {
  const i = Math.max(0, Math.min(LEVEL_COLORS.length - 1, Math.round(level)))
  return LEVEL_COLORS[i] as string
}

/** Simulation 会場ビュー（F6・SVG 座席グリッド、docs/ui_design.md §2） */
export function VenueView({
  model,
  frame,
  fullPrecision,
  toggles,
  selectedId,
  onSelect,
}: {
  model: PlaybackModel
  frame: PlaybackFrame
  fullPrecision: boolean
  toggles: VenueToggles
  selectedId: string | null
  onSelect: (id: string) => void
}): ReactElement {
  const t = useT()
  const vv = t.simulation.venueView
  const dims = useMemo(() => {
    let maxRow = 0
    let maxCol = 0
    for (const a of model.agents) {
      maxRow = Math.max(maxRow, a.seat.row)
      maxCol = Math.max(maxCol, a.seat.col)
    }
    return { rows: maxRow + 1, cols: maxCol + 1 }
  }, [model.agents])

  const width = PAD * 2 + Math.max(1, dims.cols) * SEAT
  const height = PAD * 2 + Math.max(1, dims.rows) * SEAT
  const currentEventId = frame.currentEvent?.id ?? null
  const performerName =
    frame.currentEvent?.performerId != null
      ? (model.performers.find((p) => p.id === frame.currentEvent?.performerId)?.name ??
        frame.currentEvent.performerId)
      : '—'

  return (
    <div className="venue-view">
      <div className="stage-banner">
        <span className="stage-tag">STAGE</span>
        {frame.currentEvent !== null ? (
          <>
            <span className="stage-performer">{performerName}</span>
            <span className="event-badge">{frame.currentEvent.eventType}</span>
            <span className="stage-text">{frame.currentEvent.text || t.simulation.silenceFallback}</span>
          </>
        ) : (
          <span className="stage-text">{vv.beforeStart}</span>
        )}
      </div>

      {model.agents.length === 0 ? (
        <p className="field-hint">{vv.emptyAudienceHint}</p>
      ) : (
        <div className="venue-scroll">
          <svg
            className="venue-svg"
            viewBox={`0 0 ${width} ${height}`}
            width={width}
            height={height}
            role="group"
            aria-label={vv.venueAriaLabel(model.agents.length)}
          >
            {model.agents.map((agent) => {
              const intensity = frame.agentIntensity[agent.index] ?? 0
              const level = quantizeIntensity(intensity, fullPrecision)
              const cx = PAD + agent.seat.col * SEAT + SEAT / 2
              const cy = PAD + agent.seat.row * SEAT + SEAT / 2
              const r = BASE_R + (level / 8) * (MAX_R - BASE_R)
              const selected = agent.id === selectedId

              const reaction =
                currentEventId !== null ? reactionFor(model, currentEventId, agent.id) : undefined
              const cls = reaction !== undefined ? classifyReaction(reaction) : 'none'
              let overlay: string | null = null
              // トグルの意味とマーカーを一致させる（notPerceived は notUnderstood トグルに畳み込まない。S10レビュー #4）
              if (toggles.showNotUnderstood && cls === 'notUnderstood') {
                overlay = REACTION_CLASS_MARKER.notUnderstood
              } else if (toggles.showOffended && cls === 'offended') {
                overlay = REACTION_CLASS_MARKER.offended
              } else if (toggles.showNotAttending && cls === 'notAttending') {
                overlay = REACTION_CLASS_MARKER.notAttending
              }

              // フォーカス中の席の動的状態も SR に伝える（S10レビュー #6）
              const status =
                level > 0 ? vv.laughIntensityStatus(Math.round(level)) : REACTION_CLASS_LABEL[cls]
              return (
                <g key={agent.id}>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill={levelColor(level)}
                    stroke={selected ? '#1f6feb' : '#c4ccd4'}
                    strokeWidth={selected ? 2.5 : 0.75}
                    tabIndex={0}
                    role="button"
                    aria-label={vv.seatAriaLabel(agent.seat.row, agent.seat.col, agent.id, status)}
                    style={{ cursor: 'pointer' }}
                    onClick={() => onSelect(agent.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelect(agent.id)
                      }
                    }}
                  />
                  {overlay !== null ? (
                    <text
                      x={cx}
                      y={cy}
                      className="seat-overlay"
                      textAnchor="middle"
                      dominantBaseline="central"
                    >
                      {overlay}
                    </text>
                  ) : null}
                </g>
              )
            })}
          </svg>
        </div>
      )}

      <p className="venue-legend">
        {vv.legendPre}
        {fullPrecision ? vv.legendStepSuffix : vv.legendPlaySuffix}
      </p>
    </div>
  )
}
