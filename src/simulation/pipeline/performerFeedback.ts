/**
 * 演者フィードバック MVP 簡易版（docs/simulation_model.md §7、product_spec F14）。
 *
 * - 各イベント終了時に「直近 feedbackWindow イベントの会場反応スコア
 *   （expressedLaughRate の平均）」で ウケ / スベり を判定し PerformerState を更新
 * - 補正対象は tempo / pauseAfter / confidence / emotionalIntensity のみ（DV9 裁定）
 * - 補正は **delivery 原値 ±maxDeliveryShift に clamp**（不変条件 I8）。
 *   台本のイベント列・テキストは一切変更しない（自動アドリブなし）
 * - improvisationTendency は状態として更新・表示するのみで行動に使わない（A8）
 * - 補正量の導出は MVP 簡易版の暫定確定（DV15）:
 *   tempo += tempoAdjustment + 不安定揺らぎ（performer ストリームの rng、
 *   振幅 = instabilityJitter × (1 − timingStability)）
 *   pauseAfter += (momentum − 0.5) × momentumCouple（ウケているほど笑い待ち）
 *   confidence += (state.confidence − 0.5) × confidenceCouple
 *   emotionalIntensity += (momentum − 0.5) × momentumCouple
 */
import { clamp, clamp01 } from '../../utils/math'
import type { PerformerCoefficients } from '../models/coefficients'
import type { Delivery, PerformerState } from '../models/types'
import type { Rng } from '../rng/rng'

/** 開演時の演者状態（暫定初期値。DV10 と同じ扱い） */
export function createInitialPerformerState(performerId: string): PerformerState {
  return {
    performerId,
    confidence: 0.6,
    timingStability: 0.7,
    tempoAdjustment: 0,
    improvisationTendency: 0.3,
    stress: 0.2,
    momentum: 0.5,
  }
}

/**
 * イベント終了時の演者状態更新。
 * recentScores はその演者の直近 feedbackWindow イベントの expressedLaughRate。
 */
export function updatePerformerState(
  state: PerformerState,
  recentScores: readonly number[],
  coeff: PerformerCoefficients,
): void {
  if (recentScores.length === 0) return
  const score = recentScores.reduce((sum, value) => sum + value, 0) / recentScores.length

  if (score >= coeff.ukeThreshold) {
    // ウケ: confidence↑ momentum↑ stress↓、tempoAdjustment を +側へ微調整
    state.confidence = clamp01(state.confidence + coeff.confidenceStep)
    state.momentum = clamp01(state.momentum + coeff.momentumStep)
    state.stress = clamp01(state.stress - coeff.stressStep * 0.5)
    state.tempoAdjustment = clamp(
      state.tempoAdjustment + coeff.tempoStep,
      -coeff.maxDeliveryShift,
      coeff.maxDeliveryShift,
    )
    state.timingStability = clamp01(state.timingStability + coeff.timingStep * 0.5)
  } else if (score <= coeff.flopThreshold) {
    // スベり: confidence↓ stress↑ timingStability↓（tempo が不安定化）
    state.confidence = clamp01(state.confidence - coeff.confidenceStep)
    state.momentum = clamp01(state.momentum - coeff.momentumStep)
    state.stress = clamp01(state.stress + coeff.stressStep)
    state.timingStability = clamp01(state.timingStability - coeff.timingStep)
    state.tempoAdjustment = clamp(
      state.tempoAdjustment - coeff.tempoStep * 0.5,
      -coeff.maxDeliveryShift,
      coeff.maxDeliveryShift,
    )
  }
}

/**
 * 演者状態による delivery 補正（評価直前に適用。I8: 原値 ±maxDeliveryShift かつ [0,1]）。
 * 対象は tempo / pauseAfter / confidence / emotionalIntensity のみ（DV9）。
 */
export function applyPerformerAdjustment(
  original: Delivery,
  state: PerformerState,
  coeff: PerformerCoefficients,
  rng: Rng,
): Delivery {
  const shiftClamp = (base: number, shift: number): number =>
    clamp01(
      clamp(base + shift, base - coeff.maxDeliveryShift, base + coeff.maxDeliveryShift),
    )

  // 不安定揺らぎは表出の有無に関係なく毎イベント 1 消費（決定性）
  const jitter = (rng.next() * 2 - 1) * coeff.instabilityJitter * (1 - state.timingStability)

  return {
    ...original,
    tempo: shiftClamp(original.tempo, state.tempoAdjustment + jitter),
    pauseAfter: shiftClamp(original.pauseAfter, (state.momentum - 0.5) * coeff.momentumCouple),
    confidence: shiftClamp(original.confidence, (state.confidence - 0.5) * coeff.confidenceCouple),
    emotionalIntensity: shiftClamp(
      original.emotionalIntensity,
      (state.momentum - 0.5) * coeff.momentumCouple,
    ),
  }
}
