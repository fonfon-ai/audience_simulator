import type { ReactElement } from 'react'
import type { ScreenId, ScreenTab } from '../app/screens'

interface TabNavProps {
  tabs: readonly ScreenTab[]
  activeScreen: ScreenId
  onSelect: (id: ScreenId) => void
}

/** 上部タブナビゲーション（ui_design.md §0） */
export function TabNav({ tabs, activeScreen, onSelect }: TabNavProps): ReactElement {
  return (
    <nav className="tab-nav" aria-label="画面切り替え">
      {tabs.map((tab) => {
        const isActive = tab.id === activeScreen
        return (
          <button
            key={tab.id}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            className={isActive ? 'tab-button tab-button--active' : 'tab-button'}
            onClick={() => onSelect(tab.id)}
          >
            {tab.label}
          </button>
        )
      })}
    </nav>
  )
}
