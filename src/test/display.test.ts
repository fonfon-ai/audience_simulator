import { describe, expect, it } from 'vitest'
import {
  formatMmSs,
  INTENSITY_LEVELS,
  quantizeIntensity,
  reactionClassLabel,
  REACTION_CLASS_MARKER,
  whyNotLaugh,
} from '../features/simulation/display'
import { dictionaries } from '../i18n/dictionaries'

const ja = dictionaries.ja
const en = dictionaries.en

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
    expect(reactionClassLabel(ja, 'notUnderstood')).toBe('理解できなかった')
    expect(reactionClassLabel(ja, 'understoodNotAmused')).toBe('理解したが面白くない')
    expect(reactionClassLabel(ja, 'suppressed')).toBe('面白いが声に出さなかった')
    expect(reactionClassLabel(ja, 'contagionLaugh')).toBe('つられ笑い')
  })

  it('ラベルは辞書に追従する（en では英語を返す）', () => {
    expect(reactionClassLabel(en, 'notUnderstood')).toBe(en.simulation.reactionClassLabel.notUnderstood)
    expect(reactionClassLabel(en, 'notUnderstood')).not.toBe(reactionClassLabel(ja, 'notUnderstood'))
  })
})

describe('whyNotLaugh', () => {
  it('非表出クラスは 1 文の説明を返し、笑い/none は空', () => {
    expect(whyNotLaugh(ja, 'notUnderstood')).toMatch(/理解できなかった/)
    expect(whyNotLaugh(ja, 'suppressed')).toMatch(/声には出しませんでした/)
    expect(whyNotLaugh(ja, 'offended')).toMatch(/不快/)
    expect(whyNotLaugh(ja, 'spontaneousLaugh')).toBe('')
    expect(whyNotLaugh(ja, 'none')).toBe('')
  })

  it('en では英語の説明を返す（日本語が混入しない）', () => {
    expect(whyNotLaugh(en, 'notUnderstood')).toBe(en.simulation.whyNotLaugh.notUnderstood)
    expect(whyNotLaugh(en, 'notUnderstood')).not.toMatch(/[぀-ゟ゠-ヿ一-鿿]/)
    expect(whyNotLaugh(en, 'spontaneousLaugh')).toBe('')
  })
})
