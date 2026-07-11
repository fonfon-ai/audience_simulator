/**
 * Stage 2: 知覚（docs/simulation_model.md §3 Stage 2）。
 *
 * perceiveQ = D.volume × seatFactor(a.seat) × D.confidence^0.5
 * pPerceive = sigmoid_k(perceiveQ, C.perc)
 *
 * seatFactor は行番号による線形減衰（前列 1.0 → 最後列 C.perc.backRowFactor。
 * MVP は線形、Phase 3 で会場音響。具体形は DV13）。不成立 → 'notPerceived'。
 */
import { clamp01 } from '../../utils/math'
import type { PerceptionCoefficients } from '../models/coefficients'
import type { Delivery, SeatPosition } from '../models/types'
import type { Rng } from '../rng/rng'
import { bernoulli, sigmoidK } from './common'

export interface PerceptionResult {
  perceived: boolean
  pPerceive: number
  seatFactor: number
}

/** 前列（row 0）で 1.0、最後列で backRowFactor になる線形減衰 */
export function seatFactor(
  seat: SeatPosition,
  rowCount: number,
  coeff: PerceptionCoefficients,
): number {
  if (rowCount <= 1) return 1
  const normalizedRow = seat.row / (rowCount - 1)
  return clamp01(1 - (1 - coeff.backRowFactor) * normalizedRow)
}

export function evaluatePerception(
  input: {
    seat: SeatPosition
    /** 会場の総行数（seatFactor の正規化に使用） */
    rowCount: number
    delivery: Delivery
    coeff: PerceptionCoefficients
  },
  rng: Rng,
): PerceptionResult {
  const { seat, rowCount, delivery, coeff } = input
  const factor = seatFactor(seat, rowCount, coeff)
  const perceiveQ = delivery.volume * factor * Math.sqrt(delivery.confidence)
  const pPerceive = clamp01(sigmoidK(perceiveQ, coeff))
  return { perceived: bernoulli(rng, pPerceive), pPerceive, seatFactor: factor }
}
