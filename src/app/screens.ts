/**
 * 画面定義（ui_design.md §0: 上部タブナビゲーション）。
 * Setup / Simulation / Results / Monte Carlo / About の 5 画面で構成する。
 * タブ表示ラベルは i18n 辞書（ja.common.tabs、TabNav が参照）に持つ。
 */
export const SCREEN_IDS = ['setup', 'simulation', 'results', 'monteCarlo', 'about'] as const

export type ScreenId = (typeof SCREEN_IDS)[number]
