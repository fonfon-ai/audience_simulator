/**
 * Simulation 画面の表示ヘルパー（docs/ui_design.md §2）。
 * 強度の 8 段階量子化・時刻整形・反応クラスのマーカー形状。
 * ラベル・「なぜ笑わなかったか」の文言本体は src/i18n/dictionaries/{ja,en}/simulation.ts にある。
 * マーカー記号（●◐？等）は言語非依存のアイコンのためここに残す。
 *
 * P2-3: 文言を返す関数は Dictionary を引数で受け取る。モジュール読み込み時に ja を
 * 束縛すると言語切替に追従できないため（呼び出し側は useT() の結果を渡す）。
 */
import type { ReactionClass } from '../../simulation/playback'
import type { Dictionary } from '../../i18n/dictionaries'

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

/** 反応クラスのラベル（4 区別を含む） */
export function reactionClassLabel(dict: Dictionary, reactionClass: ReactionClass): string {
  return dict.simulation.reactionClassLabel[reactionClass]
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
export function whyNotLaugh(dict: Dictionary, reactionClass: ReactionClass): string {
  switch (reactionClass) {
    case 'notUnderstood':
    case 'understoodNotAmused':
    case 'suppressed':
    case 'notAttending':
    case 'notPerceived':
    case 'offended':
    case 'fatigued':
      return dict.simulation.whyNotLaugh[reactionClass]
    default:
      return ''
  }
}
