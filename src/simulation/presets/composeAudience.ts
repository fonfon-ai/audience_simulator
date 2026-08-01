/**
 * 観客プリセットの合成（「観客タイプ」×「国・言語圏」の 2 軸化。docs/deviations.md DV38）。
 *
 * ```
 * 合成後 mean = clamp01(type.mean + region.deltaMean)
 * 合成後 sd   = type.sd × region.sdScale
 * ```
 *
 * 差分方式を採る理由は `src/simulation/models/types.ts` の `RegionPresetDeltas`
 * 冒頭を参照（担当フィールドの完全分離＝案A は、国側が主張する 17 葉が
 * 17 葉ともタイプ側と衝突するため成立しない）。
 *
 * この関数は**純関数**であり、入力を書き換えない（出力は常に新しいオブジェクト）。
 * 合成結果は `generateAudience` のサンプリング入力になるため、同じ入力から
 * 常に同じ出力が出ることが不変条件 I2（決定性）の前提になる。
 */
import { clamp01 } from '../../utils/math'
import type {
  AudiencePresetParams,
  DistributionDelta,
  NumericDistribution,
  RegionPreset,
  RegionPresetDeltas,
} from '../models/types'

/** 1 つの分布に差分を適用する。差分が無ければ複製だけ返す */
function applyDelta(
  dist: NumericDistribution,
  delta: DistributionDelta | undefined,
): NumericDistribution {
  const sdScale = delta?.sdScale ?? 1
  if (sdScale < 0) {
    throw new Error(`sdScale は非負である必要があります: ${String(sdScale)}`)
  }
  const composed: NumericDistribution = {
    mean: clamp01(dist.mean + (delta?.deltaMean ?? 0)),
    sd: dist.sd * sdScale,
  }
  // min / max は国側の担当外（タイプ側の指定をそのまま引き継ぐ）
  if (dist.min !== undefined) composed.min = dist.min
  if (dist.max !== undefined) composed.max = dist.max
  return composed
}

/** キーが固定された分布グループ（genrePreferences 等）に差分を適用する */
function applyGroup<K extends string>(
  group: Record<K, NumericDistribution>,
  deltas: Partial<Record<K, DistributionDelta>> | undefined,
): Record<K, NumericDistribution> {
  const out = {} as Record<K, NumericDistribution>
  for (const key of Object.keys(group) as K[]) {
    out[key] = applyDelta(group[key], deltas?.[key])
  }
  return out
}

/**
 * 観客タイプの分布に国・言語圏の差分を重ねる。
 *
 * `region` を省略（または差分が空）した場合はタイプ側の複製をそのまま返すため、
 * 「国を選ばない」状態も同じ経路で扱える。
 */
export function composeAudienceParams(
  type: AudiencePresetParams,
  region?: RegionPreset | RegionPresetDeltas,
): AudiencePresetParams {
  const d: RegionPresetDeltas =
    region === undefined ? {} : 'deltas' in region ? region.deltas : region

  return {
    // カテゴリ重みはタイプ側の担当（国側は触らない。RegionPresetDeltas の定義参照）
    ageBand: { ...type.ageBand },
    gender: { ...type.gender },
    comedyExposure: applyDelta(type.comedyExposure, d.comedyExposure),
    performerFamiliarity: applyDelta(type.performerFamiliarity, d.performerFamiliarity),
    genrePreferences: applyGroup(type.genrePreferences, d.genrePreferences),
    humorPreferences: applyGroup(type.humorPreferences, d.humorPreferences),
    knowledgeProfile: {
      general: applyDelta(type.knowledgeProfile.general, d.knowledgeProfile?.general),
      subculture: applyDelta(type.knowledgeProfile.subculture, d.knowledgeProfile?.subculture),
      wordSense: applyDelta(type.knowledgeProfile.wordSense, d.knowledgeProfile?.wordSense),
    },
    comprehensionSpeed: applyDelta(type.comprehensionSpeed, d.comprehensionSpeed),
    noveltySeeking: applyDelta(type.noveltySeeking, d.noveltySeeking),
    empathy: applyDelta(type.empathy, d.empathy),
    conformity: applyDelta(type.conformity, d.conformity),
    expressiveness: applyDelta(type.expressiveness, d.expressiveness),
    inhibition: applyDelta(type.inhibition, d.inhibition),
    offenseSensitivity: applyDelta(type.offenseSensitivity, d.offenseSensitivity),
    fatigueSensitivity: applyDelta(type.fatigueSensitivity, d.fatigueSensitivity),
    attentionStability: applyDelta(type.attentionStability, d.attentionStability),
  }
}
