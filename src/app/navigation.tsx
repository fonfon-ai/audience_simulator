/**
 * 画面間プログラム遷移（docs/ui_design.md §0/§4）。
 * タブ切り替え（TabNav）に加えて、Monte Carlo 画面の「seed を Setup に転送して単発再現」
 * のような画面をまたぐ操作のために、任意のコンポーネントから navigate(screenId) を呼べる
 * 軽量な Context を提供する。App が activeScreen の setter を値として渡す。
 */
import { createContext, useContext, type ReactElement, type ReactNode } from 'react'
import type { ScreenId } from './screens'

export type NavigateFn = (screen: ScreenId) => void

const NavigationContext = createContext<NavigateFn | null>(null)

export function NavigationProvider({
  navigate,
  children,
}: {
  navigate: NavigateFn
  children: ReactNode
}): ReactElement {
  return <NavigationContext.Provider value={navigate}>{children}</NavigationContext.Provider>
}

export function useNavigate(): NavigateFn {
  const ctx = useContext(NavigationContext)
  if (ctx === null) throw new Error('useNavigate は NavigationProvider の内側で使用してください')
  return ctx
}
