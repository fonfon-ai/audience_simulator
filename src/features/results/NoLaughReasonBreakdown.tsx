import { useMemo, type ReactElement } from 'react'
import type { AudienceReaction, NoLaughReason } from '../../simulation/models/types'
import { useT } from '../../i18n/locale'
import { NO_LAUGH_REASONS } from './resultsFormat'

function countReasons(reactions: Iterable<AudienceReaction>): Record<NoLaughReason, number> {
  const counts: Record<NoLaughReason, number> = {
    notAttending: 0,
    notPerceived: 0,
    notUnderstood: 0,
    understoodNotAmused: 0,
    offended: 0,
    suppressed: 0,
    fatigued: 0,
  }
  for (const r of reactions) {
    if (!r.laughed && r.noLaughReason !== undefined) counts[r.noLaughReason] += 1
  }
  return counts
}

/**
 * 笑わなかった理由の内訳（F10、docs/ui_design.md §3）。
 * NoLaughReason 7 分類の積み上げ（全体、またはイベント選択時はそのイベント）。
 */
export function NoLaughReasonBreakdown({
  reactions,
  eventReactions,
  selectedEventId,
  selectedEventLabel,
}: {
  reactions: AudienceReaction[]
  eventReactions: Map<string, AudienceReaction> | undefined
  selectedEventId: string | null
  /** 選択イベントの人間可読ラベル（未指定なら id を表示） */
  selectedEventLabel?: string
}): ReactElement {
  const t = useT()
  const nl = t.results.noLaughReason
  const counts = useMemo(
    () =>
      selectedEventId !== null && eventReactions !== undefined
        ? countReasons(eventReactions.values())
        : countReasons(reactions),
    [reactions, eventReactions, selectedEventId],
  )
  const total = NO_LAUGH_REASONS.reduce((sum, r) => sum + counts[r.key], 0)

  return (
    <div className="reason-breakdown">
      <p className="reason-scope">
        {selectedEventId !== null ? nl.scopeSelected(selectedEventLabel ?? selectedEventId) : nl.scopeAll}
        {nl.nonExpressedSuffix(total)}
      </p>
      {total === 0 ? (
        <p className="field-hint">{nl.emptyHint}</p>
      ) : (
        <>
          <div className="reason-stack" role="img" aria-label={nl.stackAriaLabel}>
            {NO_LAUGH_REASONS.map((r) =>
              counts[r.key] > 0 ? (
                <span
                  key={r.key}
                  className="reason-seg"
                  style={{ width: `${(counts[r.key] / total) * 100}%`, background: r.color }}
                  title={nl.segmentTitle(nl.reasons[r.key].label, counts[r.key])}
                />
              ) : null,
            )}
          </div>
          <ul className="reason-legend">
            {NO_LAUGH_REASONS.map((r) => (
              <li key={r.key} title={nl.reasons[r.key].hint}>
                <span className="reason-swatch" style={{ background: r.color }} aria-hidden="true" />
                {nl.legendLine(nl.reasons[r.key].label, counts[r.key], Math.round((counts[r.key] / total) * 100))}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
