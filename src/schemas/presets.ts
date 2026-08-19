/**
 * プリセットの直列化形式（implementation_plan.md S4 で確定。
 * Setup 画面（S9）の JSON import / プリセット読込はこの形式を正とする）。
 *
 * - AudiencePreset: { id, name, description, paramDistributions }
 *   paramDistributions の形式は simulationConfig.ts の audiencePresetParamsSchema
 *   （数値 trait は NumericDistribution、ageBand / gender はカテゴリ重み、
 *   performerFamiliarity は単一分布 = A19）
 * - VenuePreset: { id, name, description, traits, initialState }
 *   initialState は VenueState の部分指定（未指定は DV10 の既定値）
 * - ScriptPreset: { id, name, script }（完全オリジナルのみ。product_spec.md §7）
 */
import { z } from 'zod'
import { idString, unitInterval } from './common'
import { scriptSchema } from './script'
import { audiencePresetParamsSchema } from './simulationConfig'

export const audiencePresetSchema = z.strictObject({
  id: idString,
  name: z.string().min(1).max(100),
  description: z.string().min(1).max(500),
  paramDistributions: audiencePresetParamsSchema,
})

export const venueTraitsSchema = z.strictObject({
  /** 観客上限 300（A4）と size ≤ capacity（A20）に整合させる */
  capacity: z.number().int().min(1).max(300),
  /** 小箱ほど高い（伝播係数に効く） */
  intimacy: unitInterval,
  baselineWarmth: unitInterval,
  /** 'contest' 等、UI 表示用 */
  contextLabel: z.string().min(1).max(50),
})

export const venuePresetSchema = z.strictObject({
  id: idString,
  name: z.string().min(1).max(100),
  description: z.string().min(1).max(500),
  traits: venueTraitsSchema,
  initialState: z
    .strictObject({
      roomWarmth: unitInterval,
      collectiveAttention: unitInterval,
      collectiveTension: unitInterval,
      recentLaughterLevel: unitInterval,
      socialPermissionToLaugh: unitInterval,
      performerMomentum: unitInterval,
      roomFatigue: unitInterval,
    })
    .partial(),
})

export const scriptPresetSchema = z.strictObject({
  id: idString,
  name: z.string().min(1).max(100),
  script: scriptSchema,
})

// ---------------------------------------------------------------------------
// 国・言語圏プリセット（観客プリセットの 2 軸化。docs/deviations.md DV38）
// ---------------------------------------------------------------------------

/**
 * `NumericDistribution` への差分。
 *
 * - `deltaMean` は加算量なので符号あり。合成後に clamp(0,1) されるため範囲は [-1,1]。
 * - `sdScale` は乗算係数なので非負。上限は「基準 sd を 10 倍まで」の仮置きで、
 *   sd が大きいと clamp により端へ寄る（A21）ため上限自体は安全側の目安にすぎない。
 *
 * zod 4 の `z.number()` は NaN / ±Infinity を拒否するため、
 * `composeAudience.ts` 側の有限性ガードと二重に塞いでいる（レビュー指摘。
 * `sdScale < 0` だけでは `NaN < 0` が false になり NaN を通してしまう）。
 */
export const distributionDeltaSchema = z.strictObject({
  deltaMean: z.number().min(-1).max(1).optional(),
  sdScale: z.number().min(0).max(10).optional(),
})

/**
 * 差分は「触るフィールドだけ書く」形なので、キーはすべて任意。
 * `z.record(z.enum(...), ...)` は zod 4 では**列挙キーの網羅を要求する**ため使えない
 * （国プリセットは genrePreferences の一部しか触らない）。明示的な optional で書く。
 */
const genrePreferenceDeltasSchema = z.strictObject({
  manzai: distributionDeltaSchema.optional(),
  conte: distributionDeltaSchema.optional(),
  pin: distributionDeltaSchema.optional(),
  rakugo: distributionDeltaSchema.optional(),
  other: distributionDeltaSchema.optional(),
})

const humorPreferenceDeltasSchema = z.strictObject({
  incongruity: distributionDeltaSchema.optional(),
  wordplay: distributionDeltaSchema.optional(),
  relatability: distributionDeltaSchema.optional(),
  absurdity: distributionDeltaSchema.optional(),
  aggression: distributionDeltaSchema.optional(),
  embarrassment: distributionDeltaSchema.optional(),
  physicality: distributionDeltaSchema.optional(),
  novelty: distributionDeltaSchema.optional(),
})

/**
 * 国・言語圏が持つ差分。**すべて任意**（触らないフィールドは書かない）。
 *
 * `ageBand` / `gender` は含まない。カテゴリ重みへの差分は正規化を伴い意味が定まらず、
 * 年齢・性別構成はタイプ側の担当とするため（`RegionPresetDeltas` の定義と対）。
 * `strictObject` なので、それらを書くと検証エラーになる。
 */
export const regionPresetDeltasSchema = z.strictObject({
  comedyExposure: distributionDeltaSchema.optional(),
  performerFamiliarity: distributionDeltaSchema.optional(),
  genrePreferences: genrePreferenceDeltasSchema.optional(),
  humorPreferences: humorPreferenceDeltasSchema.optional(),
  knowledgeProfile: z
    .strictObject({
      general: distributionDeltaSchema.optional(),
      // subculture は言語依存なので regionPresetSchema.subcultureByLanguage が持つ（DV39）
      wordSense: distributionDeltaSchema.optional(),
    })
    .optional(),
  comprehensionSpeed: distributionDeltaSchema.optional(),
  noveltySeeking: distributionDeltaSchema.optional(),
  empathy: distributionDeltaSchema.optional(),
  conformity: distributionDeltaSchema.optional(),
  expressiveness: distributionDeltaSchema.optional(),
  inhibition: distributionDeltaSchema.optional(),
  offenseSensitivity: distributionDeltaSchema.optional(),
  fatigueSensitivity: distributionDeltaSchema.optional(),
  attentionStability: distributionDeltaSchema.optional(),
})

/**
 * 台本の言語ごとの `knowledgeProfile.subculture` 差分（DV39）。
 * キーは正規化済みの言語タグ（'ja' / 'en' 等）。未収録の言語は差分なし。
 */
export const subcultureByLanguageSchema = z.record(
  z.string().min(1).max(16),
  distributionDeltaSchema,
)

export const regionPresetSchema = z.strictObject({
  id: idString,
  name: z.string().min(1).max(100),
  description: z.string().min(1).max(500),
  /** 必須。欠けていると国の寄与が黙って消えるため、任意にはしない（レビュー指摘） */
  deltas: regionPresetDeltasSchema,
  /** 必須。欠けていると言語文化への親しみが一切効かなくなるため（DV39） */
  subcultureByLanguage: subcultureByLanguageSchema,
  /**
   * Culture Map 由来の差分（docs/culture_map_deltas.md）。**任意**。
   *
   * `deltas` と同じ形だが別フィールドとして持つ。合成時は `deltas` の同じフィールドを
   * **プロパティ単位で上書き**する（加算しない）。持たない国は挙動が変わらないので
   * 任意でよい（`deltas` を任意にしなかったのとはここが違う）。
   */
  cultureMapDeltas: regionPresetDeltasSchema.optional(),
})
