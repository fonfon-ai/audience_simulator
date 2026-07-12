/**
 * 笑いスケジュール（design_review.md R2 の確定仕様）。
 *
 * 反応の評価結果は即時に確定し、`laughStart = イベント開始 + reactionDelay` から
 * laughDuration 分を「実際に鳴っている笑い」として会場笑い量へ加算する。
 * 社会項が参照するのはこの「鳴っている笑い」であり、確定済み未表出の反応は
 * 参照しない。強度は持続時間にわたり線形に減衰する（DV15）。
 */
export interface LaughSchedule {
  agentIndex: number
  /** 秒（イベント開始 + reactionDelay） */
  start: number
  /** 秒 */
  duration: number
  /** 開始時点の強度（0..1）。時間とともに線形減衰 */
  intensity: number
}

/** 時刻 time に鳴っている強度（範囲外は 0、範囲内は線形減衰） */
export function intensityAt(schedule: LaughSchedule, time: number): number {
  if (schedule.duration <= 0) return 0
  const elapsed = time - schedule.start
  if (elapsed < 0 || elapsed >= schedule.duration) return 0
  return schedule.intensity * (1 - elapsed / schedule.duration)
}

/** この時刻より後に鳴る可能性がなくなったスケジュールを除去する */
export function pruneSchedules(schedules: LaughSchedule[], time: number): LaughSchedule[] {
  return schedules.filter((schedule) => time < schedule.start + schedule.duration)
}

/**
 * 時刻 time の会場の笑い状態を集計する。
 * agentIntensity[i] = agent i 自身の現在の表出強度（複数スケジュールは最大値）
 */
export function aggregateLaughs(
  schedules: readonly LaughSchedule[],
  time: number,
  audienceSize: number,
): { agentIntensity: number[]; currentLaughLevel: number; laughersFraction: number } {
  const agentIntensity = new Array<number>(audienceSize).fill(0)
  for (const schedule of schedules) {
    const value = intensityAt(schedule, time)
    if (value > 0 && schedule.agentIndex < audienceSize) {
      agentIntensity[schedule.agentIndex] = Math.max(
        agentIntensity[schedule.agentIndex] ?? 0,
        value,
      )
    }
  }
  if (audienceSize === 0) {
    return { agentIntensity, currentLaughLevel: 0, laughersFraction: 0 }
  }
  let sum = 0
  let laughers = 0
  for (const value of agentIntensity) {
    sum += value
    if (value > 0) laughers++
  }
  return {
    agentIntensity,
    // 強度 × 人数比（正規化後 ≤ 1。不変条件 I6）
    currentLaughLevel: Math.min(1, sum / audienceSize),
    laughersFraction: laughers / audienceSize,
  }
}
