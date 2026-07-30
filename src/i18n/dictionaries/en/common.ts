/**
 * English dictionary for the app shell (App / TabNav / screens / AppFooter, docs/ui_design.md §0).
 * Typed against the ja counterpart so missing/extra keys are compile errors (docs/i18n.md §6).
 */
import type { common as jaCommon } from '../ja/common'

export const common: typeof jaCommon = {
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
  screenLoading: 'Loading the screen.',
  tabNavAriaLabel: 'Switch screen',
  infoTipAriaLabel: (label: string): string => `About ${label}`,
  footerDisclaimer:
    'This app is a simulator built on a hypothetical model. It does not judge whether material is funny.',
  languageToggleAriaLabel: 'Language',
  languageJa: '日本語',
  languageEn: 'English',
}
