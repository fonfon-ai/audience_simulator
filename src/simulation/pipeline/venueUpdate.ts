/**
 * Stage 9（会場側）: 会場状態の更新規則（docs/simulation_model.md §3 Stage 9・§6）。
 * すべて EMA または指数減衰で、時定数は C.venue に集約する。
 * 未規定の関数形の暫定確定は docs/deviations.md DV15 を参照。
 *
 * tick ごとに 1 回呼ばれる。入力の currentLaughLevel / laughersFraction は
 * engine が笑いスケジュールから算出した「実際に鳴っている笑い」（design_review.md R2）。
 */
import { clamp01 } from '../../utils/math'
import type { VenueCoefficients } from '../models/coefficients'
import type { VenueState, VenueTraits } from '../models/types'
import { sat } from './social'

/** 半減期 halfLife（秒）の指数減衰係数（dt 秒あたり） */
export function decayFactor(halfLife: number, dtSeconds: number): number {
  return Math.pow(0.5, dtSeconds / halfLife)
}

/** EMA の重み（時定数 tau 秒、刻み dt 秒） */
export function emaAlpha(tau: number, dtSeconds: number): number {
  return clamp01(dtSeconds / tau)
}

export interface VenueTickInput {
  state: VenueState
  traits: VenueTraits
  /** この tick に実際に鳴っている笑いの平均強度（人数比込み、0..1。I6） */
  currentLaughLevel: number
  /** この tick に表出中の観客の比率（0..1） */
  laughersFraction: number
  /** 全観客の attention の平均（collectiveAttention の EMA 対象） */
  meanAgentAttention: number
  /** この tick に開始したイベントの tensionBuild 合計（通常 0 か 1 イベント分） */
  tensionBuildSum: number
  tickSeconds: number
  coeff: VenueCoefficients
  /** 会場項の飽和関数の半飽和点（soc.saturationBias を共用） */
  saturationBias: number
}

/** 会場状態を 1 tick 進める（純関数。新しい VenueState を返す） */
export function tickVenueState(input: VenueTickInput): VenueState {
  const {
    state,
    traits,
    currentLaughLevel,
    laughersFraction,
    meanAgentAttention,
    tensionBuildSum,
    tickSeconds,
    coeff,
    saturationBias,
  } = input

  // recentLaughterLevel: 指数減衰（半減期 laughHalfLife）+ 現在の笑い量を加算
  const recentLaughterLevel = clamp01(
    state.recentLaughterLevel * decayFactor(coeff.laughHalfLife, tickSeconds) +
      currentLaughLevel * tickSeconds,
  )

  // roomWarmth: baselineWarmth を床とし、笑い量で上がる目標値への EMA（DV15）
  const warmthTarget = clamp01(
    traits.baselineWarmth + (1 - traits.baselineWarmth) * sat(currentLaughLevel, saturationBias),
  )
  const roomWarmth = clamp01(
    state.roomWarmth + (warmthTarget - state.roomWarmth) * emaAlpha(coeff.warmthTau, tickSeconds),
  )

  // socialPermissionToLaugh: 「表出者比率」の EMA（simulation_model.md §3 Stage 9）
  // 0.9.0（DV42）: 目標値に床 permissionFloorShare × baselineWarmth を設ける。床がないと、
  // 表出者比率が数%しかない間に初期値から下がり続け、「演目の最初が最も笑い、あとは平ら」
  // という実データ（尻上がり）と逆の時間変化を生んでいた。既定 0 で 0.8.0 と同じ
  const permissionTarget = Math.max(
    laughersFraction,
    (coeff.permissionFloorShare ?? 0) * traits.baselineWarmth,
  )
  const socialPermissionToLaugh = clamp01(
    state.socialPermissionToLaugh +
      (permissionTarget - state.socialPermissionToLaugh) * emaAlpha(coeff.permissionTau, tickSeconds),
  )

  // collectiveAttention: 個人 attention 平均の EMA（simulation_model.md §6）
  const collectiveAttention = clamp01(
    state.collectiveAttention +
      (meanAgentAttention - state.collectiveAttention) * emaAlpha(coeff.attentionTau, tickSeconds),
  )

  // collectiveTension: tensionBuild で上昇、笑いで解放（DV15）
  const collectiveTension = clamp01(
    state.collectiveTension +
      coeff.tensionGain * tensionBuildSum -
      coeff.tensionRelease * currentLaughLevel * tickSeconds,
  )

  // roomFatigue: 経過時間と累積笑い量で単調増加（simulation_model.md §6）
  const roomFatigue = clamp01(
    state.roomFatigue +
      (coeff.fatigueTimeRate + coeff.fatigueLaughRate * currentLaughLevel) * tickSeconds,
  )

  return {
    roomWarmth,
    collectiveAttention,
    collectiveTension,
    recentLaughterLevel,
    socialPermissionToLaugh,
    performerMomentum: state.performerMomentum,
    roomFatigue,
  }
}
