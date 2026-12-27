/**
 * 画面定義（ui_design.md §0: 上部タブナビゲーション）。
 * Simulation / Results / Monte Carlo / Setup / About の 5 画面で構成する（タブの並び順。Setup は右から 2 つめ）。
 * 開いたときの画面は Simulation（App.tsx）。
 * タブ表示ラベルは i18n 辞書（ja.common.tabs、TabNav が参照）に持つ。
 */
export const SCREEN_IDS = ['simulation', 'results', 'monteCarlo', 'setup', 'about'] as const

export type ScreenId = (typeof SCREEN_IDS)[number]
