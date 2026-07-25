import type { ReactElement } from 'react'
import { MODEL_VERSION } from '../simulation/models/coefficients'
import { useT } from '../i18n/locale'

/**
 * 全画面共通フッター（ui_design.md §0）。
 * 仮説モデルであることの免責と modelVersion を常時表示する。
 */
export function AppFooter(): ReactElement {
  const t = useT()
  return (
    <footer className="app-footer">
      <p>{t.common.footerDisclaimer}</p>
      <p className="app-footer-version">modelVersion: {MODEL_VERSION}</p>
    </footer>
  )
}
