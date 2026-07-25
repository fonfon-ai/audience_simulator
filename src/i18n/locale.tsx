/**
 * 言語切替の仕組み（docs/ui_design.md §6、P2-2）。
 *
 * 外部ライブラリ（react-i18next 等）は導入せず、依存最小方針（ui_design §6）に沿って
 * 自前の Context + 型付き辞書オブジェクトで実装する。辞書はキー引きの文字列ではなく
 * ネストしたオブジェクトツリー（`t.setup.title` 等）にすることで、TypeScript strict が
 * 存在しないキーの参照をコンパイル時に検出できる（キー未解決で生キーが画面に出る事故が
 * 構造的に起こらない）。パラメータ付き文言（`イベント ${id} を選択`等）は文字列ではなく
 * 関数として辞書に持たせる（`t.setup.selectEvent(id)`）。
 *
 * 現状は 'ja' 固定（Locale = 'ja'）。'en' を追加するときの手順は docs/i18n.md 参照。
 */
import { createContext, useContext, useMemo, type ReactElement, type ReactNode } from 'react'
import { dictionaries, type Dictionary, type Locale } from './dictionaries'

interface LocaleContextValue {
  locale: Locale
  t: Dictionary
}

const LocaleContext = createContext<LocaleContextValue | null>(null)

export function LocaleProvider({
  children,
  locale = 'ja',
}: {
  children: ReactNode
  locale?: Locale
}): ReactElement {
  const value = useMemo<LocaleContextValue>(() => ({ locale, t: dictionaries[locale] }), [locale])
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

/** 現在の言語の辞書ツリーを返す（`t.setup.title` のようにキー引きする） */
export function useT(): Dictionary {
  const ctx = useContext(LocaleContext)
  if (ctx === null) throw new Error('useT は LocaleProvider の内側で使用してください')
  return ctx.t
}

/** 現在の言語コードを返す（ⓘ辞書等、locale をキーに持つ構造の picking 用） */
export function useLocale(): Locale {
  const ctx = useContext(LocaleContext)
  if (ctx === null) throw new Error('useLocale は LocaleProvider の内側で使用してください')
  return ctx.locale
}
