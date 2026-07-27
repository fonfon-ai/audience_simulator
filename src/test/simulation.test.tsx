import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ConfigProvider } from '../app/store/configStore'
import { SimulationScreen } from '../features/simulation/SimulationScreen'
import { VenueView } from '../features/simulation/VenueView'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { buildPlaybackModelFromConfig, classifyReaction, frameAt } from '../simulation/playback'
import { LocaleProvider } from '../i18n/locale'

/**
 * DV25 段階 1 で再生モデルの構築が非同期になったため（Worker 経由。jsdom では
 * 同期フォールバックだが Promise で受けるので状態遷移は非同期）、
 * ヘルパー側でモデル到着（＝コントロールバーの描画）まで待つ。
 */
async function renderSim(size = 20) {
  const config = makeDefaultConfig()
  config.audienceSpec.size = size
  const rendered = render(
    <LocaleProvider initialLocale="ja" persist={false}>
      <ConfigProvider initialConfig={config}>
        <SimulationScreen />
      </ConfigProvider>
    </LocaleProvider>,
  )
  await screen.findByRole('button', { name: /Start/ })
  return rendered
}

describe('Simulation 画面（F5〜F9）', () => {
  it('コントロールバー（Start/Step/Reset・速度）が表示される', async () => {
    await renderSim()
    expect(screen.getByRole('button', { name: /Start/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Step/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Reset/ })).toBeInTheDocument()
    for (const s of ['0.5x', '1x', '2x', '4x']) {
      expect(screen.getByRole('button', { name: s })).toBeInTheDocument()
    }
  })

  it('会場ビュー・時系列・イベントログ・インスペクターが揃う（F6〜F9）', async () => {
    await renderSim()
    expect(screen.getByRole('group', { name: /会場の座席ビュー/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '時系列' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '会場の笑い量の時系列' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'イベントログ' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '観客インスペクター' })).toBeInTheDocument()
  })

  it('表示切替トグル（理解できない/不快/注意逸れ）がある（F6・a11y 冗長表示）', async () => {
    await renderSim()
    expect(screen.getByRole('checkbox', { name: /理解できなかった観客/ })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /不快反応/ })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /注意逸れ/ })).toBeInTheDocument()
  })

  it('Step で時刻が進み、Reset で 00:00 に戻る（F5）', async () => {
    await renderSim()
    const stepBtn = screen.getByRole('button', { name: /Step/ })
    for (let i = 0; i < 4; i++) fireEvent.click(stepBtn) // 4 tick = 1 秒
    expect(screen.getByText(/^00:01 \//)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }))
    expect(screen.getByText(/^00:00 \//)).toBeInTheDocument()
  })

  it('座席クリックでインスペクターに観客が表示される（F9）', async () => {
    await renderSim()
    // 選択前はヒント
    expect(screen.getByText(/座席をクリック/)).toBeInTheDocument()
    const seats = screen.getAllByRole('button', { name: /座席.*選択/ })
    expect(seats.length).toBeGreaterThan(0)
    const firstSeat = seats[0]
    if (firstSeat !== undefined) fireEvent.click(firstSeat)
    // 選択後は traits 要約と state 各値バーが出る（F9・S10レビュー #9）
    expect(screen.getByRole('heading', { level: 4, name: 'traits 要約' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 4, name: 'state 各値（最終状態）' })).toBeInTheDocument()
    expect(screen.queryByText(/座席をクリック/)).not.toBeInTheDocument()
  })

  it('イベントログのフィルタが適用され、全てで戻る（F8）', async () => {
    await renderSim()
    const logPanel = screen
      .getByRole('heading', { level: 3, name: 'イベントログ' })
      .closest('.event-log') as HTMLElement
    const allCount = within(logPanel).getAllByRole('listitem').length
    expect(allCount).toBeGreaterThan(0)

    // '笑い発生' で絞る → 件数は全件以下（フィルタが実際に適用される）
    fireEvent.click(within(logPanel).getByRole('button', { name: '笑い発生' }))
    expect(within(logPanel).getByRole('button', { name: '笑い発生' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(logPanel).queryAllByRole('listitem').length).toBeLessThanOrEqual(allCount)

    // '全て' に戻すと件数が戻る
    fireEvent.click(within(logPanel).getByRole('button', { name: '全て' }))
    expect(within(logPanel).getAllByRole('listitem').length).toBe(allCount)
  })
})

describe('VenueView: トグルのマーカー描画（F6 冗長表示・S10レビュー #19）', () => {
  const MARKER: Record<'notUnderstood' | 'offended' | 'notAttending', string> = {
    notUnderstood: '？',
    offended: '▲',
    notAttending: '×',
  }

  it('反応クラスに一致するトグル ON でマーカーが描画される', () => {
    const config = makeDefaultConfig()
    config.audienceSpec.size = 40
    const res = buildPlaybackModelFromConfig(config)
    const model = res.model
    if (model === undefined) throw new Error('build failed')

    // notUnderstood / offended / notAttending のいずれかが現れる (event, class) を探す
    let found: { tick: number; cls: 'notUnderstood' | 'offended' | 'notAttending' } | null = null
    for (const ev of model.events) {
      const byAgent = model.reactionsByEvent.get(ev.id)
      if (byAgent === undefined) continue
      for (const r of byAgent.values()) {
        const c = classifyReaction(r)
        if (c === 'notUnderstood' || c === 'offended' || c === 'notAttending') {
          found = { tick: Math.round(ev.startTime / model.tickSeconds), cls: c }
          break
        }
      }
      if (found !== null) break
    }
    if (found === null) throw new Error('前提: 非表出クラスの観客が少なくとも1人いる')

    const toggles = {
      showNotUnderstood: found.cls === 'notUnderstood',
      showOffended: found.cls === 'offended',
      showNotAttending: found.cls === 'notAttending',
    }
    render(
      <LocaleProvider initialLocale="ja" persist={false}>
        <VenueView
          model={model}
          frame={frameAt(model, found.tick)}
          fullPrecision={false}
          toggles={toggles}
          selectedId={null}
          onSelect={() => {}}
        />
      </LocaleProvider>,
    )
    expect(screen.getAllByText(MARKER[found.cls]).length).toBeGreaterThan(0)
  })
})

describe('Simulation: 設定エラー時', () => {
  it('検証エラーのある設定では実行不可メッセージを出す', () => {
    const config = makeDefaultConfig()
    // 台本総尺を 0 未満に相当する不正化: 末尾イベントが総尺を超えるようにする
    config.script.durationSeconds = 1
    render(
      <LocaleProvider initialLocale="ja" persist={false}>
        <ConfigProvider initialConfig={config}>
          <SimulationScreen />
        </ConfigProvider>
      </LocaleProvider>,
    )
    expect(screen.getByText(/設定にエラーがあるため実行できません/)).toBeInTheDocument()
  })
})
