import type { ReactElement } from 'react'

/** Simulation 画面（仮実装）。本実装は S10（docs/ui_design.md §2） */
export function SimulationScreen(): ReactElement {
  return (
    <section className="screen" aria-labelledby="simulation-heading">
      <h2 id="simulation-heading">Simulation</h2>
      <p>
        座席グリッド（会場ビュー）・会場笑い量の時系列・イベントログ・観客インスペクターで、
        1 回の実行過程を観察する画面です。
      </p>
      <p className="screen-note">仮実装 — 本実装は S10 で行います（docs/ui_design.md §2）</p>
    </section>
  )
}
