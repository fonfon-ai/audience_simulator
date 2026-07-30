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
  /** 画面コードの遅延読み込み中（DV31 の React.lazy）。計算中の表示とは別フェーズ */
  screenLoading: '画面を読み込んでいます。',
  tabNavAriaLabel: '画面切り替え',
  infoTipAriaLabel: (label: string): string => `${label}の説明`,
  footerDisclaimer: '本アプリは仮説モデルによるシミュレーターであり、ネタの面白さを判定するものではありません',
  languageToggleAriaLabel: '表示言語',
  languageJa: '日本語',
  languageEn: 'English',
}
