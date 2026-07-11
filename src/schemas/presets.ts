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
