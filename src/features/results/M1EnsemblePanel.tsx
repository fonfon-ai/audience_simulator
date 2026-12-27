import { useMemo, useState, type ReactElement } from 'react'
import type { Script } from '../../simulation/models/types'
import { useT } from '../../i18n/locale'
import { InfoTip } from '../../components/InfoTip'
import { claudeScoreCoverage } from '../../simulation/crowd/audienceModel'
import { lgbmCoverage } from '../../simulation/crowd/lgbmLine'
import {
  m1EnsembleCrowdSource,
  m1EnsembleLgbm,
  m1EnsembleScores,
  type M1EnsembleLine,
} from '../../simulation/ensemble/m1Ensemble'
import { pct1, sec } from './resultsFormat'

const TOP_N = 10

/**
 * M-1 アンサンブル（1.2.0、DV48。群衆エンジン側の LightGBM の型は 1.3.0、DV49。ブラウザの中で動く軽い LightGBM は 1.4.0、DV50）。旧エンジンを 5 回まわすので、ボタンを押したときだけ計算する。
 * 画面の観客・会場の設定は使わない（M-1 の検証と同じ条件で固定）。
 */
export function M1EnsemblePanel({ script }: { script: Script }): ReactElement {
  const t = useT()
  const m = t.results.m1Ensemble
  const coverage = useMemo(() => claudeScoreCoverage(script), [script])
  const lgbm = useMemo(() => lgbmCoverage(script), [script])
  const source = useMemo(() => m1EnsembleCrowdSource(script), [script])
  const [state, setState] = useState<
    | { kind: 'idle' }
    | { kind: 'running' }
    | { kind: 'done'; script: Script; lines: M1EnsembleLine[]; lgbm: Map<string, number> | undefined }
    | { kind: 'error'; message: string }
  >({ kind: 'idle' })
  const [showAll, setShowAll] = useState(false)

  const run = (): void => {
    setState({ kind: 'running' })
    // 「計算しています」を一度描いてから重い計算に入る
    setTimeout(() => {
      try {
        setState({ kind: 'done', script, lines: m1EnsembleScores(script), lgbm: m1EnsembleLgbm(script) })
      } catch (err) {
        setState({ kind: 'error', message: err instanceof Error ? err.message : String(err) })
      }
    }, 0)
  }

  const events = useMemo(() => new Map(script.events.map((e) => [e.id, e])), [script])
  const stale = state.kind === 'done' && state.script !== script
  const ranked =
    state.kind === 'done' && !stale
      ? [...state.lines].sort((a, b) => b.ensemble - a.ensemble || a.eventId.localeCompare(b.eventId))
      : []
  const probabilities = state.kind === 'done' && !stale ? state.lgbm : undefined
  const shown = showAll ? ranked : ranked.slice(0, TOP_N)

  return (
    <div className="m1-ensemble">
      <p className="field-hint">{m.intro}</p>
      <p className="field-hint">{m.caution}</p>
      <p className="field-hint">{{ lgbm: m.sourceLgbm, light: m.sourceLight, claude: m.sourceClaude }[source]}</p>
      {source === 'light' ? null : (
        <p className="field-hint">
          {m.lgbmCoverage(lgbm.scored, lgbm.lines)} ・ {m.coverage(coverage.scored, coverage.lines)}
        </p>
      )}
      {source === 'claude' && coverage.scored === 0 ? <p className="field-warning">{m.noClaude}</p> : null}
      <button type="button" onClick={run} disabled={state.kind === 'running'}>
        {state.kind === 'running' ? m.running : m.run}
      </button>
      {stale ? <p className="field-warning">{m.stale}</p> : null}
      {state.kind === 'error' ? (
        <p className="field-warning" role="alert">
          {m.error(state.message)}
        </p>
      ) : null}
      {ranked.length > 0 ? (
        <>
          <div className="table-scroll">
            <table className="event-metrics-table">
              <thead>
                <tr>
                  <th scope="col">{m.colRank}</th>
                  <th scope="col">{m.colTime}</th>
                  <th scope="col">{m.colLine}</th>
                  <th scope="col">
                    {m.colEnsemble}
                    <InfoTip label={m.colEnsemble}>{m.ensembleInfo}</InfoTip>
                  </th>
                  <th scope="col">
                    {m.colLegacy}
                    <InfoTip label={m.colLegacy}>{m.legacyInfo}</InfoTip>
                  </th>
                  <th scope="col">
                    {m.colCrowd}
                    <InfoTip label={m.colCrowd}>{m.crowdInfo}</InfoTip>
                  </th>
                  {probabilities ? (
                    <th scope="col">
                      {m.colLgbm}
                      <InfoTip label={m.colLgbm}>{m.lgbmInfo}</InfoTip>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {shown.map((r, i) => {
                  const ev = events.get(r.eventId)
                  return (
                    <tr key={r.eventId}>
                      <td className="metric-cell">{i + 1}</td>
                      <td className="metric-cell">{sec(ev?.startTime)}</td>
                      <td>
                        <span className="event-badge">{ev?.eventType ?? '—'}</span>{' '}
                        {ev?.text ? ev.text.slice(0, 24) : r.eventId}
                      </td>
                      <td className="metric-cell">{Math.round(r.ensemble * 100)}</td>
                      <td className="metric-cell">
                        {pct1(r.legacyRate)} ({Math.round(r.legacyRank * 100)})
                      </td>
                      <td className="metric-cell">
                        {pct1(r.crowdExpected)} ({Math.round(r.crowdRank * 100)})
                      </td>
                      {probabilities ? <td className="metric-cell">{pct1(probabilities.get(r.eventId))}</td> : null}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {ranked.length > TOP_N ? (
            <button type="button" className="linklike" onClick={() => setShowAll((v) => !v)}>
              {showAll ? m.showTop(TOP_N) : m.showAll(ranked.length)}
            </button>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
