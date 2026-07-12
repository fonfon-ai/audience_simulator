import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { usePlayback } from '../features/simulation/usePlayback'

/**
 * requestAnimationFrame を手動制御して usePlayback の速度換算・4tick 間引き・
 * fullPrecision 遷移を検証する（R13 の中核）。
 */
let rafCallbacks: Array<(ts: number) => void> = []

beforeEach(() => {
  rafCallbacks = []
  vi.stubGlobal('requestAnimationFrame', (cb: (ts: number) => void) => {
    rafCallbacks.push(cb)
    return rafCallbacks.length
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
})

/** 直近に登録された rAF コールバックを1回、指定タイムスタンプで発火する */
function tickRaf(ts: number): void {
  const cbs = rafCallbacks
  rafCallbacks = []
  act(() => {
    for (const cb of cbs) cb(ts)
  })
}

describe('usePlayback', () => {
  it('初期状態は displayTick=0・停止・速度1・全精度', () => {
    const { result } = renderHook(() => usePlayback(100, 0.25))
    expect(result.current.displayTick).toBe(0)
    expect(result.current.playing).toBe(false)
    expect(result.current.speed).toBe(1)
    expect(result.current.fullPrecision).toBe(true)
  })

  it('Step は 1tick 進め、全精度になる', () => {
    const { result } = renderHook(() => usePlayback(100, 0.25))
    act(() => result.current.step())
    expect(result.current.displayTick).toBe(1)
    expect(result.current.fullPrecision).toBe(true)
    act(() => result.current.step())
    expect(result.current.displayTick).toBe(2)
  })

  it('Reset は 0 に戻す', () => {
    const { result } = renderHook(() => usePlayback(100, 0.25))
    act(() => result.current.step())
    act(() => result.current.step())
    act(() => result.current.reset())
    expect(result.current.displayTick).toBe(0)
    expect(result.current.fullPrecision).toBe(true)
  })

  it('再生中は速度×経過秒で進み、4tick 間引き・非全精度で表示更新（R13）', () => {
    // tickSeconds=0.25, speed=1 → 1秒で 4tick 進む
    const { result } = renderHook(() => usePlayback(100, 0.25))
    act(() => result.current.play())
    expect(result.current.playing).toBe(true)
    tickRaf(0) // 基準タイムスタンプ
    tickRaf(1000) // +1秒 → tickRef=4 → displayFloor=4
    expect(result.current.displayTick).toBe(4)
    expect(result.current.fullPrecision).toBe(false)
  })

  it('速度 2x は同じ経過秒で倍進む', () => {
    const { result } = renderHook(() => usePlayback(100, 0.25))
    act(() => result.current.setSpeed(2))
    act(() => result.current.play())
    tickRaf(0)
    tickRaf(1000) // +1秒 × speed2 → 8tick
    expect(result.current.displayTick).toBe(8)
  })

  it('終端に達すると自動停止し displayTick=totalTicks', () => {
    const { result } = renderHook(() => usePlayback(4, 0.25))
    act(() => result.current.play())
    tickRaf(0)
    tickRaf(1000) // +1秒 → 4tick で終端
    expect(result.current.displayTick).toBe(4)
    expect(result.current.playing).toBe(false)
  })
})
