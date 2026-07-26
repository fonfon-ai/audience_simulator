/**
 * 対応言語一覧と辞書レジストリ（docs/ui_design.md §6、docs/i18n.md）。
 */
import { ja } from './ja'
import { en } from './en'

/** 対応言語コード（A15/A23。台本コンテンツは翻訳対象外で言語ごとに別台本） */
export const LOCALES = ['ja', 'en'] as const

export type Locale = (typeof LOCALES)[number]

/** 辞書ツリーの型（ja.ts の形が正。en.ts はこの型で注釈されている） */
export type Dictionary = typeof ja

export const dictionaries: Record<Locale, Dictionary> = { ja, en }

/** 未知の文字列が Locale かを判定する（localStorage 復元・navigator.language 検出で使用） */
export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}
