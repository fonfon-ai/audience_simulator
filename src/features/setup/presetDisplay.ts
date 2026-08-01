/**
 * 観客・会場プリセットの表示名/説明のロケール解決（P2-5、docs/assumptions.md A23）。
 *
 * 辞書側（i18n/dictionaries/{ja,en}/presets.ts）はキー網羅性を型で保証した
 * `Record<'aud_xxx' | ..., {...}>` だが、プリセット側の `id` は
 * `AudiencePreset`/`VenuePreset` インターフェース上ただの `string`
 * （テストが独自 id で仮のプリセットを作るため。src/test/generate.test.ts 等）。
 * 型の不一致を吸収しつつ、万一 id が辞書に無くても画面をクラッシュさせず
 * id をそのまま表示するフォールバックを持つ小さな橋渡し関数として置く。
 */
import type { Dictionary } from '../../i18n/dictionaries'

interface PresetDisplayText {
  name: string
  description: string
}

function lookup(dict: Record<string, PresetDisplayText>, id: string): PresetDisplayText {
  return dict[id] ?? { name: id, description: '' }
}

export function audiencePresetDisplay(t: Dictionary, id: string): PresetDisplayText {
  return lookup(t.presets.audience as Record<string, PresetDisplayText>, id)
}

export function regionPresetDisplay(t: Dictionary, id: string): PresetDisplayText {
  return lookup(t.presets.region as Record<string, PresetDisplayText>, id)
}

export function venuePresetDisplay(t: Dictionary, id: string): PresetDisplayText {
  return lookup(t.presets.venue as Record<string, PresetDisplayText>, id)
}
