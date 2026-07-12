/**
 * Simulation 画面の表示ヘルパー（docs/ui_design.md §2）。
 * 強度の 8 段階量子化・時刻整形・反応クラスの日本語ラベル/マーカー形状。
 */
import type { ReactionClass } from '../../simulation/playback'

/** 表示の量子化段階数（0 = 無音 + 8 段階。design_review.md R13） */
export const INTENSITY_LEVELS = 8

/**
 * 強度(0..1)を 0..8 の段階へ量子化する（0 = 無音）。
 * full=true（Step 時）は量子化せず 0..LEVELS の連続に近い値を返す。
 */
export function quantizeIntensity(intensity: number, full: boolean): number {
  if (intensity <= 0) return 0
  const scaled = intensity * INTENSITY_LEVELS
  return full ? Math.min(INTENSITY_LEVELS, scaled) : Math.min(INTENSITY_LEVELS, Math.ceil(scaled))
}

/** 秒 → mm:ss */
export function formatMmSs(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const mm = Math.floor(s / 60)
  const ss = s % 60
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
}

/** 反応クラスの日本語ラベル（4 区別を含む） */
export const REACTION_CLASS_LABEL: Record<ReactionClass, string> = {
  spontaneousLaugh: '笑った（自発）',
  contagionLaugh: 'つられ笑い',
  notUnderstood: '理解できなかった',
  understoodNotAmused: '理解したが面白くない',
  suppressed: '面白いが声に出さなかった',
  notAttending: '注意が向いていなかった',
  notPerceived: '聞き取れなかった',
  offended: '不快が上回った',
  fatigued: '疲労・飽和',
  none: '—',
}

/**
 * 反応クラスのマーカー形状（色に依存しない冗長表現。a11y）。
 * seat grid / インスペクタ / ログで共通に使う短い記号。
 */
export const REACTION_CLASS_MARKER: Record<ReactionClass, string> = {
  spontaneousLaugh: '●',
  contagionLaugh: '◐',
  notUnderstood: '？',
  understoodNotAmused: '・',
  suppressed: '▷',
  notAttending: '×',
  notPerceived: '◌',
  offended: '▲',
  fatigued: '～',
  none: '·',
}

/** 「この人はなぜ笑わなかったか」を 1 文で（product_spec F9） */
export function whyNotLaugh(reactionClass: ReactionClass): string {
  switch (reactionClass) {
    case 'notUnderstood':
      return 'ネタの内容を理解できなかったため、笑いにつながりませんでした。'
    case 'understoodNotAmused':
      return '内容は理解しましたが、面白いとは感じませんでした。'
    case 'suppressed':
      return '面白いとは感じましたが、声には出しませんでした（抑制）。'
    case 'notAttending':
      return 'この瞬間、注意が舞台に向いていませんでした。'
    case 'notPerceived':
      return '発話が聞き取れない／見えない状態でした。'
    case 'offended':
      return '不快感が面白さを上回りました。'
    case 'fatigued':
      return '疲労・飽和により反応が鈍っていました。'
    default:
      return ''
  }
}
