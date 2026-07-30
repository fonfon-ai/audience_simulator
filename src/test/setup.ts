import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

/**
 * findBy* / waitFor の待ち上限を延ばす（既定 1000ms）。
 *
 * DV31 で画面を React.lazy 化したため、テストがタブを切り替えると
 * **vitest がそのチャンクを初回だけトランスフォームする**。実測で Monte Carlo 画面は
 * 約 1,880ms（About 487ms / Results 868ms）かかり、既定値では落ちる。
 * これはテスト環境固有のコストで、本番はビルド済みチャンクを HTTP 取得するだけ。
 *
 * 上限を上げても成功するテストは遅くならない（waitFor は条件成立時点で返る）。
 */
configure({ asyncUtilTimeout: 5000 })

// vitest の globals を無効にしているため、Testing Library の自動 cleanup は
// 効かない。テストごとに明示的に DOM を破棄する。
afterEach(() => {
  cleanup()
})
