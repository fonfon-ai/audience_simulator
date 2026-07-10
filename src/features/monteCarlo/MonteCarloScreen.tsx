import type { ReactElement } from 'react'

/** Monte Carlo 画面（仮実装）。本実装は S12（docs/ui_design.md §4） */
export function MonteCarloScreen(): ReactElement {
  return (
    <section className="screen" aria-labelledby="monte-carlo-heading">
      <h2 id="monte-carlo-heading">Monte Carlo</h2>
      <p>
        複数 seed での実行を分布として集計し、条件 A/B を差分と不確実性の幅で比較する画面です。
      </p>
      <p className="screen-note">仮実装 — 本実装は S12 で行います（docs/ui_design.md §4）</p>
    </section>
  )
}
