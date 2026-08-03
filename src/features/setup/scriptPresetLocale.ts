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
import {
  DEFAULT_SCRIPT_LANGUAGE as SIMULATION_DEFAULT_SCRIPT_LANGUAGE,
  scriptLanguageOf,
} from '../../simulation/presets/scriptLanguage'

/**
 * metadata.language 未指定の台本を何語とみなすか（既存の日本語台本との後方互換）。
 *
 * 判定そのものは simulation 層（`presets/scriptLanguage.ts`）を正とする。
 * `subculture` を「その台本が前提とする言語文化への親しみ」として引くとき（DV39）と
 * UI の言語出し分けで**同じ判定**でなければならないため、実装を二重に持たない。
 */
export const DEFAULT_SCRIPT_LANGUAGE: Locale = SIMULATION_DEFAULT_SCRIPT_LANGUAGE

/** 台本の言語タグ（'ja-JP' / 'ja_JP' 等のサブタグ付きも先頭のみで判定する） */
export function scriptPresetLanguage(preset: ScriptPreset): string {
  return scriptLanguageOf(preset.script)
}

/**
 * 現在の表示言語に対応する台本プリセットのみを返す。
 * 対応する台本が無ければ空配列（UI 側で「準備中」を表示する）。
 */
export function scriptPresetsForLocale(locale: Locale): readonly ScriptPreset[] {
  return SCRIPT_PRESETS.filter((preset) => scriptPresetLanguage(preset) === locale)
}

/**
 * その言語の既定台本（一覧の先頭）。初期設定（makeDefaultConfig）で使う。
 *
 * en UI の初回訪問で日本語台本が既定として開かれるのを防ぐ（DV27）。その言語の台本が
 * 1 本も無い場合のみ、アプリが台本無しで起動しないよう全体の先頭へフォールバックする
 * （台本 0 本では Setup / Simulation が成立しないため。この経路に入るのは新しい言語を
 * 追加して台本がまだ無い状態だけで、その場合は言語不一致より起動可能性を優先する）。
 */
export function defaultScriptPresetForLocale(locale: Locale): ScriptPreset {
  const forLocale = scriptPresetsForLocale(locale)[0]
  if (forLocale !== undefined) return forLocale
  const fallback = SCRIPT_PRESETS[0]
  if (fallback === undefined) throw new Error('台本プリセットが 1 本も定義されていません')
  return fallback
}
