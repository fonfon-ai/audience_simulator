import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../app/App'

describe('App smoke test', () => {
  it('タイトル・サブタイトル・進行状態が表示される', () => {
    render(<App />)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Comedy Audience Simulator' }),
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

  it('初期表示は Setup 画面で、タブクリックで画面が切り替わる', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 2, name: 'Setup' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Monte Carlo' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Monte Carlo' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: 'Setup' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'About' }))
    expect(screen.getByRole('heading', { level: 2, name: 'About' })).toBeInTheDocument()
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
