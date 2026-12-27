import { useMemo, useState, type ReactElement } from 'react'
import { useConfigState } from '../../app/store/configStore'
import { validateSimulationConfig } from '../../schemas'
import { usePlaybackModel } from '../../app/usePlaybackModel'
import { useT } from '../../i18n/locale'
import { RunHeader } from './RunHeader'
import { ExportPanel } from './ExportPanel'
import { ResultsLaughterChart } from './ResultsLaughterChart'
import { ScriptMetricsCards } from './ScriptMetricsCards'
import { EventMetricsTable } from './EventMetricsTable'
import { ComprehensionExpressionChart } from './ComprehensionExpressionChart'
import { SegmentComparison } from './SegmentComparison'
import { NoLaughReasonBreakdown } from './NoLaughReasonBreakdown'
import { M1EnsemblePanel } from './M1EnsemblePanel'
import { crowdExpectedDetection } from '../../simulation/crowd/crowdModel'
import { resolveCoefficients } from '../../simulation/playback'

/**
 * Results 画面（docs/ui_design.md §3、product_spec F10/F11）。
 * 現在の設定を実行し、3 層指標・笑わなかった理由の内訳・export を表示する。
 * seed 固定で決定的なため、Simulation 画面と同じ実行結果を示す。
 */
export function ResultsScreen(): ReactElement {
  const t = useT()
  const rs = t.results.screen
  const { config } = useConfigState()
  const validation = useMemo(() => validateSimulationConfig(config), [config])
  // 重い実行は Worker へ（DV25 段階 1）。従来は useMemo 内で同期実行しており、
  // 300 人 × 200 イベントで描画のたびに約 2.5 秒ブロックしていた。
  const { model, error, computing } = usePlaybackModel(config, validation.ok)
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  // 群衆モデルのときだけ、文ごとの笑いの見込み（実行をまたいだ期待値）を出す（1.0.0、DV46）
  const expectedById = useMemo(() => {
    if (!validation.ok) return undefined
    const crowd = resolveCoefficients(config).crowd
    return crowd === undefined ? undefined : crowdExpectedDetection(config.script, crowd)
  }, [config, validation.ok])

  const selectedEvent =
    model !== null && selectedEventId !== null
      ? model.events.find((e) => e.id === selectedEventId)
      : undefined
  const selectedEventLabel =
    selectedEvent !== undefined
      ? rs.eventLabel(selectedEvent.eventType, selectedEvent.text.slice(0, 16))
      : undefined

  return (
    <section className="screen results-screen" aria-labelledby="results-heading" aria-busy={computing}>
      <h2 id="results-heading">{rs.heading}</h2>

      {!validation.ok ? (
        <p className="field-warning" role="alert">
          {rs.configError}
        </p>
      ) : error !== null ? (
        <p className="field-warning" role="alert">
          {rs.buildError(error)}
        </p>
      ) : model !== null ? (
        <>
          <RunHeader result={model.result} scriptTitle={config.script.title} />

          <section className="results-block" aria-labelledby="rb-export">
            <h3 id="rb-export">{rs.exportHeading}</h3>
            <ExportPanel result={model.result} />
          </section>

          <section className="results-block" aria-labelledby="rb-laughter">
            <h3 id="rb-laughter">{rs.laughterHeading}</h3>
            <ResultsLaughterChart
              timeline={model.timeline}
              tickSeconds={model.tickSeconds}
              events={model.events}
              longestDrySpell={model.result.scriptMetrics.longestDrySpell}
              durationSeconds={model.durationSeconds}
            />
          </section>

          <section className="results-block" aria-labelledby="rb-script">
            <h3 id="rb-script">{rs.scriptMetricsHeading}</h3>
            <ScriptMetricsCards metrics={model.result.scriptMetrics} />
          </section>

          <section className="results-block" aria-labelledby="rb-events">
            <h3 id="rb-events">{rs.eventMetricsHeading}</h3>
            <EventMetricsTable
              eventMetrics={model.result.eventMetrics}
              events={model.events}
              selectedEventId={selectedEventId}
              onSelectEvent={setSelectedEventId}
              expectedById={expectedById}
            />
          </section>

          <section className="results-block" aria-labelledby="rb-m1-ensemble">
            <h3 id="rb-m1-ensemble">{t.results.m1Ensemble.heading}</h3>
            <M1EnsemblePanel script={config.script} />
          </section>

          <section className="results-block" aria-labelledby="rb-ce">
            <h3 id="rb-ce">{rs.comprehensionExpressionHeading}</h3>
            <ComprehensionExpressionChart
              eventMetrics={model.result.eventMetrics}
              events={model.events}
            />
          </section>

          <section className="results-block" aria-labelledby="rb-segment">
            <h3 id="rb-segment">{rs.segmentHeading}</h3>
            <SegmentComparison segmentMetrics={model.result.segmentMetrics} />
          </section>

          <section className="results-block" aria-labelledby="rb-reason">
            <h3 id="rb-reason">{rs.reasonHeading}</h3>
            <NoLaughReasonBreakdown
              reactions={model.reactions}
              eventReactions={
                selectedEventId !== null
                  ? model.reactionsByEvent.get(selectedEventId)
                  : undefined
              }
              selectedEventId={selectedEventId}
              selectedEventLabel={selectedEventLabel}
            />
          </section>
        </>
      ) : (
        <p className="field-hint">{rs.computing}</p>
      )}
    </section>
  )
}
