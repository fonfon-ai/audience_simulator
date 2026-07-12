import { useCallback, useEffect, useRef, useState } from 'react'

/** 表示更新の間引き幅（tick）。4 tick = 1 秒（tickSeconds=0.25）。docs/design_review.md R13 */
const DISPLAY_STRIDE = 4

export type PlaybackSpeed = 0.5 | 1 | 2 | 4

export interface PlaybackControls {
  /** 表示に使う tick（再生中は 4tick 間引き、Step 時は全精度） */
  displayTick: number
  playing: boolean
  speed: PlaybackSpeed
  /** Step 実行直後など、全精度描画すべきフレームか（R13） */
  fullPrecision: boolean
  setSpeed: (s: PlaybackSpeed) => void
  play: () => void
  pause: () => void
  step: () => void
  reset: () => void
}

/**
 * 再生カーソル制御（docs/ui_design.md §2、design_review.md R13）。
 * requestAnimationFrame で速度倍率を吸収し、再生中は 4tick(1秒)ごとに間引いて再描画する。
 * Step は 1tick 進めて全精度描画する。
 */
export function usePlayback(totalTicks: number, tickSeconds: number): PlaybackControls {
  const [displayTick, setDisplayTick] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeedState] = useState<PlaybackSpeed>(1)
  const [fullPrecision, setFullPrecision] = useState(true)

  const tickRef = useRef(0) // 連続値の再生位置
  const lastDisplayRef = useRef(0) // 最後に描画した間引き tick
  const speedRef = useRef<PlaybackSpeed>(speed)
  speedRef.current = speed
  const rafRef = useRef<number | null>(null)
  const lastTsRef = useRef<number | null>(null)

  // totalTicks が変わったら（config 変更・再構築）先頭へ戻す
  useEffect(() => {
    setPlaying(false)
    tickRef.current = 0
    lastDisplayRef.current = 0
    setFullPrecision(true)
    setDisplayTick(0)
  }, [totalTicks, tickSeconds])

  useEffect(() => {
    if (!playing) return
    lastTsRef.current = null
    const loop = (ts: number): void => {
      if (lastTsRef.current === null) lastTsRef.current = ts
      const dtSec = (ts - lastTsRef.current) / 1000
      lastTsRef.current = ts
      const ticksAdvanced = (speedRef.current * dtSec) / tickSeconds
      tickRef.current = Math.min(totalTicks, tickRef.current + ticksAdvanced)

      const displayFloor = Math.floor(tickRef.current / DISPLAY_STRIDE) * DISPLAY_STRIDE
      if (displayFloor !== lastDisplayRef.current) {
        lastDisplayRef.current = displayFloor
        setFullPrecision(false)
        setDisplayTick(displayFloor)
      }
      if (tickRef.current >= totalTicks) {
        setPlaying(false)
        setDisplayTick(totalTicks)
        return
      }
      rafRef.current = requestAnimationFrame(loop)
    }
    rafRef.current = requestAnimationFrame(loop)
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [playing, totalTicks, tickSeconds])

  const play = useCallback(() => {
    if (tickRef.current >= totalTicks) {
      tickRef.current = 0
      lastDisplayRef.current = 0
      setDisplayTick(0)
    }
    setFullPrecision(false)
    setPlaying(true)
  }, [totalTicks])

  const pause = useCallback(() => setPlaying(false), [])

  const step = useCallback(() => {
    setPlaying(false)
    const next = Math.min(totalTicks, Math.floor(tickRef.current) + 1)
    tickRef.current = next
    lastDisplayRef.current = Math.floor(next / DISPLAY_STRIDE) * DISPLAY_STRIDE
    setFullPrecision(true)
    setDisplayTick(next)
  }, [totalTicks])

  const reset = useCallback(() => {
    setPlaying(false)
    tickRef.current = 0
    lastDisplayRef.current = 0
    setFullPrecision(true)
    setDisplayTick(0)
  }, [])

  const setSpeed = useCallback((s: PlaybackSpeed) => setSpeedState(s), [])

  return { displayTick, playing, speed, fullPrecision, setSpeed, play, pause, step, reset }
}
