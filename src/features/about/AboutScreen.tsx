import type { ReactElement } from 'react'

/** About 画面（仮実装）。本実装は S13（docs/ui_design.md §5） */
export function AboutScreen(): ReactElement {
  return (
    <section className="screen" aria-labelledby="about-heading">
      <h2 id="about-heading">About</h2>
      <p>
        本アプリは、明示された特徴量・観客パラメータ・状態遷移・確率モデルに基づく
        反応シミュレーターです。ネタの面白さを断定する採点機ではなく、実測データで
        検証済みの観客予測器でもありません。
      </p>
      <p>モデルの仮定と限界・プライバシー・ライセンスの詳細をここに掲載する予定です。</p>
      <p className="screen-note">仮実装 — 本実装は S13 で行います（docs/ui_design.md §5）</p>
    </section>
  )
}
