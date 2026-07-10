import type { ReactElement } from 'react'

/** Results 画面（仮実装）。本実装は S11（docs/ui_design.md §3） */
export function ResultsScreen(): ReactElement {
  return (
    <section className="screen" aria-labelledby="results-heading">
      <h2 id="results-heading">Results</h2>
      <p>
        イベント別反応・台本構成指標・観客層別比較・「笑わなかった理由」の内訳を表示する画面です。
      </p>
      <p className="screen-note">仮実装 — 本実装は S11 で行います（docs/ui_design.md §3）</p>
    </section>
  )
}
