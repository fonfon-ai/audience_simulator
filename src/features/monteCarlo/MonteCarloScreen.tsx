import { useMemo, useState, type ReactElement } from 'react'
import { useConfigDispatch, useConfigState } from '../../app/store/configStore'
import { useNavigate } from '../../app/navigation'
import { validateSimulationConfig } from '../../schemas'
import type { McMetricKey } from '../../simulation/monteCarlo'
import { MC_MAX_RUNS, MC_MIN_RUNS, useMcDispatch, useMcState } from './monteCarloStore'
import {
  conditionDigest,
  resolveRunCondition,
  summarizeCondition,
  type ConditionSummary,
} from './monteCarloRun'
import { useMonteCarloRunner } from './useMonteCarloRunner'
import { AB_CAVEAT, MC_METRICS, MC_METRIC_BY_KEY } from './monteCarloFormat'
import { McStatsTable } from './McStatsTable'
import { McHistogram } from './McHistogram'
import { McRunList } from './McRunList'
import { McComparison } from './McComparison'

/** ランダム base seed（UI 操作。決定性不要なので Math.random 可・feature 層のため許容） */
function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31)
}

function SummaryLine({ summary }: { summary: ConditionSummary }): ReactElement {
  return (
    <span>
      台本「{summary.scriptTitle}」/ {summary.audienceName} {summary.audienceSize} 人 / {summary.venueName} /{' '}
      係数 <span className="mono">{summary.coeffHash}</span>
    </span>
  )
}

/**
 * Monte Carlo 画面（docs/ui_design.md §4、product_spec F12/F13）。
 * seed を変えた多数の実行を分布として集計し（「成功率」という語は使わない）、条件 A/B を
 * 同一 seed 列のペア差分と不確実性の幅で比較する。結果表示後に条件が変わると警告を出す。
 */
export function MonteCarloScreen(): ReactElement {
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
      <h2 id="monte-carlo-heading">Monte Carlo</h2>
      <p>
        1 つの結果ではなく、seed を変えた多数の実行の<strong>分布（ばらつき）</strong>として指標を提示します。
        条件 A/B は同一 seed 列のペア差分と不確実性の幅で比較します。
      </p>

      {!validation.ok ? (
        <p className="field-warning" role="alert">
          設定にエラーがあるため実行できません。Setup 画面で修正してください。
        </p>
      ) : resolved.ok === false ? (
        <p className="field-warning" role="alert">
          実行条件を解決できませんでした: {resolved.error}
        </p>
      ) : null}

      <div className="mc-mode-toggle" role="group" aria-label="Monte Carlo モード">
        <button
          type="button"
          className={mc.mode === 'single' ? 'btn btn-primary' : 'btn'}
          aria-pressed={mc.mode === 'single'}
          onClick={() => mcDispatch({ type: 'setMode', mode: 'single' })}
        >
          分布（単一条件）
        </button>
        <button
          type="button"
          className={mc.mode === 'ab' ? 'btn btn-primary' : 'btn'}
          aria-pressed={mc.mode === 'ab'}
          onClick={() => mcDispatch({ type: 'setMode', mode: 'ab' })}
        >
          A/B 比較
        </button>
      </div>

      <div className="mc-inputs">
        <label className="field">
          <span className="field-label">実行回数（{MC_MIN_RUNS}〜{MC_MAX_RUNS}）</span>
          <input
            type="number"
            min={MC_MIN_RUNS}
            max={MC_MAX_RUNS}
            step={1}
            value={mc.runsInput}
            aria-label="実行回数"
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
              aria-label="ランダムな base seed を生成"
              onClick={() => mcDispatch({ type: 'setBaseSeed', baseSeed: randomSeed() })}
            >
              🎲
            </button>
          </div>
        </div>
      </div>
      <p className="field-hint" role="note">
        実行回数は {MC_MIN_RUNS}〜{MC_MAX_RUNS} に制限されます（範囲外は自動で丸めます。assumptions A4）。
        各 run の seed は deriveRunSeed(base seed, i) で導出します（A9）。
      </p>

      {mc.mode === 'single' ? (
        <button type="button" className="btn btn-primary" disabled={!canRun} onClick={onRunSingle}>
          分布を実行（{mc.runsInput} run）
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
            aria-label={`実行の進捗（${runner.progress.completed} / ${runner.progress.total} run）`}
          />
          <span className="mono">
            実行中 {runner.progress.completed} / {runner.progress.total} run
          </span>
          <button type="button" className="btn btn-small" onClick={runner.abort}>
            中断
          </button>
        </div>
      ) : null}

      {mc.mode === 'ab' ? (
        <section className="mc-ab" aria-labelledby="mc-ab-heading">
          <h3 id="mc-ab-heading">条件 A/B 比較</h3>
          <p className="mc-ab-caveat" role="note">
            {AB_CAVEAT}
          </p>
          <ol className="mc-ab-steps">
            <li>「現在の条件を A として固定」で A をスナップショットします。</li>
            <li>Setup 画面で条件を変更して B を定義します（B は常に現在の設定）。</li>
            <li>「A と B を比較」で同一 seed 列を両条件に使い N 回ずつ実行します。</li>
          </ol>

          <div className="mc-ab-conditions">
            <div className="mc-ab-condition">
              <span className="mc-ab-tag">A（固定）</span>
              {mc.frozenA !== null ? <SummaryLine summary={mc.frozenA.summary} /> : <span>未固定</span>}
              <div className="field-inline">
                <button
                  type="button"
                  className="btn btn-small"
                  disabled={!resolved.ok || runner.running}
                  onClick={onFreezeA}
                >
                  現在の条件を A として固定
                </button>
                {mc.frozenA !== null ? (
                  <button
                    type="button"
                    className="btn btn-small"
                    disabled={runner.running}
                    onClick={() => mcDispatch({ type: 'clearA' })}
                  >
                    A を解除
                  </button>
                ) : null}
              </div>
            </div>
            <div className="mc-ab-condition">
              <span className="mc-ab-tag">B（現在の設定）</span>
              {live !== null ? <SummaryLine summary={live.summary} /> : <span>—</span>}
            </div>
            {mc.frozenA !== null ? (
              abDiffersNow ? (
                <p className="field-hint" role="note">
                  A と B は異なる条件です。比較できます。
                </p>
              ) : (
                <p className="field-warning" role="note">
                  現在 A と B は同一条件です。Setup で条件を変更して B を定義してください（このまま比較すると差分は 0 になります）。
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
            A と B を比較（{mc.runsInput} run）
          </button>
          {mc.frozenA === null ? (
            <p className="field-hint" role="note">
              先に現在の条件を A として固定してください。
            </p>
          ) : null}

          {mc.comparison !== null ? (
            <div className="mc-results">
              {comparisonStale ? (
                <p className="mc-stale-banner" role="alert">
                  現在の条件（B）と異なる比較結果です。表示中の差分は実行時の A/B・seed・実行回数によるものです。B
                  を変更したら再実行してください。
                </p>
              ) : null}
              {mc.comparison.aborted ? (
                <p className="field-warning" role="note">
                  中断しました（{mc.comparison.runs} / {mc.comparison.requestedRuns} run で停止。表示は完了分の集計）。
                </p>
              ) : null}
              <p className="field-hint">
                A: <SummaryLine summary={mc.comparison.aSummary} /> ／ B:{' '}
                <SummaryLine summary={mc.comparison.bSummary} /> ／ base seed{' '}
                <span className="mono">{mc.comparison.baseSeed}</span> ／ {mc.comparison.runs} run（ペア）
              </p>
              <McComparison comparison={mc.comparison.comparison} />
            </div>
          ) : null}
        </section>
      ) : null}

      {mc.mode === 'single' && mc.single !== null ? (
        <section className="mc-results" aria-labelledby="mc-dist-heading">
          <h3 id="mc-dist-heading">分布として集計した結果</h3>
          {singleStale ? (
            <p className="mc-stale-banner" role="alert">
              現在の条件と異なる結果です。表示中の結果は実行時の設定・seed・実行回数によるものです。再実行してください。
            </p>
          ) : null}
          {mc.single.aborted ? (
            <p className="field-warning" role="note">
              中断しました（{mc.single.runs} / {mc.single.requestedRuns} run で停止。表示は完了分の集計）。
            </p>
          ) : null}
          <p className="field-hint">
            <SummaryLine summary={mc.single.summary} /> ／ base seed{' '}
            <span className="mono">{mc.single.baseSeed}</span> ／ {mc.single.runs} run
          </p>

          <McStatsTable result={mc.single.result} />

          <div className="mc-histogram-block">
            <label className="field mc-metric-select">
              <span className="field-label">ヒストグラムの指標</span>
              <select
                value={selectedMetric}
                aria-label="ヒストグラムの指標"
                onChange={(e) => setSelectedMetric(e.target.value as McMetricKey)}
              >
                {MC_METRICS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
            <McHistogram values={mc.single.result.perRun[selectedMetric]} metric={selectedDef} />
          </div>

          <div className="mc-runlist-block">
            <h4>個別 run 一覧（seed クリックで Setup へ転送）</h4>
            <McRunList result={mc.single.result} onTransferSeed={onTransferSeed} />
          </div>
        </section>
      ) : null}
    </section>
  )
}
