import { useMemo, useState, type ReactElement } from 'react'
import { useConfigDispatch, useConfigState } from '../../app/store/configStore'
import { useNavigate } from '../../app/navigation'
import { validateSimulationConfig } from '../../schemas'
import type { McMetricKey } from '../../simulation/monteCarlo'
import { useT } from '../../i18n/locale'
import { MC_MAX_RUNS, MC_MIN_RUNS, useMcDispatch, useMcState } from './monteCarloStore'
import {
  conditionDigest,
  resolveRunCondition,
  summarizeCondition,
  type ConditionSummary,
} from './monteCarloRun'
import { useMonteCarloRunner } from './useMonteCarloRunner'
import { MC_METRICS, MC_METRIC_BY_KEY } from './monteCarloFormat'
import { McStatsTable } from './McStatsTable'
import { McHistogram } from './McHistogram'
import { McRunList } from './McRunList'
import { McComparison } from './McComparison'

/** ランダム base seed（UI 操作。決定性不要なので Math.random 可・feature 層のため許容） */
function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31)
}

function SummaryLine({ summary }: { summary: ConditionSummary }): ReactElement {
  const t = useT()
  return (
    <span>
      {t.monteCarlo.screen.summaryLinePrefix(summary.scriptTitle,
        summary.audienceName,
        summary.audienceRegionName,
        summary.audienceSize,
        summary.venueName,)}
      <span className="mono">{summary.coeffHash}</span>
    </span>
  )
}

/**
 * Monte Carlo 画面（docs/ui_design.md §4、product_spec F12/F13）。
 * seed を変えた多数の実行を分布として集計し（「成功率」という語は使わない）、条件 A/B を
 * 同一 seed 列のペア差分と不確実性の幅で比較する。結果表示後に条件が変わると警告を出す。
 */
export function MonteCarloScreen(): ReactElement {
  const t = useT()
  const mcs = t.monteCarlo.screen
  const { config } = useConfigState()
  const configDispatch = useConfigDispatch()
  const mc = useMcState()
  const mcDispatch = useMcDispatch()
  const navigate = useNavigate()
  const runner = useMonteCarloRunner()
  const [selectedMetric, setSelectedMetric] = useState<McMetricKey>('meanExpressedLaughRate')

  const validation = useMemo(() => validateSimulationConfig(config), [config])
  const resolved = useMemo(() => resolveRunCondition(config), [config])
  const live = resolved.ok
    ? { digest: conditionDigest(resolved.condition), summary: summarizeCondition(resolved.condition) }
    : null

  const canRun = validation.ok && resolved.ok && !runner.running

  const onTransferSeed = (seed: number): void => {
    configDispatch({ type: 'setSeed', seed })
    navigate('setup')
  }

  const onRunSingle = async (): Promise<void> => {
    if (!resolved.ok || !validation.ok) return
    const condition = resolved.condition
    const requestedRuns = mc.runsInput
    const baseSeed = mc.baseSeedInput
    const out = await runner.runSingle({ ...condition, runs: requestedRuns, baseSeed })
    if (out === null || out.completed === 0) return
    mcDispatch({
      type: 'setSingle',
      single: {
        result: out.result,
        conditionDigest: conditionDigest(condition),
        summary: summarizeCondition(condition),
        runs: out.completed,
        requestedRuns,
        aborted: out.aborted,
        baseSeed,
      },
    })
  }

  const onFreezeA = (): void => {
    if (!resolved.ok) return
    const condition = structuredClone(resolved.condition)
    mcDispatch({
      type: 'freezeA',
      frozenA: {
        condition,
        digest: conditionDigest(condition),
        summary: summarizeCondition(condition),
      },
    })
  }

  const onRunCompare = async (): Promise<void> => {
    if (!resolved.ok || !validation.ok || mc.frozenA === null) return
    const b = resolved.condition
    const requestedRuns = mc.runsInput
    const baseSeed = mc.baseSeedInput
    const out = await runner.runCompare(mc.frozenA.condition, b, requestedRuns, baseSeed)
    if (out === null || out.completed === 0) return
    mcDispatch({
      type: 'setComparison',
      comparison: {
        comparison: out.comparison,
        aDigest: mc.frozenA.digest,
        bDigest: conditionDigest(b),
        aSummary: mc.frozenA.summary,
        bSummary: summarizeCondition(b),
        runs: out.completed,
        requestedRuns,
        aborted: out.aborted,
        baseSeed,
      },
    })
  }

  const singleStale =
    mc.single !== null &&
    live !== null &&
    (mc.single.conditionDigest !== live.digest ||
      mc.single.baseSeed !== mc.baseSeedInput ||
      mc.single.requestedRuns !== mc.runsInput)

  const comparisonStale =
    mc.comparison !== null &&
    live !== null &&
    (mc.comparison.bDigest !== live.digest ||
      mc.comparison.baseSeed !== mc.baseSeedInput ||
      mc.comparison.requestedRuns !== mc.runsInput)

  const abDiffersNow = mc.frozenA !== null && live !== null && mc.frozenA.digest !== live.digest
  const selectedDef = MC_METRIC_BY_KEY[selectedMetric]

  return (
    <section className="screen mc-screen" aria-labelledby="monte-carlo-heading">
      <h2 id="monte-carlo-heading">{mcs.heading}</h2>
      <p>
        {mcs.introPre}
        <strong>{mcs.introStrong}</strong>
        {mcs.introPost}
      </p>

      {!validation.ok ? (
        <p className="field-warning" role="alert">
          {mcs.configError}
        </p>
      ) : resolved.ok === false ? (
        <p className="field-warning" role="alert">
          {mcs.resolveError(resolved.error)}
        </p>
      ) : null}

      <div className="mc-mode-toggle" role="group" aria-label={mcs.modeGroupAriaLabel}>
        <button
          type="button"
          className={mc.mode === 'single' ? 'btn btn-primary' : 'btn'}
          aria-pressed={mc.mode === 'single'}
          onClick={() => mcDispatch({ type: 'setMode', mode: 'single' })}
        >
          {mcs.modeSingleLabel}
        </button>
        <button
          type="button"
          className={mc.mode === 'ab' ? 'btn btn-primary' : 'btn'}
          aria-pressed={mc.mode === 'ab'}
          onClick={() => mcDispatch({ type: 'setMode', mode: 'ab' })}
        >
          {mcs.modeAbLabel}
        </button>
      </div>

      <div className="mc-inputs">
        <label className="field">
          <span className="field-label">{mcs.runsLabel(MC_MIN_RUNS, MC_MAX_RUNS)}</span>
          <input
            type="number"
            min={MC_MIN_RUNS}
            max={MC_MAX_RUNS}
            step={1}
            value={mc.runsInput}
            aria-label={mcs.runsAriaLabel}
            onChange={(e) => mcDispatch({ type: 'setRuns', runs: Number(e.target.value) })}
          />
        </label>
        <div className="field">
          <span className="field-label">base seed</span>
          <div className="field-inline">
            <input
              type="number"
              step={1}
              value={mc.baseSeedInput}
              aria-label="base seed"
              onChange={(e) => mcDispatch({ type: 'setBaseSeed', baseSeed: Number(e.target.value) })}
            />
            <button
              type="button"
              className="btn btn-icon"
              aria-label={mcs.randomBaseSeedAriaLabel}
              onClick={() => mcDispatch({ type: 'setBaseSeed', baseSeed: randomSeed() })}
            >
              🎲
            </button>
          </div>
        </div>
      </div>
      <p className="field-hint" role="note">
        {mcs.runsHint(MC_MIN_RUNS, MC_MAX_RUNS)}
      </p>

      {mc.mode === 'single' ? (
        <button type="button" className="btn btn-primary" disabled={!canRun} onClick={onRunSingle}>
          {mcs.runSingleButton(mc.runsInput)}
        </button>
      ) : null}

      {runner.running && runner.progress !== null ? (
        // 進捗テキストは live region にしない: run ごとに更新されるため polite でも最大 200 回
        // 連続アナウンスして他の内容を埋もれさせる（S12 レビュー #9）。progress 要素（progressbar
        // ロール）が値を保持し、スクリーンリーダーは必要時に読み取れる。
        <div className="mc-progress">
          <progress
            value={runner.progress.completed}
            max={runner.progress.total}
            aria-label={mcs.progressAriaLabel(runner.progress.completed, runner.progress.total)}
          />
          <span className="mono">{mcs.progressText(runner.progress.completed, runner.progress.total)}</span>
          <button type="button" className="btn btn-small" onClick={runner.abort}>
            {mcs.abort}
          </button>
        </div>
      ) : null}

      {mc.mode === 'ab' ? (
        <section className="mc-ab" aria-labelledby="mc-ab-heading">
          <h3 id="mc-ab-heading">{mcs.abHeading}</h3>
          <p className="mc-ab-caveat" role="note">
            {t.monteCarlo.abCaveat}
          </p>
          <ol className="mc-ab-steps">
            {mcs.abSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>

          <div className="mc-ab-conditions">
            <div className="mc-ab-condition">
              <span className="mc-ab-tag">{mcs.tagAFixed}</span>
              {mc.frozenA !== null ? <SummaryLine summary={mc.frozenA.summary} /> : <span>{mcs.notFrozen}</span>}
              <div className="field-inline">
                <button
                  type="button"
                  className="btn btn-small"
                  disabled={!resolved.ok || runner.running}
                  onClick={onFreezeA}
                >
                  {mcs.freezeAButton}
                </button>
                {mc.frozenA !== null ? (
                  <button
                    type="button"
                    className="btn btn-small"
                    disabled={runner.running}
                    onClick={() => mcDispatch({ type: 'clearA' })}
                  >
                    {mcs.clearAButton}
                  </button>
                ) : null}
              </div>
            </div>
            <div className="mc-ab-condition">
              <span className="mc-ab-tag">{mcs.tagBCurrent}</span>
              {live !== null ? <SummaryLine summary={live.summary} /> : <span>—</span>}
            </div>
            {mc.frozenA !== null ? (
              abDiffersNow ? (
                <p className="field-hint" role="note">
                  {mcs.abDiffers}
                </p>
              ) : (
                <p className="field-warning" role="note">
                  {mcs.abSame}
                </p>
              )
            ) : null}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={!canRun || mc.frozenA === null}
            onClick={onRunCompare}
          >
            {mcs.runCompareButton(mc.runsInput)}
          </button>
          {mc.frozenA === null ? (
            <p className="field-hint" role="note">
              {mcs.needFreezeAHint}
            </p>
          ) : null}

          {mc.comparison !== null ? (
            <div className="mc-results">
              {comparisonStale ? (
                <p className="mc-stale-banner" role="alert">
                  {mcs.comparisonStaleBanner}
                </p>
              ) : null}
              {mc.comparison.aborted ? (
                <p className="field-warning" role="note">
                  {mcs.abortedNote(mc.comparison.runs, mc.comparison.requestedRuns)}
                </p>
              ) : null}
              <p className="field-hint">
                {mcs.aLabel}
                <SummaryLine summary={mc.comparison.aSummary} />
                {mcs.bLabelSep}
                <SummaryLine summary={mc.comparison.bSummary} />
                {mcs.baseSeedSep}
                <span className="mono">{mc.comparison.baseSeed}</span>
                {mcs.pairRunsSuffix(mc.comparison.runs)}
              </p>
              <McComparison comparison={mc.comparison.comparison} />
            </div>
          ) : null}
        </section>
      ) : null}

      {mc.mode === 'single' && mc.single !== null ? (
        <section className="mc-results" aria-labelledby="mc-dist-heading">
          <h3 id="mc-dist-heading">{mcs.distHeading}</h3>
          {singleStale ? (
            <p className="mc-stale-banner" role="alert">
              {mcs.singleStaleBanner}
            </p>
          ) : null}
          {mc.single.aborted ? (
            <p className="field-warning" role="note">
              {mcs.abortedNote(mc.single.runs, mc.single.requestedRuns)}
            </p>
          ) : null}
          <p className="field-hint">
            <SummaryLine summary={mc.single.summary} />
            {mcs.baseSeedSep}
            <span className="mono">{mc.single.baseSeed}</span>
            {mcs.runsSuffix(mc.single.runs)}
          </p>

          <McStatsTable result={mc.single.result} />

          <div className="mc-histogram-block">
            <label className="field mc-metric-select">
              <span className="field-label">{mcs.histogramMetricLabel}</span>
              <select
                value={selectedMetric}
                aria-label={mcs.histogramMetricLabel}
                onChange={(e) => setSelectedMetric(e.target.value as McMetricKey)}
              >
                {MC_METRICS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {t.monteCarlo.mcMetricLabels[m.key]}
                  </option>
                ))}
              </select>
            </label>
            <McHistogram values={mc.single.result.perRun[selectedMetric]} metric={selectedDef} />
          </div>

          <div className="mc-runlist-block">
            <h4>{mcs.runListHeading}</h4>
            <McRunList result={mc.single.result} onTransferSeed={onTransferSeed} />
          </div>
        </section>
      ) : null}
    </section>
  )
}
