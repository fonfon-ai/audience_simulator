import type { ReactElement } from 'react'
import { LOCALES, type Locale } from '../i18n/dictionaries'
import { useLocale, useSetLocale, useT } from '../i18n/locale'

/**
 * 表示言語の手動トグル（P2-3、docs/i18n.md §8）。
 * ヘッダー右上に置き、押した瞬間に全画面へ反映される（辞書ツリーを Context で差し替えるだけ）。
 * 選択は localStorage に保存され、再訪時に復元される。
 */
export function LanguageToggle(): ReactElement {
  const t = useT()
  const locale = useLocale()
  const setLocale = useSetLocale()

  const labels: Record<Locale, string> = { ja: t.common.languageJa, en: t.common.languageEn }

  return (
    <div className="language-toggle" role="group" aria-label={t.common.languageToggleAriaLabel}>
      {LOCALES.map((code) => {
        const isActive = code === locale
        return (
          <button
            key={code}
            type="button"
            className={isActive ? 'btn btn-small btn-primary' : 'btn btn-small'}
            aria-pressed={isActive}
            lang={code}
            onClick={() => setLocale(code)}
          >
            {labels[code]}
          </button>
        )
      })}
    </div>
  )
}
