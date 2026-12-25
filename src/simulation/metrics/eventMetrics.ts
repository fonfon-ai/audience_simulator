/**
 * 局所性能（EventMetrics、各イベント。docs/simulation_model.md §8）。
 *
 * 分母は常に「観客総数（size）」、averageLaughIntensity と socialContagionShare のみ
 * 「表出者数（laughers）」を分母にする（socialContagionShare は定義が
 * 「表出者のうち…の比率」のため。docs/deviations.md DV17）。
 * 分母 0 は null（0 と区別する。docs/design_review.md R3）。
 */
import type { AudienceReaction, EventMetrics, ScriptEvent } from '../models/types'

/**
 * amusement ≥ θ を「面白かった」とみなす閾値を渡す。
 * eventLaughThreshold を渡したときだけ、文ごとの「笑いが起きたか」（eventLaughed、0.12.0 / DV45）を付ける。
 * crowdDetectFraction（群衆モデルの部屋の笑いの線、1.2.0 / DV48）を渡したときは、線が無くても
 * expressedLaughRate ≥ crowdDetectFraction で eventLaughed を付ける（M-1 の検証と同じ判定）。
 * 両方あるときは eventLaughThreshold を使う。
 */
export function computeEventMetrics(
  events: readonly ScriptEvent[],
  reactions: readonly AudienceReaction[],
  audienceSize: number,
  amusedThreshold: number,
  eventLaughThreshold?: number,
  crowdDetectFraction?: number,
): EventMetrics[] {
  const byEvent = new Map<string, AudienceReaction[]>()
  for (const reaction of reactions) {
    const list = byEvent.get(reaction.eventId)
    if (list === undefined) byEvent.set(reaction.eventId, [reaction])
    else list.push(reaction)
  }

  const rateOverSize = (count: number): number | null =>
    audienceSize > 0 ? count / audienceSize : null

  return events.map((event) => {
    const group = byEvent.get(event.id) ?? []
    const laughers = group.filter((r) => r.laughed)
    const laugherCount = laughers.length

    // 「注意しなかった」= Stage 1 短絡（noLaughReason）または受動的伝播（secondaryReasons）
    const notAttending = group.filter(
      (r) => r.noLaughReason === 'notAttending' || r.secondaryReasons.includes('notAttending'),
    ).length

    const expressedLaughRate = rateOverSize(laugherCount)
    const metrics: EventMetrics = {
      eventId: event.id,
      attentionRate: audienceSize > 0 ? (audienceSize - notAttending) / audienceSize : null,
      comprehensionRate: rateOverSize(group.filter((r) => r.understood).length),
      amusementRate: rateOverSize(group.filter((r) => r.amusement >= amusedThreshold).length),
      expressedLaughRate,
      averageLaughIntensity:
        laugherCount > 0
          ? laughers.reduce((sum, r) => sum + r.laughIntensity, 0) / laugherCount
          : null,
      socialContagionShare:
        laugherCount > 0
          ? laughers.filter((r) => r.socialContagionContribution > 0.5).length / laugherCount
          : null,
      confusionRate: rateOverSize(group.filter((r) => r.noLaughReason === 'notUnderstood').length),
      offenseRate: rateOverSize(group.filter((r) => r.noLaughReason === 'offended').length),
    }
    if (eventLaughThreshold !== undefined) {
      metrics.eventLaughed = expressedLaughRate === null ? null : expressedLaughRate > eventLaughThreshold
    } else if (crowdDetectFraction !== undefined) {
      metrics.eventLaughed = expressedLaughRate === null ? null : expressedLaughRate >= crowdDetectFraction
    }
    return metrics
  })
}
