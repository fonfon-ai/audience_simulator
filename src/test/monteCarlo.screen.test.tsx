import { fireEvent, render, screen, type RenderResult } from '@testing-library/react'
import type { ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfigProvider, useConfigDispatch, useConfigState } from '../app/store/configStore'
import { NavigationProvider, type NavigateFn } from '../app/navigation'
import { MonteCarloProvider, makeInitialMcState } from '../features/monteCarlo/monteCarloStore'
import { MonteCarloScreen } from '../features/monteCarlo/MonteCarloScreen'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { LocaleProvider } from '../i18n/locale'

/** config を覗く・変更するテスト用プローブ（seed 転送・条件変更バナーの検証に使う） */
function ConfigProbe(): ReactElement {
  const { config } = useConfigState()
  const dispatch = useConfigDispatch()
  return (
    <div>
      <span data-testid="cfg-seed">{config.seed}</span>
      <span data-testid="cfg-size">{config.audienceSpec.size}</span>
      <button
        type="button"
        onClick={() => dispatch({ type: 'setAudienceSize', size: config.audienceSpec.size + 5 })}
      >
        probe-size+
      </button>
    </div>
  )
}

function renderScreen({
  size = 5,
  runs = 2,
  navigate = () => {},
}: { size?: number; runs?: number; navigate?: NavigateFn } = {}): RenderResult {
  const cfg = makeDefaultConfig()
  cfg.audienceSpec.size = size
  return render(
    <LocaleProvider initialLocale="ja" persist={false}>
      <ConfigProvider initialConfig={cfg}>
        <MonteCarloProvider initialState={{ ...makeInitialMcState(), runsInput: runs }}>
          <NavigationProvider navigate={navigate}>
            <MonteCarloScreen />
            <ConfigProbe />
          </NavigationProvider>
        </MonteCarloProvider>
      </ConfigProvider>
    </LocaleProvider>,
  )
}

describe('Monte Carlo 画面（F12/F13）', () => {
  it('見出しと入力があり、「成功率」という語を使わない（ui_design §4）', () => {
    renderScreen()
    expect(screen.getByRole('heading', { level: 2, name: 'Monte Carlo' })).toBeInTheDocument()
    expect(screen.getByLabelText('実行回数')).toBeInTheDocument()
    expect(screen.getByLabelText('base seed')).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('成功率')
  })

  it('実行回数は 1〜200 に強制される（上限 200 の UI ガード）', () => {
    renderScreen({ runs: 30 })
    const input = screen.getByLabelText('実行回数')
    fireEvent.change(input, { target: { value: '500' } })
    expect(input).toHaveValue(200)
    fireEvent.change(input, { target: { value: '0' } })
    expect(input).toHaveValue(1)
  })

  it('A/B モードで常設文言（統計的検定なし・不確実性併記）を表示し、成功率を使わない', () => {
    renderScreen()
    fireEvent.click(screen.getByRole('button', { name: 'A/B 比較' }))
    // 常設文言は「統計的検定なし」と「不確実性の幅で解釈」を同一要素で述べる
    const caveat = screen.getByText(/統計的検定は行っていません/)
    expect(caveat).toBeInTheDocument()
    expect(caveat.textContent).toMatch(/不確実性の幅/)
    expect(document.body.textContent).not.toContain('成功率')
  })

  it('分布を実行すると統計表・個別 run 一覧が出る（F12）', async () => {
    renderScreen({ size: 5, runs: 2 })
    fireEvent.click(screen.getByRole('button', { name: /分布を実行/ }))
    await screen.findByRole('heading', { name: '分布として集計した結果' })
    // 統計表・ヒストグラム選択・run 一覧に指標ラベルが出る
    expect(screen.getAllByText('平均表出笑い率').length).toBeGreaterThan(0)
    // 個別 run 一覧に runs 件の seed ボタン
    const seedButtons = screen.getAllByRole('button', { name: /を Setup に転送して単発再現/ })
    expect(seedButtons).toHaveLength(2)
  })

  it('個別 run の seed クリックで Setup へ遷移し、その seed が config に転送される', async () => {
    const navigate = vi.fn()
    renderScreen({ size: 5, runs: 2, navigate })
    fireEvent.click(screen.getByRole('button', { name: /分布を実行/ }))
    await screen.findByRole('heading', { name: '分布として集計した結果' })
    const seedButtons = screen.getAllByRole('button', { name: /を Setup に転送して単発再現/ })
    const seedText = seedButtons[0]?.textContent ?? ''
    if (seedButtons[0] !== undefined) fireEvent.click(seedButtons[0])
    expect(navigate).toHaveBeenCalledWith('setup')
    expect(screen.getByTestId('cfg-seed').textContent).toBe(seedText)
  })

  it('結果表示後に条件が変わると「現在の条件と異なる結果です」バナーを出す（F13）', async () => {
    renderScreen({ size: 5, runs: 2 })
    fireEvent.click(screen.getByRole('button', { name: /分布を実行/ }))
    await screen.findByRole('heading', { name: '分布として集計した結果' })
    expect(screen.queryByText(/現在の条件と異なる結果です/)).not.toBeInTheDocument()
    // 観客人数を変える → 条件指紋が変わる
    fireEvent.click(screen.getByText('probe-size+'))
    expect(await screen.findByText(/現在の条件と異なる結果です/)).toBeInTheDocument()
  })

  it('A を固定でき、A=B のとき同一条件、条件変更で相違を示す', () => {
    renderScreen({ size: 5, runs: 2 })
    fireEvent.click(screen.getByRole('button', { name: 'A/B 比較' }))
    expect(screen.getByText('未固定')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '現在の条件を A として固定' }))
    // 固定直後は A=B（同一条件の警告）
    expect(screen.getByText(/現在 A と B は同一条件です/)).toBeInTheDocument()
    // B（現在の設定）を変える → 相違
    fireEvent.click(screen.getByText('probe-size+'))
    expect(screen.getByText(/A と B は異なる条件です/)).toBeInTheDocument()
  })

  it('A/B 比較を実行するとペア差分の表が出る（F13）', async () => {
    renderScreen({ size: 5, runs: 2 })
    fireEvent.click(screen.getByRole('button', { name: 'A/B 比較' }))
    fireEvent.click(screen.getByRole('button', { name: '現在の条件を A として固定' }))
    fireEvent.click(screen.getByRole('button', { name: /A と B を比較/ }))
    expect(await screen.findByText('差分 (B−A)')).toBeInTheDocument()
  })

  it('分布実行後に base seed を変えると stale バナーが出る（F13・seed トリガ）', async () => {
    renderScreen({ size: 5, runs: 2 })
    fireEvent.click(screen.getByRole('button', { name: /分布を実行/ }))
    await screen.findByRole('heading', { name: '分布として集計した結果' })
    fireEvent.change(screen.getByLabelText('base seed'), { target: { value: '777' } })
    expect(await screen.findByText(/現在の条件と異なる結果です/)).toBeInTheDocument()
  })

  it('分布実行後に実行回数を変えると stale バナーが出る（F13・run 数トリガ）', async () => {
    renderScreen({ size: 5, runs: 2 })
    fireEvent.click(screen.getByRole('button', { name: /分布を実行/ }))
    await screen.findByRole('heading', { name: '分布として集計した結果' })
    fireEvent.change(screen.getByLabelText('実行回数'), { target: { value: '4' } })
    expect(await screen.findByText(/現在の条件と異なる結果です/)).toBeInTheDocument()
  })

  it('A/B 比較後に B を変えると比較の stale バナーが出る（F13・A/B）', async () => {
    renderScreen({ size: 5, runs: 2 })
    fireEvent.click(screen.getByRole('button', { name: 'A/B 比較' }))
    fireEvent.click(screen.getByRole('button', { name: '現在の条件を A として固定' }))
    fireEvent.click(screen.getByRole('button', { name: /A と B を比較/ }))
    await screen.findByText('差分 (B−A)')
    expect(screen.queryByText(/現在の条件（B）と異なる比較結果です/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('probe-size+')) // B を変更
    expect(await screen.findByText(/現在の条件（B）と異なる比較結果です/)).toBeInTheDocument()
  })

  it('A≠B の比較では符号付きの非 0 差分が少なくとも 1 つ描画される（F13・符号/粒度）', async () => {
    renderScreen({ size: 5, runs: 3 })
    fireEvent.click(screen.getByRole('button', { name: 'A/B 比較' }))
    fireEvent.click(screen.getByRole('button', { name: '現在の条件を A として固定' }))
    fireEvent.click(screen.getByText('probe-size+')) // B の観客を増やして A≠B にする
    fireEvent.click(screen.getByRole('button', { name: /A と B を比較/ }))
    await screen.findByText('差分 (B−A)')
    const diffs = Array.from(document.querySelectorAll('.mc-diff')).map((e) => e.textContent ?? '')
    expect(diffs.some((t) => /^[+-]/.test(t))).toBe(true)
  })

  it('実行中に中断でき「中断しました（M / N run）」を表示する（進捗/中断 UI）', async () => {
    renderScreen({ size: 40, runs: 8 })
    fireEvent.click(screen.getByRole('button', { name: /分布を実行/ }))
    // 実行開始直後は running=true が同期反映され、進捗バーと中断ボタンが出る
    expect(document.querySelector('progress')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '中断' }))
    // 完了分（1 run）で確定し、中断メッセージが出る
    await screen.findByRole('heading', { name: '分布として集計した結果' })
    expect(screen.getByText(/中断しました（1 \/ 8 run/)).toBeInTheDocument()
  })
})
