/**
 * ModelCoefficients の zod スキーマ（docs/simulation_model.md §9）。
 * SimulationConfig.coefficientsOverride（Partial<ModelCoefficients>）の検証に使う。
 * TS 型（simulation/models/coefficients.ts）との一致は型レベルテストで担保する。
 *
 * 各係数の妥当域は現状「有限の数値」以外を規定しない（値はすべて恣意的な初期値であり、
 * 上級者による override を過度に制限しないため。docs/assumptions.md A17）。
 * 構造的に意味を持つもの（tick 幅・回数・clamp 幅）のみ追加制約を置く。
 */
import { z } from 'zod'
import { unitInterval } from './common'

export const timeCoefficientsSchema = z.strictObject({
  tickSeconds: z.number().positive(),
  afterglowSeconds: z.number().min(0),
})

export const attentionCoefficientsSchema = z.strictObject({
  venuePull: z.number(),
  fatiguePenalty: z.number(),
  saliencyBonus: z.number(),
})

export const perceptionCoefficientsSchema = z.strictObject({
  k: z.number(),
  mid: z.number(),
  backRowFactor: unitInterval,
})

export const comprehensionCoefficientsSchema = z.strictObject({
  loadWeight: z.number(),
  tempoMismatch: z.number(),
  exposureBonus: z.number(),
  physicalBypass: z.number(),
  comprehensibilityWeight: z.number().min(0).max(1).optional(),
})

export const expectationCoefficientsSchema = z.strictObject({
  gapBonus: z.number(),
  callbackWeight: z.number(),
})

export const appraisalCoefficientsSchema = z.strictObject({
  wPref: z.number(),
  wGenre: z.number(),
  wEmpathy: z.number(),
  wMood: z.number(),
  wOffense: z.number(),
  embarrassWeight: z.number(),
})

export const amusementCoefficientsSchema = z.strictObject({
  wIncong: z.number(),
  wSurprise: z.number(),
  reliefWeight: z.number(),
  fatigueDamp: z.number(),
  deliveryBoost: z.number(),
  gateBias: z.number().positive(),
  noveltyWeight: z.number(),
  /** 0.9.0（DV42）。省略時 1（0.8.0 と同じ）。旧保存設定との互換のため任意 */
  coreGain: z.number().min(0).optional(),
  /** 0.9.0（DV42）。省略時 0 */
  elaborationWeight: z.number().optional(),
  /** 0.10.0（DV43）。省略時 1（0.9.0 と同じ） */
  nonPunchGain: z.number().min(0).optional(),
})

export const socialCoefficientsSchema = z.strictObject({
  localWeight: z.number(),
  globalWeight: z.number(),
  trustWeight: z.number(),
  contagionCeiling: z.number(),
  saturationBias: z.number().positive(),
  contagionIntensityBase: z.number(),
  contagionIntensityScale: z.number(),
})

export const expressionCoefficientsSchema = z.strictObject({
  gain: z.number(),
  bias: z.number(),
  wReadiness: z.number(),
  wExpress: z.number(),
  wInhib: z.number(),
  permissionRelief: z.number(),
  delayBase: z.number(),
  delaySpeed: z.number(),
  durationBase: z.number().min(0),
  delayJitter: z.number().min(0),
  /** 0.9.0（DV42）。省略時 0（温まりなし） */
  warmupGain: z.number().optional(),
  /** 0.9.0（DV42）。省略時 3 */
  warmupRate: z.number().optional(),
})

export const stateCoefficientsSchema = z.strictObject({
  fatiguePerEvent: z.number(),
  tensionGain: z.number(),
  reliefDrop: z.number(),
  loadHalfLife: z.number().positive(),
  moodAlpha: unitInterval,
  expectationAlpha: unitInterval,
  readinessBoost: z.number(),
  readinessHalfLife: z.number().positive(),
  memoryHalfLife: z.number().positive(),
  memoryMinStrength: unitInterval,
  trustGain: z.number(),
  trustLoss: z.number(),
  attentionRecover: z.number(),
  attentionDrop: z.number(),
})

export const venueCoefficientsSchema = z.strictObject({
  laughHalfLife: z.number().positive(),
  warmthTau: z.number().positive(),
  permissionTau: z.number().positive(),
  attentionTau: z.number().positive(),
  fatigueTimeRate: z.number().min(0),
  fatigueLaughRate: z.number().min(0),
  tensionGain: z.number(),
  tensionRelease: z.number(),
  /** 0.9.0（DV42）。省略時 0（床なし） */
  permissionFloorShare: z.number().min(0).optional(),
})

export const performerCoefficientsSchema = z.strictObject({
  feedbackWindow: z.number().int().positive(),
  /** delivery 補正の clamp 幅（不変条件 I8 の上限になるため 0〜1 に制約） */
  maxDeliveryShift: unitInterval,
  ukeThreshold: unitInterval,
  flopThreshold: unitInterval,
  confidenceStep: z.number(),
  stressStep: z.number(),
  momentumStep: z.number(),
  tempoStep: z.number(),
  timingStep: z.number(),
  momentumCouple: z.number(),
  confidenceCouple: z.number(),
  instabilityJitter: z.number().min(0),
})

export const metricCoefficientsSchema = z.strictObject({
  amusedThreshold: unitInterval,
  offenseFloor: unitInterval,
  laughThresholdFraction: unitInterval,
  eventLaughThreshold: unitInterval.optional(),
})

const crowdModeWeightsSchema = z.strictObject({
  intercept: z.number().finite(),
  weights: z.array(z.number().finite()).max(32),
  actSd: z.number().min(0),
  roomOffset: z.number().finite().optional(),
})

/** 群衆エンジン（1.0.0、DV46。型ごとの roomOffset は 1.1.0、DV47）。weights の長さは crowdLinearPredictors で検証する */
export const crowdCoefficientsSchema = z.strictObject({
  inputMode: z.enum(['text', 'marks', 'claude']),
  modes: z.strictObject({
    text: crowdModeWeightsSchema,
    marks: crowdModeWeightsSchema,
    claude: crowdModeWeightsSchema,
  }),
  tauSeconds: z.number().positive(),
  roomOffset: z.number().finite(),
  spread: z.number().positive(),
  detectFraction: z.number().gt(0).lt(1),
})

export const modelCoefficientsSchema = z.strictObject({
  modelVersion: z.string().min(1),
  time: timeCoefficientsSchema,
  attn: attentionCoefficientsSchema,
  perc: perceptionCoefficientsSchema,
  comp: comprehensionCoefficientsSchema,
  exp: expectationCoefficientsSchema,
  appr: appraisalCoefficientsSchema,
  amu: amusementCoefficientsSchema,
  soc: socialCoefficientsSchema,
  expr: expressionCoefficientsSchema,
  state: stateCoefficientsSchema,
  venue: venueCoefficientsSchema,
  performer: performerCoefficientsSchema,
  metric: metricCoefficientsSchema,
  crowd: crowdCoefficientsSchema.optional(),
})

/** coefficientsOverride 用（トップレベルの各グループが任意。グループ内は完全指定） */
export const coefficientsOverrideSchema = modelCoefficientsSchema.partial()
