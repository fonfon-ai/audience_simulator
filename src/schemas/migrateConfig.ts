/**
 * 保存済み設定の移行（観客プリセットの 2 軸化。docs/deviations.md DV38）。
 *
 * 2 軸化で `audienceSpec.presetId`（1 個）が
 * `typePresetId` + `regionPresetId`（2 個）に変わった。すでに保存されている
 * スロット（`cas:slot:`）や書き出し済みの JSON は旧形式なので、検証の**前段**で
 * 新形式へ持ち上げる。
 *
 * スロット読み込み（`features/setup/storage.ts` → `validateSimulationConfig`）と
 * JSON import（`features/setup/configIo.ts` → 同）はどちらも
 * `simulationConfigSchema` を通るため、そこに前処理として挿す 1 か所で両方を覆える。
 *
 * ## 移行規則
 *
 * | 旧 presetId | 新 typePresetId | 新 regionPresetId |
 * | --- | --- | --- |
 * | `aud_jp_general` 等の国別 5 種 | `aud_general_theater` | 対応する `rgn_*` |
 * | `aud_young_heavy` 等のタイプ 8 種 | そのまま | `null`（未指定） |
 * | 未知の id | そのまま（検証で弾く） | `null`（未指定） |
 *
 * **どちらの移行も元の分布を完全に再現する**。
 * - 国別 5 種: `composeAudienceParams(一般劇場客, rgn_X)` が旧プリセットに一致する
 * - タイプ 8 種: 旧 8 種は「文化を特定しない」設定だったので、
 *   国を `null`（差分なし）にすればタイプ側の分布がそのまま残る
 *
 * 当初はタイプ 8 種を `rgn_jp` に寄せていたが、日本の差分（`subculture` +0.45 等）が
 * 乗って**保存済みスロットを開き直すと理解率が変わり**、product_spec §4 の
 * 再現性原則に反するため `null` に改めた（docs/deviations.md DV38）。
 */
import { LEGACY_REGION_PRESET_IDS } from '../simulation/presets/regionPresets'

/**
 * タイプ 8 種の移行先の国。`null` = 未指定（文化を特定しない）。
 * 旧設定の分布をそのまま保つためにこの値でなければならない（再現性原則）。
 */
export const MIGRATED_REGION_ID_FOR_LEGACY_TYPE: string | null = null

interface LegacyAudienceSpec {
  presetId: unknown
  [key: string]: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 旧形式の `audienceSpec` を新形式へ持ち上げる。
 * すでに新形式（`typePresetId` を持つ）なら何もしない。
 */
export function migrateAudienceSpec(spec: unknown): unknown {
  if (!isRecord(spec)) return spec
  if ('typePresetId' in spec) return spec
  if (!('presetId' in spec)) return spec

  const { presetId, ...rest } = spec as LegacyAudienceSpec
  if (typeof presetId !== 'string') return spec

  const mappedRegion = LEGACY_REGION_PRESET_IDS[presetId]
  return mappedRegion === undefined
    ? // タイプ 8 種（および未知の id）。国を付けないので分布はそのまま。
      // 未知の id はそのまま通し、id の検証で落とす
      { ...rest, typePresetId: presetId, regionPresetId: MIGRATED_REGION_ID_FOR_LEGACY_TYPE }
    : // 旧・絶対値の国別 5 種は「一般劇場客 × 該当国」へ
      { ...rest, typePresetId: 'aud_general_theater', regionPresetId: mappedRegion }
}

/**
 * `SimulationConfig` 全体の移行。現状は `audienceSpec` のみが対象。
 *
 * `schemaVersion` は据え置く。2 軸化は**保存形式の非互換変更ではなく**、
 * 旧形式を読めるようにした上位互換の拡張として扱う（旧 JSON は今後も読める）。
 * 書き出しは常に新形式になる。
 */
export function migrateSimulationConfig(config: unknown): unknown {
  if (!isRecord(config)) return config
  if (!('audienceSpec' in config)) return config
  const migrated = migrateAudienceSpec(config.audienceSpec)
  if (migrated === config.audienceSpec) return config
  return { ...config, audienceSpec: migrated }
}
