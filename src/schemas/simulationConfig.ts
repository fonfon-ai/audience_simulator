/**
 * SimulationConfig の zod スキーマ（docs/domain_model.md §5 / §6）。
 *
 * - 整合性ルール 5: audienceSpec.size は 0〜300（0 は警告付きで許可、docs/assumptions.md A10）
 * - tickSeconds は MVP 固定 0.25（docs/assumptions.md A1）
 * - AudiencePresetParams のキー構成は S4 で確定済み（docs/deviations.md DV5 追記）。
 *   直列化形式の正は src/schemas/presets.ts
 */
import { z } from 'zod'
import { migrateAudienceSpec } from './migrateConfig'
import { coefficientsOverrideSchema } from './coefficients'
import { idString, unitInterval } from './common'
import { comedyFormatSchema, scriptSchema } from './script'
import { activeDict } from '../i18n/activeLocale'

/**
 * 数値 trait の分布指定（mean / sd / clamp）。sd=0 で「全員同一属性」を表現する。
 * trait は 0〜1 正規化値（domain_model.md §0、整合性ルール 4）のため、
 * mean / min / max も [0,1] に制約する。sd は非負（大きな sd は clamp により
 * 端へ寄る。A21）。mean が [min, max] の外にある指定は、全員が境界へ clamp
 * される縮退分布として意図どおり動作するため許容する（A21 で clamp 意味論確定済み）。
 */
export const numericDistributionSchema = z
  .strictObject({
    mean: unitInterval,
    sd: z.number().min(0),
    min: unitInterval.optional(),
    max: unitInterval.optional(),
  })
  .superRefine((dist, ctx) => {
    // clamp 範囲が空集合になる指定は観客生成で破綻するため拒否する
    if (dist.min !== undefined && dist.max !== undefined && dist.min > dist.max) {
      ctx.addIssue({
        code: 'custom',
        path: ['min'],
        message: activeDict().schemas.simulationConfig.distributionMinMax(dist.min, dist.max),
      })
    }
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

/** 重みがすべて 0 の分布はサンプル不能のため拒否する */
const hasPositiveWeight = (weights: Record<string, number>): boolean =>
  Object.values(weights).some((weight) => weight > 0)

/**
 * 重み正値チェック。`.refine(fn, { message })` だと message がモジュール読み込み時に
 * 評価されて言語が焼き込まれるため、検証時に評価される superRefine で組み立てる
 * （P2-3: 言語切替に追従させる）。
 */
function requirePositiveWeight(weights: Record<string, number>, ctx: z.RefinementCtx): void {
  if (hasPositiveWeight(weights)) return
  ctx.addIssue({ code: 'custom', message: activeDict().schemas.simulationConfig.positiveWeightRequired })
}

export const audiencePresetParamsSchema = z.strictObject({
  ageBand: z.record(ageBandSchema, categoryWeight).superRefine(requirePositiveWeight),
  gender: z.record(genderSchema, categoryWeight).superRefine(requirePositiveWeight),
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

export const simulationConfigSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    seed: z.number(),
    script: scriptSchema,
    audienceSpec: z.preprocess(
      // 旧形式（presetId 1 個）を 2 軸へ持ち上げてから検証する（DV38）。
      // スロット読込・JSON import はどちらもこのスキーマを通るため、ここ 1 か所で覆える。
      migrateAudienceSpec,
      z.strictObject({
        /** 観客タイプ（8 種）。docs/deviations.md DV38 */
        typePresetId: idString,
        /** 国・言語圏（5 種）。null は「未指定（文化を特定しない）」 */
        regionPresetId: idString.nullable(),
        /** 整合性ルール 5。0 は許可（テスト・デモ用、警告表示。A10） */
        size: z.number().int().min(0).max(MAX_AUDIENCE_SIZE),
        overrides: audiencePresetParamsSchema.partial().optional(),
      }),
    ),
    venuePresetId: idString,
    /** 上級者向け。既定は空（docs/assumptions.md A17） */
    coefficientsOverride: coefficientsOverrideSchema.optional(),
    /** MVP 固定（docs/assumptions.md A1、判断点 D4） */
    tickSeconds: z.literal(0.25),
  })
  .superRefine((config, ctx) => {
    // coefficientsOverride は型上 Partial<ModelCoefficients> だが（domain_model.md §5）、
    // モデルの追跡規約を壊す上書きは検証段階で拒否する
    const override = config.coefficientsOverride
    if (override === undefined) return
    if (override.modelVersion !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['coefficientsOverride', 'modelVersion'],
        message: activeDict().schemas.simulationConfig.modelVersionOverrideForbidden,
      })
    }
    if (override.time !== undefined && override.time.tickSeconds !== config.tickSeconds) {
      ctx.addIssue({
        code: 'custom',
        path: ['coefficientsOverride', 'time', 'tickSeconds'],
        message: activeDict().schemas.simulationConfig.tickSecondsFixed(config.tickSeconds),
      })
    }
  })
