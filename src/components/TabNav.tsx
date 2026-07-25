import type { ReactElement } from 'react'
import type { ScreenId } from '../app/screens'
import { useT } from '../i18n/locale'

interface TabNavProps {
  tabs: readonly ScreenId[]
  activeScreen: ScreenId
  onSelect: (id: ScreenId) => void
}

/** 上部タブナビゲーション（ui_design.md §0） */
export function TabNav({ tabs, activeScreen, onSelect }: TabNavProps): ReactElement {
  const t = useT()
  return (
    <nav className="tab-nav" aria-label={t.common.tabNavAriaLabel}>
      {tabs.map((id) => {
        const isActive = id === activeScreen
        return (
          <button
            key={id}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            className={isActive ? 'tab-button tab-button--active' : 'tab-button'}
            onClick={() => onSelect(id)}
          >
            {t.common.tabs[id]}
          </button>
        )
      })}
    </nav>
  )
}
