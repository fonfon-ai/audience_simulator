/**
 * 国プリセットの 2 層（`deltas` / `cultureMapDeltas`）をテストから扱うための補助。
 *
 * DV38 期に書いたテスト群は「国の差分＝`deltas` がすべて」を前提に、
 * `region.deltas` を期待値の出所としていた。Culture Map 層が入った後もその
 * 検出力を落とさないため、**期待値の出所を「実効差分」に置き換える**のがここの目的。
 *
 * 実効差分の合成は `composeAudience.ts` と同じ規則（プロパティ単位の上書き）だが、
 * 実装は**木ではなく平坦化した葉のマップ**に対して行っており、本番とは別経路である。
 * 上書き規則そのものは `src/test/cultureMapDeltas.test.ts` が独立に固定している。
 */
import type { DistributionDelta, RegionPreset } from '../../simulation/models/types'

/** `cultureMapDeltas` を剥がした同じ国（DV34 由来の層だけを見たいとき） */
export function stripCultureMapDeltas(region: RegionPreset): RegionPreset {
  const { cultureMapDeltas: _dropped, ...rest } = region
  return rest
}

/** 差分の木を `'humorPreferences.aggression'` 形式の葉マップに平坦化する */
export function flattenDeltas(node: unknown, prefix = ''): Map<string, DistributionDelta> {
  const out = new Map<string, DistributionDelta>()
  for (const [key, value] of Object.entries((node ?? {}) as Record<string, unknown>)) {
    if (value === null || typeof value !== 'object') continue
    const path = prefix === '' ? key : `${prefix}.${key}`
    const keys = Object.keys(value as object)
    if (keys.every((k) => k === 'deltaMean' || k === 'sdScale')) {
      out.set(path, value as DistributionDelta)
    } else {
      for (const [k, v] of flattenDeltas(value, path)) out.set(k, v)
    }
  }
  return out
}

/**
 * `deltas` に `cultureMapDeltas` を重ねた**実効差分**を葉マップで返す。
 * 上書きは `DistributionDelta` のプロパティ単位（`deltaMean` だけ書けば `sdScale` は残る）。
 */
export function effectiveDeltaLeaves(region: RegionPreset): Map<string, DistributionDelta> {
  const out = flattenDeltas(region.deltas)
  for (const [path, overlay] of flattenDeltas(region.cultureMapDeltas)) {
    const base = out.get(path)
    if (base === undefined) {
      out.set(path, overlay)
      continue
    }
    const merged: DistributionDelta = { ...base }
    if (overlay.deltaMean !== undefined) merged.deltaMean = overlay.deltaMean
    if (overlay.sdScale !== undefined) merged.sdScale = overlay.sdScale
    out.set(path, merged)
  }
  return out
}
