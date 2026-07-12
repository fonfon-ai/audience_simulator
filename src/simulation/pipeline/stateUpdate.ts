/**
 * Stage 10: 個人状態更新（docs/simulation_model.md §3 Stage 10）。
 * 未規定の関数形・定数の暫定確定は docs/deviations.md DV15 を参照。
 *
 * - イベント評価直後の更新（applyEventStateUpdate）: fatigue / comprehensionLoad 加算 /
 *   mood / tension / laughterReadiness 上昇 / memory push / performerTrust 微増 /
 *   attention（silence・transition・exposition）/ roomInfluence
 * - tick ごとの減衰（applyTickDecay）: comprehensionLoad / laughterReadiness / memory /
 *   expectation の EMA
 * - スベり立ち会いによる performerTrust 微減はイベント集計後に engine が
 *   applyFlopTrustLoss で適用する（会場全体の反応が判明してから）
 *
 * state は engine のみが更新する（domain_model.md §0）。本モジュールは
 * その engine から呼ばれ、state を**直接書き換える**（traits には触れない。I10）。
 */
import { clamp01 } from '../../utils/math'
import type { StateCoefficients } from '../models/coefficients'
import type { AudienceReaction, AudienceState, ScriptEvent } from '../models/types'
import type { AudienceTraits } from '../models/types'
import { decayFactor, emaAlpha } from './venueUpdate'

export function applyEventStateUpdate(input: {
  state: AudienceState
  traits: AudienceTraits
  event: ScriptEvent
  reaction: AudienceReaction
  /** Stage 7 で受けた社会項（表示用 roomInfluence に記録） */
  socialBoost: number
  /** 評価 tick（recentLaughHistory の記録用） */
  tick: number
  coeff: StateCoefficients
}): void {
  const { state, traits, event, reaction, socialBoost, tick, coeff } = input
  const f = event.featureVector

  // fatigue += fatiguePerEvent × fatigueSensitivity × (cognitiveLoad + laughIntensity×0.5)
  // （笑いも体力を使う）
  state.fatigue = clamp01(
    state.fatigue +
      coeff.fatiguePerEvent * traits.fatigueSensitivity * (f.cognitiveLoad + reaction.laughIntensity * 0.5),
  )

  // comprehensionLoad: += cognitiveLoad（減衰は tick 側。simulation_model.md §3 Stage 10）
  state.comprehensionLoad = clamp01(state.comprehensionLoad + f.cognitiveLoad)

  // mood: amusement で上昇、offense で低下（EMA。DV15: target = 0.5 + amusement − offense）
  const moodTarget = clamp01(0.5 + reaction.amusement - reaction.offense)
  state.mood = clamp01(state.mood + (moodTarget - state.mood) * coeff.moodAlpha)

  // tension: tensionBuild で加算、relief（笑いによる解放）で減算（DV15）
  state.tension = clamp01(
    state.tension +
      coeff.tensionGain * f.tensionBuild -
      coeff.reliefDrop * f.reliefPotential * reaction.laughIntensity,
  )

  // laughterReadiness: 笑った直後に上昇（減衰は tick 側）
  if (reaction.laughed) {
    state.laughterReadiness = clamp01(
      state.laughterReadiness + coeff.readinessBoost * reaction.laughIntensity,
    )
  }

  // memory: understood のイベントを strength = amusement + comprehensionConfidence で push
  if (reaction.understood) {
    state.memory.push({
      eventId: event.id,
      strength: clamp01(reaction.amusement + reaction.comprehensionConfidence),
      understood: true,
    })
  }

  // performerTrust: そのイベントで笑えたら微増（スベり微減は applyFlopTrustLoss）
  if (reaction.laughed && event.performerId !== null) {
    const current = state.performerTrust[event.performerId] ?? 0
    state.performerTrust[event.performerId] = clamp01(current + coeff.trustGain)
  }

  // attention: silence / transition で回復、exposition で低下
  if (event.eventType === 'silence' || event.eventType === 'transition') {
    state.attention = clamp01(state.attention + coeff.attentionRecover)
  } else if (event.eventType === 'exposition') {
    state.attention = clamp01(state.attention - coeff.attentionDrop)
  }

  // roomInfluence: 会場から受けている影響の現在値（表示用）
  state.roomInfluence = clamp01(socialBoost)

  // recentLaughHistory: 直近の表出記録（メトリクス・デバッグ用に上限 8 件）
  state.recentLaughHistory.push({ eventId: event.id, intensity: reaction.laughIntensity, tick })
  if (state.recentLaughHistory.length > 8) state.recentLaughHistory.shift()
}

/** スベり（会場全体が低反応）に立ち会った観客の performerTrust を微減させる */
export function applyFlopTrustLoss(
  state: AudienceState,
  performerId: string,
  coeff: StateCoefficients,
): void {
  const current = state.performerTrust[performerId] ?? 0
  state.performerTrust[performerId] = clamp01(current - coeff.trustLoss)
}

/** tick ごとの減衰・EMA 更新 */
export function applyTickDecay(input: {
  state: AudienceState
  /** 会場の recentLaughterLevel（expectation の EMA 対象 = 直近の笑い密度） */
  recentLaughterLevel: number
  tickSeconds: number
  coeff: StateCoefficients
}): void {
  const { state, recentLaughterLevel, tickSeconds, coeff } = input

  state.comprehensionLoad = state.comprehensionLoad * decayFactor(coeff.loadHalfLife, tickSeconds)
  state.laughterReadiness =
    state.laughterReadiness * decayFactor(coeff.readinessHalfLife, tickSeconds)

  // expectation: 直近の笑い密度から更新（EMA。上がった期待は Stage 4 の gapBonus で
  // 「超えないと驚けない」＝中だるみを生む）
  state.expectation = clamp01(
    state.expectation +
      (recentLaughterLevel - state.expectation) * emaAlpha(1 / coeff.expectationAlpha, tickSeconds),
  )

  // memory: 時間減衰し、弱くなったトレースは破棄
  if (state.memory.length > 0) {
    const factor = decayFactor(coeff.memoryHalfLife, tickSeconds)
    for (const trace of state.memory) trace.strength *= factor
    state.memory = state.memory.filter((trace) => trace.strength >= coeff.memoryMinStrength)
  }
}
