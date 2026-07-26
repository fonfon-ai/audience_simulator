/**
 * 台本プリセットの言語出し分け（P2-3、assumptions.md A23）。
 *
 * 台本は **翻訳対象ではなく言語ごとに別コンテンツ**。UI 言語を en にしたときに日本語台本を
 * 出さない（英語版には別途オリジナル英語台本を用意する前提）。判定は
 * `script.metadata.language`（domain_model の既存フィールド）で行い、未指定の台本は
 * 既定言語 'ja' とみなす（既存台本との後方互換）。
 *
 * i18n 辞書側は features を import しない（依存方向は features → i18n の一方向。
 * docs/i18n.md §3）。ここは feature 層なので Locale 型を型 import して使う。
 */
import type { Locale } from '../../i18n/dictionaries'
import type { ScriptPreset } from '../../simulation/models/types'
import { SCRIPT_PRESETS } from '../../simulation/presets/scriptPresets'

/** metadata.language 未指定の台本を何語とみなすか（既存の日本語台本との後方互換） */
export const DEFAULT_SCRIPT_LANGUAGE: Locale = 'ja'

/** 台本の言語タグ（'ja-JP' 等のサブタグ付きも先頭のみで判定する） */
export function scriptPresetLanguage(preset: ScriptPreset): string {
  const tag = preset.script.metadata?.language
  if (tag === undefined || tag === '') return DEFAULT_SCRIPT_LANGUAGE
  return tag.toLowerCase().split('-')[0] ?? DEFAULT_SCRIPT_LANGUAGE
}

/**
 * 現在の表示言語に対応する台本プリセットのみを返す。
 * 対応する台本が無ければ空配列（UI 側で「準備中」を表示する）。
 */
export function scriptPresetsForLocale(locale: Locale): readonly ScriptPreset[] {
  return SCRIPT_PRESETS.filter((preset) => scriptPresetLanguage(preset) === locale)
}
