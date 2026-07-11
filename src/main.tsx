import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { z } from 'zod'
import App from './app/App'
import './index.css'

// zod のデフォルトエラーメッセージを日本語化（UI 言語は日本語のみ。A15）。
// グローバル設定のためエントリポイントで一度だけ行う（schemas 側では行わない）
z.config(z.locales.ja())

const rootElement = document.getElementById('root')
if (rootElement === null) {
  throw new Error('#root 要素が index.html に見つかりません')
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
