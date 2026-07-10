import type { ReactElement } from 'react'
import { MODEL_VERSION } from '../simulation/models/coefficients'

/**
 * 全画面共通フッター（ui_design.md §0）。
 * 仮説モデルであることの免責と modelVersion を常時表示する。
 */
export function AppFooter(): ReactElement {
  return (
    <footer className="app-footer">
      <p>
        本アプリは仮説モデルによるシミュレーターであり、ネタの面白さを判定するものではありません
      </p>
      <p className="app-footer-version">modelVersion: {MODEL_VERSION}</p>
    </footer>
  )
}
