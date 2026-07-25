/**
 * アプリ共通シェルの辞書（App / TabNav / screens / AppFooter、docs/ui_design.md §0）。
 */
export const common = {
  appTitle: 'Comedy Audience Simulator',
  appSubtitle: 'Hypothesis-driven audience reaction simulation',
  appStatusBadge: 'MVP implementation in progress',
  tabs: {
    setup: 'Setup',
    simulation: 'Simulation',
    results: 'Results',
    monteCarlo: 'Monte Carlo',
    about: 'About',
  },
  tabNavAriaLabel: '画面切り替え',
  footerDisclaimer: '本アプリは仮説モデルによるシミュレーターであり、ネタの面白さを判定するものではありません',
} as const
