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
 * 国側の差分は**出所ごとに 2 層**で持つ（docs/culture_map_deltas.md）。
 *
 * | 層 | 出所 | 合成時の扱い |
 * | --- | --- | --- |
 * | `deltas` | DV34 で機械的に置いた初期値 | 土台 |
 * | `cultureMapDeltas` | Erin Meyer 「Culture Map」の相対順位 | 同じフィールドを**プロパティ単位で上書き**（加算しない） |
 *
 * 加算しないのは、両者が「その国は表出的か」という**同じ主張**を別の値で言っているため。
 * 足すと二重計上になる。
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

/**
 * `RegionPresetDeltas` が取りうるトップレベルキー。
 * 型（`Exclude<keyof AudiencePresetParams, 'ageBand' | 'gender'>`）と一致していることは
 * `src/test/composeAudience.test.ts` で機械的に検証している。
 */
/** 葉が直接 `DistributionDelta` になるフィールド */
const SIMPLE_DELTA_KEYS = [
  'comedyExposure',
  'performerFamiliarity',
  'comprehensionSpeed',
  'noveltySeeking',
  'empathy',
  'conformity',
  'expressiveness',
  'inhibition',
  'offenseSensitivity',
  'fatigueSensitivity',
  'attentionStability',
] as const satisfies readonly (keyof RegionPresetDeltas)[]

/** 葉がもう一段ネストしているフィールド */
const GROUP_DELTA_KEYS = [
  'genrePreferences',
  'humorPreferences',
  'knowledgeProfile',
] as const satisfies readonly (keyof RegionPresetDeltas)[]

const DELTA_FIELD_KEYS: ReadonlySet<string> = new Set<string>([
  ...SIMPLE_DELTA_KEYS,
  ...GROUP_DELTA_KEYS,
])

/**
 * 1 つの分布に差分を適用する。差分が無ければ複製だけ返す。
 *
 * `Number.isFinite` で弾いているのは、`sdScale < 0` だけでは **NaN を捕まえられない**
 * ため（`NaN < 0` は false）。NaN を通すと `clamp01(NaN)` も NaN のまま抜け、
 * 観客の trait が NaN になったまま静かにシミュレーションが走ってしまう
 * （レビューで `agents[0].traits.empathy = NaN` まで到達することを実測）。
 * `sd: 0` × `sdScale: Infinity` の `0 * Infinity = NaN` も同時に塞いでいる。
 */
function applyDelta(
  dist: NumericDistribution,
  delta: DistributionDelta | undefined,
): NumericDistribution {
  const sdScale = delta?.sdScale ?? 1
  if (!Number.isFinite(sdScale) || sdScale < 0) {
    throw new Error(`sdScale は非負の有限値である必要があります: ${String(sdScale)}`)
  }
  const deltaMean = delta?.deltaMean ?? 0
  if (!Number.isFinite(deltaMean)) {
    throw new Error(`deltaMean は有限値である必要があります: ${String(deltaMean)}`)
  }
  const composed: NumericDistribution = {
    mean: clamp01(dist.mean + deltaMean),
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
 * `RegionPreset` と生の `RegionPresetDeltas` のどちらを渡されても差分を取り出す。
 *
 * `'deltas' in region` だけで判別すると、`deltas` を**持たない**（キーごと欠けた）
 * `RegionPreset` らしきオブジェクトが `RegionPresetDeltas` とみなされ、
 * `id` / `name` / `description` はどれも差分キーではないので
 * **国の寄与が黙って消えたまま正常終了してしまう**（レビュー指摘）。
 * 型を通れば起きないが、永続化から復元した値は型を通っていないため明示的に弾く。
 */
function resolveDeltas(region: RegionPreset | RegionPresetDeltas): RegionPresetDeltas {
  if ('deltas' in region) {
    const { deltas } = region
    if (deltas == null || typeof deltas !== 'object') {
      throw new Error('RegionPreset.deltas が不正です（オブジェクトである必要があります）')
    }
    return deltas
  }
  // `deltas` が無いなら生の差分オブジェクトのはず。差分キー以外が混ざっていれば
  // 「deltas を失った RegionPreset」等の壊れた入力なので、黙って無視せず落とす。
  const unknown = Object.keys(region).filter((key) => !DELTA_FIELD_KEYS.has(key))
  if (unknown.length > 0) {
    throw new Error(`RegionPresetDeltas に未知のキーが含まれています: ${unknown.join(', ')}`)
  }
  return region
}

/**
 * Culture Map 由来の差分を取り出す（`docs/culture_map_deltas.md`）。
 *
 * 生の `RegionPresetDeltas` を直接渡された場合は**常に無し**になる。この経路は
 * 「差分そのものを組み立てて渡す」テスト・実験用であり、出所の異なる 2 層を
 * 持ち込む先ではないため。
 *
 * ## 採用しなかった Culture Map の軸と理由
 *
 * | 軸 | 不採用の理由 |
 * | --- | --- |
 * | Communicating（高/低コンテクスト） | 既に `knowledgeProfile.subculture`（DV39）が「台本が前提とする言語文化への親しみ」として同じことを言っており、二重になる |
 * | Persuading / Scheduling / Trusting | 客席での笑いに至る経路をモデル上で説明できない。順位はあるが、どのフィールドに載せるべきか根拠を書けない |
 *
 * 採ったのは Leading・Deciding・Disagreeing と、書籍が別枠で扱う「感情表出」の 4 つだけ。
 */
function resolveCultureMapDeltas(
  region: RegionPreset | RegionPresetDeltas | null | undefined,
): RegionPresetDeltas | undefined {
  if (region == null) return undefined
  if (!('cultureMapDeltas' in region)) return undefined
  const overlay: unknown = region.cultureMapDeltas
  if (overlay == null) return undefined
  if (typeof overlay !== 'object') {
    throw new Error('RegionPreset.cultureMapDeltas が不正です（オブジェクトである必要があります）')
  }
  const unknown = Object.keys(overlay).filter((key) => !DELTA_FIELD_KEYS.has(key))
  if (unknown.length > 0) {
    throw new Error(`cultureMapDeltas に未知のキーが含まれています: ${unknown.join(', ')}`)
  }
  return overlay as RegionPresetDeltas
}

/**
 * 1 つの分布差分に Culture Map 側の主張を重ねる。**加算ではなく上書き**。
 *
 * 上書きの粒度は `DistributionDelta` の**プロパティ単位**である。Culture Map からは
 * 順位しか取れないため `deltaMean` しか書かず、`sdScale`（DV34 が置いた「その国では
 * 個人差が小さい」の主張）はそのまま残る。葉ごと差し替えてしまうと `sdScale` が
 * 黙って 1 に戻り、平均だけを動かしたはずの実測に分散の変化が混入する。
 */
function overrideLeaf(
  base: DistributionDelta | undefined,
  overlay: DistributionDelta | undefined,
): DistributionDelta | undefined {
  if (overlay === undefined) return base
  if (base === undefined) return overlay
  const merged: DistributionDelta = { ...base }
  if (overlay.deltaMean !== undefined) merged.deltaMean = overlay.deltaMean
  if (overlay.sdScale !== undefined) merged.sdScale = overlay.sdScale
  return merged
}

/** ネストしたグループ（humorPreferences 等）を**葉ごと**に上書きする */
function overrideGroup<T extends Partial<Record<string, DistributionDelta>>>(
  base: T | undefined,
  overlay: T | undefined,
): T | undefined {
  if (overlay === undefined) return base
  if (base === undefined) return overlay
  const out: Partial<Record<string, DistributionDelta>> = { ...base }
  for (const [key, value] of Object.entries(overlay)) {
    if (value === undefined) continue
    const merged = overrideLeaf(out[key], value)
    if (merged !== undefined) out[key] = merged
  }
  return out as T
}

/**
 * `deltas`（DV34 由来）に `cultureMapDeltas`（Culture Map 由来）を重ねた差分を返す。
 *
 * 純関数。どちらの入力も書き換えない。`overlay` が無ければ `base` をそのまま返す
 * （＝ Culture Map を持たない国は挙動が 1 ビットも変わらない）。
 */
function overrideDeltas(
  base: RegionPresetDeltas,
  overlay: RegionPresetDeltas | undefined,
): RegionPresetDeltas {
  if (overlay === undefined) return base
  const out: RegionPresetDeltas = { ...base }
  for (const key of SIMPLE_DELTA_KEYS) {
    const merged = overrideLeaf(base[key], overlay[key])
    if (merged !== undefined) out[key] = merged
  }
  for (const key of GROUP_DELTA_KEYS) {
    const merged = overrideGroup(base[key], overlay[key])
    if (merged !== undefined) out[key] = merged
  }
  return out
}

/**
 * その台本の言語に対する `subculture` 差分を取り出す（DV39）。
 *
 * `subculture` は「**その台本が前提とする言語文化**への親しみ」なので、
 * 言語が分からなければ差分は決められない。したがって:
 * - `region` が無い（未指定）→ 差分なし
 * - `scriptLanguage` が無い → 差分なし（どの言語文化かを言えないため）
 * - その言語が `subcultureByLanguage` に無い → 差分なし
 *
 * いずれもタイプ側の値がそのまま残る（＝文化を特定しない状態）。
 */
function resolveSubcultureDelta(
  region: RegionPreset | RegionPresetDeltas | null | undefined,
  scriptLanguage: string | undefined,
): DistributionDelta | undefined {
  if (region == null || scriptLanguage === undefined) return undefined
  if (!('subcultureByLanguage' in region)) return undefined
  return region.subcultureByLanguage[scriptLanguage]
}

/**
 * 観客タイプの分布に国・言語圏の差分を重ねる。
 *
 * `region` を省略（または差分が空）した場合はタイプ側の複製をそのまま返すため、
 * 「国を選ばない」状態も同じ経路で扱える。
 */
export function composeAudienceParams(
  type: AudiencePresetParams,
  region?: RegionPreset | RegionPresetDeltas | null,
  /**
   * 台本の言語（`scriptLanguageOf(script)` の結果）。`knowledgeProfile.subculture` の
   * 差分だけがこれに依存する（DV39）。省略すると subculture は差分なしになる。
   */
  scriptLanguage?: string,
): AudiencePresetParams {
  // `== null` で undefined と null の両方を「国を選ばない」に倒す。
  // JSON.stringify は undefined のフィールドを落とし、JSON.parse は null を生むため、
  // 永続化のラウンドトリップを通った値がここに来る（レビュー指摘）。
  const base: RegionPresetDeltas = region == null ? {} : resolveDeltas(region)
  // Culture Map 由来の主張は同じフィールドを上書きする（加算しない）
  const d: RegionPresetDeltas = overrideDeltas(base, resolveCultureMapDeltas(region))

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
      // subculture だけは「台本の言語」に依存する（DV39）
      subculture: applyDelta(
        type.knowledgeProfile.subculture,
        resolveSubcultureDelta(region, scriptLanguage),
      ),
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
