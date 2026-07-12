/** src/simulation/metrics の公開 API（S7: 三層指標 + 結果組立て） */
export { computeEventMetrics } from './eventMetrics'
export { computeScriptMetrics, type ScriptMetricsInput } from './scriptMetrics'
export { computeSegmentMetrics } from './segmentMetrics'
export {
  assembleResult,
  hashCoefficients,
  type AssembleResultContext,
} from './assembleResult'
