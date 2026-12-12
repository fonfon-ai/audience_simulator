/**
 * Stage 3: 理解（docs/simulation_model.md §3 Stage 3）。
 *
 * knowledgeFit = 1 - F.knowledgeDependency × (1 - T.knowledgeProfile.general)
 *              - F.culturalDependency  × (1 - T.knowledgeProfile.subculture)（下限 0）
 * loadPenalty  = C.comp.loadWeight × S.comprehensionLoad
 * speedFit     = 1 - C.comp.tempoMismatch × |D.tempo - 0.5 - (T.comprehensionSpeed - 0.5)|
 * pUnderstand  = F.comprehensibility × knowledgeFit × speedFit − loadPenalty
 *              + C.comp.exposureBonus × T.comedyExposure × (1 - F.comprehensibility)
 *
 * 不成立 → 'notUnderstood'。ただし F.physicality が高い場合は部分理解として
 * partialFactor = F.physicality × C.comp.physicalBypass を持って先へ進める（見た目で笑える）。
 *
 * ## 0.11.0 の追加（DV44）
 *
 * F.comprehensibility の代わりに c' = 1 − C.comp.comprehensibilityWeight × (1 − F.comprehensibility)
 * を使う（省略時 1 = 従来どおり）。M-1 の文単位の入力では長い文ほど理解しやすさを下げており、
 * それがおかしみのゲートを通して「長いボケほど笑わない」逆向きを生んでいた。
 *
 * ## `knowledgeProfile.subculture` の意味（DV39、modelVersion 0.6.0）
 *
 * 「**その台本が前提とする言語文化**への親しみ」である。特定の文化（かつては
 * 日本語文脈）を指すのではない。どの言語文化かは台本の `metadata.language` で決まり、
 * 観客生成の前に `composeAudienceParams(type, region, scriptLanguage)` が
 * 国別の差分をその言語で引いて確定させる。したがって**この式自体は言語を知らなくてよい**
 * （trait は run 中に不変という I10 も保たれる。1 run = 1 台本のため）。
 *
 * この一般化の前は subculture を「日本語文脈への親しみ」と読む運用に依存しており、
 * 英語の同音異義に依存する台本（Muscle/Mussel、cd 平均 0.417）で
 * **日本の観客が最も理解率が高く、イギリスが最も低い**という逆転が実測された。
 */
import { clamp01 } from '../../utils/math'
import type { ComprehensionCoefficients } from '../models/coefficients'
import type { AudienceState, AudienceTraits, Delivery, FeatureVector } from '../models/types'
import type { Rng } from '../rng/rng'
import { bernoulli } from './common'

export interface ComprehensionResult {
  understood: boolean
  /** = clamp01(pUnderstand)。Stage 6 の理解ゲートに使う */
  comprehensionConfidence: number
  /** 非理解時に Stage 6 のゲートとして使う部分理解係数（理解時は未使用） */
  partialFactor: number
}

export function evaluateComprehension(
  input: {
    traits: AudienceTraits
    state: AudienceState
    featureVector: FeatureVector
    delivery: Delivery
    coeff: ComprehensionCoefficients
  },
  rng: Rng,
): ComprehensionResult {
  const { traits, state, featureVector: f, delivery, coeff } = input
  const knowledgeFit = Math.max(
    0,
    1 -
      f.knowledgeDependency * (1 - traits.knowledgeProfile.general) -
      f.culturalDependency * (1 - traits.knowledgeProfile.subculture),
  )
  const w = coeff.comprehensibilityWeight ?? 1
  const comp = 1 - w * (1 - f.comprehensibility)
  const loadPenalty = coeff.loadWeight * state.comprehensionLoad
  const speedFit =
    1 - coeff.tempoMismatch * Math.abs(delivery.tempo - 0.5 - (traits.comprehensionSpeed - 0.5))
  const pUnderstand = clamp01(
    comp * knowledgeFit * speedFit -
      loadPenalty +
      coeff.exposureBonus * traits.comedyExposure * (1 - comp),
  )
  return {
    understood: bernoulli(rng, pUnderstand),
    comprehensionConfidence: pUnderstand,
    partialFactor: clamp01(f.physicality * coeff.physicalBypass),
  }
}
