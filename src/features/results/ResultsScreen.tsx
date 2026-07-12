import { useMemo, useState, type ReactElement } from 'react'
import { useConfigState } from '../../app/store/configStore'
import { validateSimulationConfig } from '../../schemas'
import { buildPlaybackModelFromConfig } from '../../simulation/playback'
import { RunHeader } from './RunHeader'
import { ExportPanel } from './ExportPanel'
import { ResultsLaughterChart } from './ResultsLaughterChart'
import { ScriptMetricsCards } from './ScriptMetricsCards'
import { EventMetricsTable } from './EventMetricsTable'
import { ComprehensionExpressionChart } from './ComprehensionExpressionChart'
import { SegmentComparison } from './SegmentComparison'
import { NoLaughReasonBreakdown } from './NoLaughReasonBreakdown'

/**
 * Results 画面（docs/ui_design.md §3、product_spec F10/F11）。
 * 現在の設定を実行し、3 層指標・笑わなかった理由の内訳・export を表示する。
 * seed 固定で決定的なため、Simulation 画面と同じ実行結果を示す。
 */
export function ResultsScreen(): ReactElement {
  const { config } = useConfigState()
  const validation = useMemo(() => validateSimulationConfig(config), [config])
  const build = useMemo(
    () => (validation.ok ? buildPlaybackModelFromConfig(config) : null),
    [config, validation],
  )
  const model = build?.ok === true ? (build.model ?? null) : null
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)

  const selectedEvent =
    model !== null && selectedEventId !== null
      ? model.events.find((e) => e.id === selectedEventId)
      : undefined
  const selectedEventLabel =
    selectedEvent !== undefined
      ? `${selectedEvent.eventType}『${selectedEvent.text.slice(0, 16) || '無言'}』`
      : undefined

  return (
    <section className="screen results-screen" aria-labelledby="results-heading">
      <h2 id="results-heading">Results</h2>

      {!validation.ok ? (
        <p className="field-warning" role="alert">
          設定にエラーがあるため結果を計算できません。Setup 画面で修正してください。
        </p>
      ) : build?.ok === false ? (
        <p className="field-warning" role="alert">
          結果を計算できませんでした: {build.error}
        </p>
      ) : model !== null ? (
        <>
          <RunHeader result={model.result} scriptTitle={config.script.title} />

          <section className="results-block" aria-labelledby="rb-export">
            <h3 id="rb-export">エクスポート</h3>
            <ExportPanel result={model.result} />
          </section>

          <section className="results-block" aria-labelledby="rb-laughter">
            <h3 id="rb-laughter">笑い量の時系列（中だるみ網掛け）</h3>
            <ResultsLaughterChart
              timeline={model.timeline}
              tickSeconds={model.tickSeconds}
              events={model.events}
              longestDrySpell={model.result.scriptMetrics.longestDrySpell}
              durationSeconds={model.durationSeconds}
            />
          </section>

          <section className="results-block" aria-labelledby="rb-script">
            <h3 id="rb-script">台本構成指標</h3>
            <ScriptMetricsCards metrics={model.result.scriptMetrics} />
          </section>

          <section className="results-block" aria-labelledby="rb-events">
            <h3 id="rb-events">イベント別反応（行クリックで理由内訳を絞り込み）</h3>
            <EventMetricsTable
              eventMetrics={model.result.eventMetrics}
              events={model.events}
              selectedEventId={selectedEventId}
              onSelectEvent={setSelectedEventId}
            />
          </section>

          <section className="results-block" aria-labelledby="rb-ce">
            <h3 id="rb-ce">理解率と表出笑い率の差</h3>
            <ComprehensionExpressionChart
              eventMetrics={model.result.eventMetrics}
              events={model.events}
            />
          </section>

          <section className="results-block" aria-labelledby="rb-segment">
            <h3 id="rb-segment">観客層別の比較</h3>
            <SegmentComparison segmentMetrics={model.result.segmentMetrics} />
          </section>

          <section className="results-block" aria-labelledby="rb-reason">
            <h3 id="rb-reason">笑わなかった理由の内訳</h3>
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
        <p className="field-hint">結果を計算しています。</p>
      )}
    </section>
  )
}
