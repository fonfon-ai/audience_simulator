import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ConfigProvider } from '../app/store/configStore'
import { ResultsScreen } from '../features/results/ResultsScreen'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { MODEL_VERSION } from '../simulation/models/coefficients'
import { LocaleProvider } from '../i18n/locale'

/** DV25 段階 1: モデル構築が非同期になったため、到着まで待つ（simulation.test.tsx と同様） */
async function renderResults(size = 30) {
  const config = makeDefaultConfig()
  config.audienceSpec.size = size
  const rendered = render(
    <LocaleProvider initialLocale="ja" persist={false}>
      <ConfigProvider initialConfig={config}>
        <ResultsScreen />
      </ConfigProvider>
    </LocaleProvider>,
  )
  await screen.findByRole('heading', { level: 3, name: 'エクスポート' })
  return rendered
}

describe('Results 画面（F10/F11）', () => {
  it('実行条件ヘッダ（台本 / seed / modelVersion）を表示する', async () => {
    await renderResults()
    expect(screen.getByText('留守番のプロ')).toBeInTheDocument()
    expect(screen.getByText('12345')).toBeInTheDocument() // 既定 seed
    expect(screen.getByText(MODEL_VERSION)).toBeInTheDocument()
  })

  it('§3 の各セクションが揃う', async () => {
    await renderResults()
    for (const name of [
      'エクスポート',
      '笑い量の時系列（中だるみ網掛け）',
      '台本構成指標',
      'イベント別反応（行クリックで理由内訳を絞り込み）',
      '理解率と表出笑い率の差',
      '観客層別の比較',
      '笑わなかった理由の内訳',
    ]) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument()
    }
  })

  it('JSON / CSV エクスポートボタンがある（F11）', async () => {
    await renderResults()
    expect(screen.getByRole('button', { name: 'result JSON' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'eventMetrics CSV' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'segmentMetrics CSV' })).toBeInTheDocument()
  })

  it('台本構成指標カードが値を表示する', async () => {
    await renderResults()
    // つかみ / 笑い密度 / 最大ピーク などのラベルが出る
    expect(screen.getByText(/つかみ/)).toBeInTheDocument()
    expect(screen.getByText(/笑い密度/)).toBeInTheDocument()
    expect(screen.getByText(/最大ピーク/)).toBeInTheDocument()
  })

  it('イベント別反応表の行を選ぶと理由内訳がそのイベントに絞られる（F10）', async () => {
    await renderResults()
    // 初期は「公演全体の内訳」
    expect(screen.getByText(/公演全体の内訳/)).toBeInTheDocument()
    const eventsHeading = screen.getByRole('heading', {
      level: 3,
      name: 'イベント別反応（行クリックで理由内訳を絞り込み）',
    })
    const block = eventsHeading.closest('.results-block') as HTMLElement
    // 行選択ボタンは aria-pressed 持ち（ⓘ は aria-expanded なので除外）
    const rowButtons = within(block)
      .getAllByRole('button')
      .filter((b) => b.hasAttribute('aria-pressed'))
    const firstRowBtn = rowButtons[0]
    expect(firstRowBtn).toBeDefined()
    if (firstRowBtn !== undefined) fireEvent.click(firstRowBtn)
    // 選択イベントの内訳に切り替わる
    expect(screen.getByText(/選択イベント/)).toBeInTheDocument()
  })

  it('観客層別の軸を切り替えられる', async () => {
    await renderResults()
    const segHeading = screen.getByRole('heading', { level: 3, name: '観客層別の比較' })
    const block = segHeading.closest('.results-block') as HTMLElement
    // 年齢帯・性別など複数軸のボタンがある
    const genderBtn = within(block).getByRole('button', { name: '性別' })
    fireEvent.click(genderBtn)
    expect(genderBtn).toHaveAttribute('aria-pressed', 'true')
  })

  it('指標 ⓘ が 4 項目（意味/計算方法/前提/注意）を表示する（S11 完了条件）', async () => {
    await renderResults()
    // 台本構成指標カードの最初の ⓘ を開く
    const infoButtons = screen.getAllByRole('button', { name: /の説明$/ })
    expect(infoButtons.length).toBeGreaterThan(0)
    const first = infoButtons[0]
    if (first !== undefined) fireEvent.click(first)
    const note = screen.getAllByRole('note')[0]
    expect(note).toBeDefined()
    if (note !== undefined) {
      expect(within(note).getByText('意味')).toBeInTheDocument()
      expect(within(note).getByText('計算方法')).toBeInTheDocument()
      expect(within(note).getByText('前提')).toBeInTheDocument()
      expect(within(note).getByText('注意')).toBeInTheDocument()
    }
  })

  it('観客 0 人でも Results が破綻せず、観客層別が空メッセージを出す（A10）', async () => {
    await renderResults(0)
    expect(screen.getByRole('heading', { level: 2, name: 'Results' })).toBeInTheDocument()
    expect(screen.getByText(/観客 0 人のため観客層別データはありません/)).toBeInTheDocument()
  })

  it('設定エラー時は計算不可メッセージを出す', () => {
    const config = makeDefaultConfig()
    config.script.durationSeconds = 1 // 末尾イベントが総尺超過 → 検証エラー
    render(
      <LocaleProvider initialLocale="ja" persist={false}>
        <ConfigProvider initialConfig={config}>
          <ResultsScreen />
        </ConfigProvider>
      </LocaleProvider>,
    )
    expect(screen.getByText(/設定にエラーがあるため結果を計算できません/)).toBeInTheDocument()
  })
})
