/**
 * 言語切替の仕組み（docs/ui_design.md §6、docs/i18n.md、P2-2 / P2-3）。
 *
 * 外部ライブラリ（react-i18next 等）は導入せず、依存最小方針（ui_design §6）に沿って
 * 自前の Context + 型付き辞書オブジェクトで実装する。辞書はキー引きの文字列ではなく
 * ネストしたオブジェクトツリー（`t.setup.title` 等）にすることで、TypeScript strict が
 * 存在しないキーの参照をコンパイル時に検出できる（キー未解決で生キーが画面に出る事故が
 * 構造的に起こらない）。パラメータ付き文言（`イベント ${id} を選択`等）は文字列ではなく
 * 関数として辞書に持たせる（`t.setup.selectEvent(id)`）。
 *
 * P2-3 で 'ja' / 'en' の 2 言語に対応。初期値はブラウザ言語 + localStorage の保存値から
 * 決まり（localeStorage.ts）、`setLocale()` で即時切替・保存される。テストや Storybook で
 * 固定したい場合は `initialLocale` / `persist={false}` を渡す。
 */
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react'
import { z } from 'zod'
import { dictionaries, type Dictionary, type Locale } from './dictionaries'
import { setActiveLocale } from './activeLocale'
import { resolveInitialLocale, writeStoredLocale } from './localeStorage'

/**
 * 非 React 層（zod スキーマ・configIo・storage）と zod 自身の既定メッセージを現在の言語へ
 * 同期する。描画中の副作用を避けるため state 更新と同じタイミングで呼ぶ（初期化時と切替時）。
 */
function syncNonReactLocale(locale: Locale): void {
  setActiveLocale(locale)
  z.config(locale === 'ja' ? z.locales.ja() : z.locales.en())
}

interface LocaleContextValue {
  locale: Locale
  t: Dictionary
  setLocale: (locale: Locale) => void
}

const LocaleContext = createContext<LocaleContextValue | null>(null)

export function LocaleProvider({
  children,
  initialLocale,
  persist = true,
}: {
  children: ReactNode
  /** 明示指定（テスト用）。未指定なら localStorage → navigator.language の順で決定する */
  initialLocale?: Locale
  /** false で localStorage への保存を止める（テスト用） */
  persist?: boolean
}): ReactElement {
  const [locale, setLocaleState] = useState<Locale>(() => {
    const initial = initialLocale ?? resolveInitialLocale()
    syncNonReactLocale(initial)
    return initial
  })

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next)
      syncNonReactLocale(next)
      if (persist) writeStoredLocale(next)
    },
    [persist],
  )

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, t: dictionaries[locale], setLocale }),
    [locale, setLocale],
  )
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

function useLocaleContext(): LocaleContextValue {
  const ctx = useContext(LocaleContext)
  if (ctx === null) throw new Error('useT / useLocale は LocaleProvider の内側で使用してください')
  return ctx
}

/** 現在の言語の辞書ツリーを返す（`t.setup.title` のようにキー引きする） */
export function useT(): Dictionary {
  return useLocaleContext().t
}

/** 現在の言語コードを返す（ⓘ辞書等、locale をキーに持つ構造の picking 用） */
export function useLocale(): Locale {
  return useLocaleContext().locale
}

/** 表示言語を切り替える（即時反映 + localStorage 保存） */
export function useSetLocale(): (locale: Locale) => void {
  return useLocaleContext().setLocale
}
