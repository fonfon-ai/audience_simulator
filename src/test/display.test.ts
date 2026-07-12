import { describe, expect, it } from 'vitest'
import {
  formatMmSs,
  INTENSITY_LEVELS,
  quantizeIntensity,
  REACTION_CLASS_LABEL,
  REACTION_CLASS_MARKER,
  whyNotLaugh,
} from '../features/simulation/display'

describe('quantizeIntensity（8 段階量子化・R13）', () => {
  it('再生時（full=false）は ceil で 0..8 に量子化', () => {
    expect(quantizeIntensity(0, false)).toBe(0)
    expect(quantizeIntensity(-1, false)).toBe(0)
    expect(quantizeIntensity(0.01, false)).toBe(1) // ceil(0.08)
    expect(quantizeIntensity(0.5, false)).toBe(4) // ceil(4)
    expect(quantizeIntensity(0.51, false)).toBe(5) // ceil(4.08)
    expect(quantizeIntensity(1, false)).toBe(INTENSITY_LEVELS)
    expect(quantizeIntensity(2, false)).toBe(INTENSITY_LEVELS) // 上限 clamp
  })

  it('Step 時（full=true）は量子化せず連続値（0..8）を返す', () => {
    expect(quantizeIntensity(0, true)).toBe(0)
    expect(quantizeIntensity(0.5, true)).toBeCloseTo(4, 10)
    expect(quantizeIntensity(0.3, true)).toBeCloseTo(2.4, 10)
    expect(quantizeIntensity(2, true)).toBe(INTENSITY_LEVELS) // 上限 clamp
  })
})

describe('formatMmSs', () => {
  it('mm:ss に整形（切り捨て・負値クランプ）', () => {
    expect(formatMmSs(0)).toBe('00:00')
    expect(formatMmSs(0.9)).toBe('00:00')
    expect(formatMmSs(65)).toBe('01:05')
    expect(formatMmSs(155)).toBe('02:35')
    expect(formatMmSs(-5)).toBe('00:00')
  })
})

describe('反応クラスのラベル・マーカー', () => {
  it('notAttending と notPerceived のマーカーが一意に区別できる（S10レビュー #4）', () => {
    expect(REACTION_CLASS_MARKER.notAttending).not.toBe(REACTION_CLASS_MARKER.notPerceived)
  })

  it('4 区別すべてに日本語ラベルがある', () => {
    expect(REACTION_CLASS_LABEL.notUnderstood).toBe('理解できなかった')
    expect(REACTION_CLASS_LABEL.understoodNotAmused).toBe('理解したが面白くない')
    expect(REACTION_CLASS_LABEL.suppressed).toBe('面白いが声に出さなかった')
    expect(REACTION_CLASS_LABEL.contagionLaugh).toBe('つられ笑い')
  })
})

describe('whyNotLaugh', () => {
  it('非表出クラスは 1 文の説明を返し、笑い/none は空', () => {
    expect(whyNotLaugh('notUnderstood')).toMatch(/理解できなかった/)
    expect(whyNotLaugh('suppressed')).toMatch(/声には出しませんでした/)
    expect(whyNotLaugh('offended')).toMatch(/不快/)
    expect(whyNotLaugh('spontaneousLaugh')).toBe('')
    expect(whyNotLaugh('none')).toBe('')
  })
})
