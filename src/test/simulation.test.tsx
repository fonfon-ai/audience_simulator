import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ConfigProvider } from '../app/store/configStore'
import { SimulationScreen } from '../features/simulation/SimulationScreen'
import { makeDefaultConfig } from '../features/setup/defaultConfig'

function renderSim(size = 20) {
  const config = makeDefaultConfig()
  config.audienceSpec.size = size
  return render(
    <ConfigProvider initialConfig={config}>
      <SimulationScreen />
    </ConfigProvider>,
  )
}

describe('Simulation 画面（F5〜F9）', () => {
  it('コントロールバー（Start/Step/Reset・速度）が表示される', () => {
    renderSim()
    expect(screen.getByRole('button', { name: /Start/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Step/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reset/ })).toBeInTheDocument()
    for (const s of ['0.5x', '1x', '2x', '4x']) {
      expect(screen.getByRole('button', { name: s })).toBeInTheDocument()
    }
  })

  it('会場ビュー・時系列・イベントログ・インスペクターが揃う（F6〜F9）', () => {
    renderSim()
    expect(screen.getByRole('img', { name: /会場の座席ビュー/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '時系列' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '会場の笑い量の時系列' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'イベントログ' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '観客インスペクター' })).toBeInTheDocument()
  })

  it('表示切替トグル（理解できない/不快/注意逸れ）がある（F6・a11y 冗長表示）', () => {
    renderSim()
    expect(screen.getByRole('checkbox', { name: /理解できなかった観客/ })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /不快反応/ })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /注意逸れ/ })).toBeInTheDocument()
  })

  it('Step で時刻が進み、Reset で 00:00 に戻る（F5）', () => {
    renderSim()
    const stepBtn = screen.getByRole('button', { name: /Step/ })
    for (let i = 0; i < 4; i++) fireEvent.click(stepBtn) // 4 tick = 1 秒
    expect(screen.getByText(/^00:01 \//)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }))
    expect(screen.getByText(/^00:00 \//)).toBeInTheDocument()
  })

  it('座席クリックでインスペクターに観客が表示される（F9）', () => {
    renderSim()
    // 選択前はヒント
    expect(screen.getByText(/座席をクリック/)).toBeInTheDocument()
    const seats = screen.getAllByRole('button', { name: /座席.*を選択/ })
    expect(seats.length).toBeGreaterThan(0)
    const firstSeat = seats[0]
    if (firstSeat !== undefined) fireEvent.click(firstSeat)
    // 選択後は traits 要約が出る
    expect(screen.getByRole('heading', { level: 4, name: 'traits 要約' })).toBeInTheDocument()
    expect(screen.queryByText(/座席をクリック/)).not.toBeInTheDocument()
  })

  it('イベントログのフィルタボタンが機能する（F8）', () => {
    renderSim()
    const logHeading = screen.getByRole('heading', { level: 3, name: 'イベントログ' })
    const logPanel = logHeading.closest('.event-log') as HTMLElement
    expect(logPanel).not.toBeNull()
    // 全て表示ではイベントが 1 件以上
    expect(within(logPanel).getAllByRole('listitem').length).toBeGreaterThan(0)
    // フィルタボタン一式
    for (const label of ['全て', '笑い発生', '理解低下', '不快', '演者状態変化']) {
      expect(within(logPanel).getByRole('button', { name: label })).toBeInTheDocument()
    }
  })
})

describe('Simulation: 設定エラー時', () => {
  it('検証エラーのある設定では実行不可メッセージを出す', () => {
    const config = makeDefaultConfig()
    // 台本総尺を 0 未満に相当する不正化: 末尾イベントが総尺を超えるようにする
    config.script.durationSeconds = 1
    render(
      <ConfigProvider initialConfig={config}>
        <SimulationScreen />
      </ConfigProvider>,
    )
    expect(screen.getByText(/設定にエラーがあるため実行できません/)).toBeInTheDocument()
  })
})
