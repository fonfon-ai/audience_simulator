import type { ReactElement } from 'react'

/** Setup 画面（仮実装）。本実装は S9（docs/ui_design.md §1） */
export function SetupScreen(): ReactElement {
  return (
    <section className="screen" aria-labelledby="setup-heading">
      <h2 id="setup-heading">Setup</h2>
      <p>台本エディタ・観客プリセット・会場プリセット・観客人数・seed を設定する画面です。</p>
      <p className="screen-note">仮実装 — 本実装は S9 で行います（docs/ui_design.md §1）</p>
    </section>
  )
}
