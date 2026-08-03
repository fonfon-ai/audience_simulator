/**
 * 台本の言語タグの正規化（docs/deviations.md DV39）。
 *
 * 観客の `knowledgeProfile.subculture` は「**その台本が前提とする言語文化**への親しみ」で
 * あり、どの言語かは台本の `metadata.language` で決まる。合成器（`composeAudience.ts`）が
 * 国別の差分を引くときのキーになるため、判定を 1 か所に集約する。
 *
 * features 層の `scriptPresetLocale.ts`（UI の言語出し分け）も同じ判定を使う。
 * 依存方向は features → simulation の一方向なので、正はこちら側に置く。
 */
import type { Script } from '../models/types'

/**
 * `metadata.language` 未指定の台本を何語とみなすか。
 *
 * 既存の日本語台本 3 本（rusuban / nekojita / waiter）は language を持たない。
 * ここを 'ja' にしておくことで、それらの挙動が 2 軸化・DV39 の前後で変わらない。
 */
export const DEFAULT_SCRIPT_LANGUAGE = 'ja'

/**
 * 台本の言語タグ（'ja-JP' / 'ja_JP' 等のサブタグ付きも先頭のみで判定する）。
 * 未指定・空文字は `DEFAULT_SCRIPT_LANGUAGE`。
 */
export function scriptLanguageOf(script: Script): string {
  const tag = script.metadata?.language
  if (tag === undefined || tag === '') return DEFAULT_SCRIPT_LANGUAGE
  return tag.toLowerCase().split(/[-_]/)[0] ?? DEFAULT_SCRIPT_LANGUAGE
}
