/**
 * Stage 6: おかしみ（amusement、社会影響前。docs/simulation_model.md §3 Stage 6）。
 *
 * core   = C.amu.wIncong×F.incongruity + C.amu.wSurprise×effSurprise + callbackBonus
 * relief = S.tension × F.reliefPotential × C.amu.reliefWeight        // 緊張と解放
 * amusement = (core + relief) × appraisalGate(appraisal)             // 評価が低いと減衰
 *           × (understood ? comprehensionConfidence : partialFactor)
 *           × (1 - C.amu.fatigueDamp × S.fatigue)
 *           × noveltyTerm(F.novelty, T.noveltySeeking)
 *           × deliveryLift(D)      // §5「演技による増幅」の Stage 6 成分
 *
 * 未規定の関数形の暫定確定（DV13）:
 * - appraisalGate(a) = a / (a + C.amu.gateBias)（単調増加の飽和関数）
 * - noveltyTerm = 1 + C.amu.noveltyWeight × F.novelty × (T.noveltySeeking − 0.5) × 2
 * - deliveryLift = 1 + C.amu.deliveryBoost ×
 *     ((D.emotionalIntensity − 0.5) + (D.pauseAfter − 0.5))
 *   （§5 の「timing 項」= 演者 timingStability との結合は S6 で配線）
 *
 * ## 0.9.0 の追加（M-1 準々決勝での再校正。docs/deviations.md DV42）
 * - core に `C.amu.elaborationWeight × F.cognitiveLoad`（作り込み項）を加える。
 *   漫才の実データでは「長い・情報の多い文ほど笑いが多い」（長い前振りのあとの一言）。
 *   従来の CAS は cognitiveLoad を理解の負荷としてしか扱わず、向きが逆だった。
 *   理解の負荷（Stage 3 の loadPenalty）は残し、正味の向きは係数で決まる。
 * - (core + relief) 全体に `C.amu.coreGain` を掛ける。不調和・意外さが 0.6〜0.8 ないと
 *   amusement が表出のしきい（Stage 8）に届かず、入力の差が出力に届かなかったのを緩める。
 * どちらも既定値（elaborationWeight=0、coreGain=1）では 0.8.0 と完全に同じ。
 *
 * ## 0.10.0 の追加（文の種類。docs/deviations.md DV43）
 * - 笑いどころでない種類（NON_PUNCH_EVENT_TYPES）の文は、おかしみに `C.amu.nonPunchGain` を掛ける。
 *   従来の CAS は種類をおかしみに使わず、前振りの文もボケの文も同じ式で笑っていた。
 *   既定値（nonPunchGain=1）では 0.9.0 と完全に同じ。
 */
import { clamp01 } from '../../utils/math'
import type { AmusementCoefficients } from '../models/coefficients'
import type { AudienceState, AudienceTraits, Delivery, EventType, FeatureVector } from '../models/types'

/** 笑いどころでない種類（0.10.0、DV43）。おかしみに `amu.nonPunchGain` を掛ける */
export const NON_PUNCH_EVENT_TYPES: ReadonlySet<EventType> = new Set<EventType>([
  'setup',
  'premise',
  'exposition',
  'silence',
  'transition',
])

/** 種類による倍率（0.10.0、DV43）。種類が無い・笑いどころなら 1 */
export function roleFactor(eventType: EventType | undefined, coeff: AmusementCoefficients): number {
  if (eventType === undefined || !NON_PUNCH_EVENT_TYPES.has(eventType)) return 1
  return coeff.nonPunchGain ?? 1
}

export interface AmusementResult {
  /** clamp(0,1) 後の内的おかしみ（社会影響前） */
  amusement: number
  /** 疲労減衰を除いた値（'fatigued' 理由判定に使う） */
  amusementWithoutFatigue: number
}

/** 単調増加の飽和関数（a=0 で 0、a→1 で 1/(1+gateBias) に漸近） */
export function appraisalGate(appraisal: number, gateBias: number): number {
  return appraisal / (appraisal + gateBias)
}

export function evaluateAmusement(input: {
  traits: AudienceTraits
  state: AudienceState
  featureVector: FeatureVector
  delivery: Delivery
  effSurprise: number
  callbackBonus: number
  appraisal: number
  understood: boolean
  comprehensionConfidence: number
  partialFactor: number
  coeff: AmusementCoefficients
  /** 0.10.0（DV43）。省略時は種類による倍率なし */
  eventType?: EventType
}): AmusementResult {
  const {
    traits,
    state,
    featureVector: f,
    delivery,
    effSurprise,
    callbackBonus,
    appraisal,
    understood,
    comprehensionConfidence,
    partialFactor,
    coeff,
    eventType,
  } = input

  const elaboration = (coeff.elaborationWeight ?? 0) * f.cognitiveLoad
  const core =
    coeff.wIncong * f.incongruity + coeff.wSurprise * effSurprise + callbackBonus + elaboration
  const relief = state.tension * f.reliefPotential * coeff.reliefWeight
  const comprehensionGate = understood ? comprehensionConfidence : partialFactor
  const noveltyTerm = 1 + coeff.noveltyWeight * f.novelty * (traits.noveltySeeking - 0.5) * 2
  const deliveryLift =
    1 + coeff.deliveryBoost * (delivery.emotionalIntensity - 0.5 + (delivery.pauseAfter - 0.5))

  const base =
    (coeff.coreGain ?? 1) *
    (core + relief) *
    appraisalGate(appraisal, coeff.gateBias) *
    comprehensionGate *
    noveltyTerm *
    deliveryLift *
    roleFactor(eventType, coeff)

  return {
    amusement: clamp01(base * (1 - coeff.fatigueDamp * state.fatigue)),
    amusementWithoutFatigue: clamp01(base),
  }
}
