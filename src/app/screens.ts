/**
 * 画面定義（ui_design.md §0: 上部タブナビゲーション）。
 * Setup / Simulation / Results / Monte Carlo / About の 5 画面で構成する。
 */
export const SCREEN_IDS = ['setup', 'simulation', 'results', 'monteCarlo', 'about'] as const

export type ScreenId = (typeof SCREEN_IDS)[number]

export interface ScreenTab {
  id: ScreenId
  /** タブに表示するラベル */
  label: string
}

export const SCREEN_TABS: readonly ScreenTab[] = [
  { id: 'setup', label: 'Setup' },
  { id: 'simulation', label: 'Simulation' },
  { id: 'results', label: 'Results' },
  { id: 'monteCarlo', label: 'Monte Carlo' },
  { id: 'about', label: 'About' },
]
