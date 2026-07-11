/**
 * SimulationConfig の zod スキーマ（docs/domain_model.md §5 / §6）。
 *
 * - 整合性ルール 5: audienceSpec.size は 0〜300（0 は警告付きで許可、docs/assumptions.md A10）
 * - tickSeconds は MVP 固定 0.25（docs/assumptions.md A1）
 * - AudiencePresetParams のキー構成は S4 で確定する暫定定義（docs/deviations.md DV5）
 */
import { z } from 'zod'
import { coefficientsOverrideSchema } from './coefficients'
import { idString } from './common'
import { comedyFormatSchema, scriptSchema } from './script'

/** 数値 trait の分布指定（mean / sd / clamp）。sd=0 で「全員同一属性」を表現する */
export const numericDistributionSchema = z.strictObject({
  mean: z.number(),
  sd: z.number().min(0),
  min: z.number().optional(),
  max: z.number().optional(),
})

const ageBandSchema = z.enum(['10s', '20s', '30s', '40s', '50s', '60s+'])
const genderSchema = z.enum(['female', 'male', 'unspecified'])

/** カテゴリ trait の重みは非負（合計は生成時に正規化するため 1 でなくてよい） */
const categoryWeight = z.number().min(0)

const humorPreferenceKeySchema = z.enum([
  'incongruity',
  'wordplay',
  'relatability',
  'absurdity',
  'aggression',
  'embarrassment',
  'physicality',
  'novelty',
])

export const audiencePresetParamsSchema = z.strictObject({
  ageBand: z.record(ageBandSchema, categoryWeight),
  gender: z.record(genderSchema, categoryWeight),
  comedyExposure: numericDistributionSchema,
  performerFamiliarity: numericDistributionSchema,
  genrePreferences: z.record(comedyFormatSchema, numericDistributionSchema),
  humorPreferences: z.record(humorPreferenceKeySchema, numericDistributionSchema),
  knowledgeProfile: z.strictObject({
    general: numericDistributionSchema,
    subculture: numericDistributionSchema,
    wordSense: numericDistributionSchema,
  }),
  comprehensionSpeed: numericDistributionSchema,
  noveltySeeking: numericDistributionSchema,
  empathy: numericDistributionSchema,
  conformity: numericDistributionSchema,
  expressiveness: numericDistributionSchema,
  inhibition: numericDistributionSchema,
  offenseSensitivity: numericDistributionSchema,
  fatigueSensitivity: numericDistributionSchema,
  attentionStability: numericDistributionSchema,
})

/** MVP の観客人数上限（docs/assumptions.md A4） */
export const MAX_AUDIENCE_SIZE = 300

export const simulationConfigSchema = z.strictObject({
  schemaVersion: z.literal(1),
  seed: z.number(),
  script: scriptSchema,
  audienceSpec: z.strictObject({
    presetId: idString,
    /** 整合性ルール 5。0 は許可（テスト・デモ用、警告表示。A10） */
    size: z.number().int().min(0).max(MAX_AUDIENCE_SIZE),
    overrides: audiencePresetParamsSchema.partial().optional(),
  }),
  venuePresetId: idString,
  /** 上級者向け。既定は空（docs/assumptions.md A17） */
  coefficientsOverride: coefficientsOverrideSchema.optional(),
  /** MVP 固定（docs/assumptions.md A1、判断点 D4） */
  tickSeconds: z.literal(0.25),
})
