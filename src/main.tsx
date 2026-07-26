import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './app/App'
import './index.css'

// zod のデフォルトエラーメッセージのロケール設定は LocaleProvider が担当する（P2-3）。
// 表示言語の切替に追従させる必要があるため、エントリポイントでの一度きりの設定はやめ、
// src/i18n/locale.tsx の syncNonReactLocale() が z.config() を呼ぶ形に集約した。

const rootElement = document.getElementById('root')
if (rootElement === null) {
  throw new Error('#root 要素が index.html に見つかりません')
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
