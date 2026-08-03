/** src/schemas の公開 API（S3: zod スキーマ + 整合性ルール） */
export {
  comedyFormatSchema,
  deliverySchema,
  eventTypeSchema,
  featureVectorSchema,
  performerSchema,
  SCRIPT_LIMITS,
  scriptEventSchema,
  scriptSchema,
} from './script'
export {
  coefficientsOverrideSchema,
  modelCoefficientsSchema,
} from './coefficients'
export {
  audiencePresetParamsSchema,
  MAX_AUDIENCE_SIZE,
  numericDistributionSchema,
  simulationConfigSchema,
} from './simulationConfig'
export {
  audiencePresetSchema,
  distributionDeltaSchema,
  regionPresetDeltasSchema,
  regionPresetSchema,
  subcultureByLanguageSchema,
  scriptPresetSchema,
  venuePresetSchema,
  venueTraitsSchema,
} from './presets'
export {
  formatIssuePath,
  validateScript,
  validateSimulationConfig,
  type ValidatedScript,
  type ValidationIssue,
  type ValidationResult,
} from './validate'
