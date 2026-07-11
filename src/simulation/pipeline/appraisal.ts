/**
 * Stage 5: 評価（docs/simulation_model.md §3 Stage 5）。
 *
 * prefFit  = Σ_k F[k] × T.humorPreferences[k] / Σ_k F[k]   // 嗜好内積（正規化）
 * genreFit = T.genrePreferences[script.format]
 * offense  = F.aggression × T.offenseSensitivity × (1 - T.humorPreferences.aggression)
 *          + F.embarrassment × T.offenseSensitivity × C.appr.embarrassWeight
 * empathyGain = F.relatability × T.empathy
 * appraisal = C.appr.wPref×prefFit + wGenre×genreFit + wEmpathy×empathyGain
 *           + wMood×(S.mood - 0.5) − wOffense×offense
 *
 * prefFit の分母（Σ F[k]）が 0 のときは prefFit=0 とする（暫定確定。DV13）。
 */
import { clamp01 } from '../../utils/math'
import type { AppraisalCoefficients } from '../models/coefficients'
import type {
  AudienceState,
  AudienceTraits,
  ComedyFormat,
  FeatureVector,
} from '../models/types'
import { HUMOR_PREFERENCE_KEYS } from '../models/types'

export interface AppraisalResult {
  /** clamp(0,1) 後の評価 */
  appraisal: number
  offense: number
  empathyGain: number
  prefFit: number
  genreFit: number
}

export function evaluateAppraisal(input: {
  traits: AudienceTraits
  state: AudienceState
  featureVector: FeatureVector
  format: ComedyFormat
  coeff: AppraisalCoefficients
}): AppraisalResult {
  const { traits, state, featureVector: f, format, coeff } = input

  // 嗜好内積（featureVector と humorPreferences の共有 8 キー空間で正規化）
  let weightedSum = 0
  let featureSum = 0
  for (const key of HUMOR_PREFERENCE_KEYS) {
    weightedSum += f[key] * traits.humorPreferences[key]
    featureSum += f[key]
  }
  const prefFit = featureSum > 0 ? weightedSum / featureSum : 0

  const genreFit = traits.genrePreferences[format]
  const offense = clamp01(
    f.aggression * traits.offenseSensitivity * (1 - traits.humorPreferences.aggression) +
      f.embarrassment * traits.offenseSensitivity * coeff.embarrassWeight,
  )
  const empathyGain = clamp01(f.relatability * traits.empathy)

  const appraisal = clamp01(
    coeff.wPref * prefFit +
      coeff.wGenre * genreFit +
      coeff.wEmpathy * empathyGain +
      coeff.wMood * (state.mood - 0.5) -
      coeff.wOffense * offense,
  )

  return { appraisal, offense, empathyGain, prefFit, genreFit }
}
