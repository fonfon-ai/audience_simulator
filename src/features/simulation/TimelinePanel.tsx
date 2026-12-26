import { useMemo, type ReactElement } from 'react'
import type { PlaybackModel } from '../../simulation/playback'
import { useT } from '../../i18n/locale'

const W = 100
const H = 28
const MAIN_H = 44

// 時系列の系列色。src/index.css の --series-* トークンと一致させ、色相をはっきり分ける。
// （SVG の stroke 属性は CSS 変数 var() を確実には解決しないため、同値の定数で持つ）
const SERIES_LAUGHTER = '#c2604f' // 会場の笑い量（ヒーロー）: テラコッタ（index.css の --series-laughter と同じ）
const SERIES_WARMTH = '#d9a86c' // roomWarmth: 砂色
const SERIES_ATTENTION = '#3f7f86' // collectiveAttention: 青緑
const SERIES_TENSION = '#9a8fc4' // collectiveTension: 薄い菫
const SERIES_FATIGUE = '#56656b' // roomFatigue: スレート
const CURSOR = '#4a7363' // 再生カーソル（アクセントのくすんだ緑）
const EVENT_MARK = '#e1e7e4' // イベント目盛（薄い罫線）

/** 0..1 の系列を viewBox 0..W × 0..height の polyline points 文字列にする（y 反転・上下クランプ） */
function toPoints(values: readonly number[], height: number): string {
  const y = (v: number): string => (height - Math.max(0, Math.min(1, v)) * height).toFixed(2)
  if (values.length === 0) return ''
  if (values.length === 1) return `0,${y(values[0] ?? 0)} ${W},${y(values[0] ?? 0)}`
  const step = W / (values.length - 1)
  return values.map((v, i) => `${(i * step).toFixed(2)},${y(v)}`).join(' ')
}

function Sparkline({
  label,
  values,
  cursorX,
  color,
}: {
  label: string
  values: readonly number[]
  cursorX: number
  color: string
}): ReactElement {
  const t = useT()
  return (
    <div className="sparkline-row">
      <span className="sparkline-label">{label}</span>
      <svg
        className="sparkline-svg"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={t.simulation.timeline.sparklineAriaLabel(label)}
      >
        <polyline points={toPoints(values, H)} fill="none" stroke={color} strokeWidth={1.4} />
        <line x1={cursorX} y1={0} x2={cursorX} y2={H} stroke={CURSOR} strokeWidth={0.8} />
      </svg>
    </div>
  )
}

/** Simulation 時系列パネル（F7、docs/ui_design.md §2） */
export function TimelinePanel({
  model,
  displayTick,
}: {
  model: PlaybackModel
  displayTick: number
}): ReactElement {
  const t = useT()
  const tl = t.simulation.timeline
  // 再生軸に合わせて timeline を [0, totalTicks] に切り詰める（afterglow の余韻 tick は
  // 再生カーソルが到達しない範囲なので描画しない）。これで折れ線・カーソル・イベント目盛・
  // ControlBar の進捗バーが同一の時間軸に揃う（S10レビュー #2/#7/#11/#13）。
  const series = useMemo(() => {
    const points = model.timeline.slice(0, model.totalTicks + 1)
    const laughter: number[] = []
    const warmth: number[] = []
    const attention: number[] = []
    const tension: number[] = []
    const fatigue: number[] = []
    for (const p of points) {
      // 会場の笑い量 = 笑っている観客の割合（DV17）
      laughter.push(p.laughersFraction)
      warmth.push(p.roomWarmth)
      attention.push(p.collectiveAttention)
      tension.push(p.collectiveTension)
      fatigue.push(p.roomFatigue)
    }
    return { laughter, warmth, attention, tension, fatigue }
  }, [model.timeline, model.totalTicks])

  const n = series.laughter.length
  const axisMax = Math.max(1, n - 1) // = totalTicks（イベント目盛 startTime/durationSeconds と一致）
  const cursorX = (Math.min(displayTick, axisMax) / axisMax) * W
  const eventMarks = useMemo(
    () =>
      model.durationSeconds > 0
        ? model.events.map((e) => ({ id: e.id, x: (e.startTime / model.durationSeconds) * W }))
        : [],
    [model.events, model.durationSeconds],
  )

  return (
    <div className="setup-panel timeline-panel" aria-labelledby="timeline-heading">
      <h3 id="timeline-heading">{tl.heading}</h3>

      <div className="laughter-chart">
        <span className="sparkline-label">{tl.laughterLabel}</span>
        <svg
          className="laughter-svg"
          viewBox={`0 0 ${W} ${MAIN_H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={tl.laughterAriaLabel}
        >
          {eventMarks.map((m) => (
            <line key={m.id} x1={m.x} y1={0} x2={m.x} y2={MAIN_H} stroke={EVENT_MARK} strokeWidth={0.6} />
          ))}
          <polyline
            points={toPoints(series.laughter, MAIN_H)}
            fill="none"
            stroke={SERIES_LAUGHTER}
            strokeWidth={1.6}
          />
          <line x1={cursorX} y1={0} x2={cursorX} y2={MAIN_H} stroke={CURSOR} strokeWidth={1} />
        </svg>
      </div>

      <Sparkline label="roomWarmth" values={series.warmth} cursorX={cursorX} color={SERIES_WARMTH} />
      <Sparkline label="collectiveAttention" values={series.attention} cursorX={cursorX} color={SERIES_ATTENTION} />
      <Sparkline label="collectiveTension" values={series.tension} cursorX={cursorX} color={SERIES_TENSION} />
      <Sparkline label="roomFatigue" values={series.fatigue} cursorX={cursorX} color={SERIES_FATIGUE} />
    </div>
  )
}
