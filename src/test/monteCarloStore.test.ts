import { describe, expect, it } from 'vitest'
import {
  clampRuns,
  makeInitialMcState,
  mcReducer,
  MC_MAX_RUNS,
  MC_MIN_RUNS,
  type McState,
} from '../features/monteCarlo/monteCarloStore'

describe('clampRuns（実行回数上限 200 の強制）', () => {
  it('範囲内はそのまま整数化', () => {
    expect(clampRuns(30)).toBe(30)
    expect(clampRuns(1)).toBe(1)
    expect(clampRuns(200)).toBe(200)
    expect(clampRuns(12.7)).toBe(13)
  })

  it('200 超は 200 に、1 未満は 1 にクランプ', () => {
    expect(clampRuns(500)).toBe(MC_MAX_RUNS)
    expect(clampRuns(201)).toBe(MC_MAX_RUNS)
    expect(clampRuns(0)).toBe(MC_MIN_RUNS)
    expect(clampRuns(-5)).toBe(MC_MIN_RUNS)
  })

  it('非有限は下限にフォールバック', () => {
    expect(clampRuns(Number.NaN)).toBe(MC_MIN_RUNS)
    expect(clampRuns(Number.POSITIVE_INFINITY)).toBe(MC_MAX_RUNS)
  })
})

describe('mcReducer', () => {
  const init: McState = makeInitialMcState()

  it('setRuns はクランプする', () => {
    expect(mcReducer(init, { type: 'setRuns', runs: 999 }).runsInput).toBe(MC_MAX_RUNS)
    expect(mcReducer(init, { type: 'setRuns', runs: 0 }).runsInput).toBe(MC_MIN_RUNS)
  })

  it('setBaseSeed は整数化', () => {
    expect(mcReducer(init, { type: 'setBaseSeed', baseSeed: 42.9 }).baseSeedInput).toBe(42)
  })

  it('setMode で mode を切り替える', () => {
    expect(mcReducer(init, { type: 'setMode', mode: 'ab' }).mode).toBe('ab')
  })

  it('clearA は frozenA と comparison を同時に消す', () => {
    const withA: McState = {
      ...init,
      frozenA: {
        condition: {} as never,
        digest: 'x',
        summary: {} as never,
      },
      comparison: { runs: 3 } as never,
    }
    const next = mcReducer(withA, { type: 'clearA' })
    expect(next.frozenA).toBeNull()
    expect(next.comparison).toBeNull()
  })
})
