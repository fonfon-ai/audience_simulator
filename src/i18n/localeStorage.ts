/**
 * 表示言語の初期値決定と永続化（P2-3、docs/i18n.md §8）。
 *
 * - 初期値: localStorage に保存済みの選択があればそれを使い、無ければ navigator.language
 *   を見て日本語（`ja` / `ja-JP` 等）なら 'ja'、それ以外は 'en'。
 * - 保存先はこのブラウザの localStorage のみ（外部送信なし。PRIVACY.md / About と同じ方針）。
 * - localStorage が使えない環境（プライバシーモード等）でも例外にせず既定へフォールバックする。
 *
 * 台本スロット（`cas:slot:`）とは別キーで、保存するのは 'ja' | 'en' の 2 値のみ。
 */
import { isLocale, type Locale } from './dictionaries'

export const LOCALE_STORAGE_KEY = 'cas:locale'

/** 既定言語（navigator が読めない環境のフォールバック） */
const FALLBACK_LOCALE: Locale = 'en'

/** ブラウザ言語から既定ロケールを決める（`ja` 始まりなら 'ja'、他は 'en'） */
export function detectBrowserLocale(): Locale {
  if (typeof navigator === 'undefined') return FALLBACK_LOCALE
  const candidates = [...(navigator.languages ?? []), navigator.language].filter(
    (tag): tag is string => typeof tag === 'string' && tag.length > 0,
  )
  for (const tag of candidates) {
    // 'ja' / 'ja-JP' / 'ja-JP-u-ca-japanese' 等をすべて日本語として扱う。
    // 一部の WebView が返す 'ja_JP'（非 BCP47）も拾えるよう '_' でも区切る
    if (tag.toLowerCase().split(/[-_]/)[0] === 'ja') return 'ja'
  }
  return FALLBACK_LOCALE
}

/** 保存済みの選択を読む（未保存・不正値・localStorage 不可なら undefined） */
export function readStoredLocale(): Locale | undefined {
  try {
    if (typeof globalThis === 'undefined' || globalThis.localStorage === undefined) return undefined
    const raw = globalThis.localStorage.getItem(LOCALE_STORAGE_KEY)
    return isLocale(raw) ? raw : undefined
  } catch {
    // プライバシーモード等で localStorage アクセス自体が例外を投げることがある
    return undefined
  }
}

/** 選択を保存する（失敗しても致命的ではないので握りつぶす） */
export function writeStoredLocale(locale: Locale): void {
  try {
    if (typeof globalThis === 'undefined' || globalThis.localStorage === undefined) return
    globalThis.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // 容量超過・アクセス不可でも言語切替自体は継続させる
  }
}

/** 初期ロケール: 保存済み選択 > ブラウザ言語 */
export function resolveInitialLocale(): Locale {
  return readStoredLocale() ?? detectBrowserLocale()
}
