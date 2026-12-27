import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../app/App'
import { LOCALE_STORAGE_KEY } from '../i18n/localeStorage'

// App は自前で LocaleProvider を張るため（初期値はブラウザ言語 → jsdom では en）、
// 日本語表示を前提とする既存アサーションのために保存済み選択で 'ja' に固定する。
// これは localStorage 復元パスそのものの検証も兼ねる（P2-3）。
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(LOCALE_STORAGE_KEY, 'ja')
})

describe('App smoke test', () => {
  it('タイトル・サブタイトル・進行状態が表示される', () => {
    render(<App />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Audience Simulator' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Hypothesis-driven audience reaction simulation')).toBeInTheDocument()
    expect(screen.getByText('MVP implementation in progress')).toBeInTheDocument()
  })

  it('5 つのタブ（Setup / Simulation / Results / Monte Carlo / About）が表示される', () => {
    render(<App />)
    for (const label of ['Setup', 'Simulation', 'Results', 'Monte Carlo', 'About']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument()
    }
  })

  // DV31: Setup 以外は React.lazy なので、切替後はチャンク解決を待ってから検証する
  it('初期表示は Simulation 画面で、タブクリックで画面が切り替わる', async () => {
    render(<App />)
    // Simulation は eager なので同期で出る
    expect(screen.getByRole('heading', { level: 2, name: 'Simulation' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Setup' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Setup' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Monte Carlo' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'Monte Carlo' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: 'Setup' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'About' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'About' })).toBeInTheDocument()
  })

  it('全画面共通フッター（免責と modelVersion）が表示される', () => {
    render(<App />)
    expect(
      screen.getByText(
        '本アプリは仮説モデルによるシミュレーターであり、ネタの面白さを判定するものではありません',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText(/modelVersion: cas-model-/)).toBeInTheDocument()
  })
})
