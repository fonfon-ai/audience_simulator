import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../app/App'
import { SetupScreen } from '../features/setup/SetupScreen'
import { ConfigProvider } from '../app/store/configStore'
import { LocaleProvider } from '../i18n/locale'
import { LOCALE_STORAGE_KEY } from '../i18n/localeStorage'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { AUDIENCE_TYPE_PRESETS } from '../simulation/presets/audiencePresets'
import { REGION_PRESETS } from '../simulation/presets/regionPresets'

function renderSetup() {
  return render(
    <LocaleProvider initialLocale="ja" persist={false}>
      <ConfigProvider initialConfig={makeDefaultConfig()}>
        <SetupScreen />
      </ConfigProvider>
    </LocaleProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  // 素の <App /> を描画するテスト用。App は自前で LocaleProvider を張るため、
  // 保存済み選択で日本語に固定する（jsdom の navigator.language は en）
  localStorage.setItem(LOCALE_STORAGE_KEY, 'ja')
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Setup 画面（F1〜F4）', () => {
  it('3 パネル（実行条件 / 台本エディタ / 保存とデータ）が表示される', () => {
    renderSetup()
    expect(screen.getByRole('heading', { level: 3, name: '実行条件' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '台本エディタ' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '保存とデータ' })).toBeInTheDocument()
  })

  it('観客タイプ・国・会場のプリセットが登録簿の件数どおり選べる', () => {
    renderSetup()
    // 観客は「タイプ」×「国・言語圏」の 2 セレクタ（docs/deviations.md DV38）
    const audienceType = screen.getByRole('combobox', { name: /観客タイプ/ })
    expect(within(audienceType).getAllByRole('option')).toHaveLength(AUDIENCE_TYPE_PRESETS.length)
    const region = screen.getByRole('combobox', { name: /国・言語圏/ })
    // 「未指定（文化を特定しない）」＋ 国 5 種（DV38 段階 4）
    expect(within(region).getAllByRole('option')).toHaveLength(REGION_PRESETS.length + 1)
    const venue = screen.getByRole('combobox', { name: /会場プリセット/ })
    expect(within(venue).getAllByRole('option')).toHaveLength(6)
  })

  it('著作権注意書きが import 付近に常設表示される', () => {
    renderSetup()
    expect(screen.getByText(/著作権のある台本.*無断で入力して公開・共有しないでください/)).toBeInTheDocument()
    expect(screen.getByText(/入力内容は外部送信されません/)).toBeInTheDocument()
  })

  it('イベント追加でテーブル行が増える', () => {
    renderSetup()
    const before = screen.getByText(/^\d+ イベント$/).textContent
    fireEvent.click(screen.getByRole('button', { name: '＋ イベント追加' }))
    const after = screen.getByText(/^\d+ イベント$/).textContent
    const beforeN = Number((before ?? '0').replace(/\D/g, ''))
    const afterN = Number((after ?? '0').replace(/\D/g, ''))
    expect(afterN).toBe(beforeN + 1)
  })

  it('JSON エクスポートに現在の seed が含まれる', () => {
    renderSetup()
    const view = screen.getByLabelText('現在の設定 JSON') as HTMLTextAreaElement
    expect(view.value).toContain('"seed": 12345')
  })

  it('不正な JSON の import は全拒否してエラーを列挙する', () => {
    renderSetup()
    fireEvent.change(screen.getByLabelText('インポートする JSON'), {
      target: { value: '{ broken json' },
    })
    fireEvent.click(screen.getByRole('button', { name: '検証のみ' }))
    expect(screen.getByRole('alert')).toHaveTextContent(/エラー/)
    expect(screen.getByText(/JSON として解析できません/)).toBeInTheDocument()
  })

  it('妥当な JSON を import すると設定が置き換わる（確認ダイアログ経由）', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderSetup()
    const replacement = makeDefaultConfig()
    replacement.seed = 24680
    fireEvent.change(screen.getByLabelText('インポートする JSON'), {
      target: { value: JSON.stringify(replacement) },
    })
    fireEvent.click(screen.getByRole('button', { name: '検証してインポート' }))
    const view = screen.getByLabelText('現在の設定 JSON') as HTMLTextAreaElement
    expect(view.value).toContain('"seed": 24680')
  })

  it('イベント追加後も整合性ルール3エラーが出ない（総尺自動延長・S9レビュー #1）', () => {
    renderSetup()
    fireEvent.click(screen.getByRole('button', { name: '＋ イベント追加' }))
    // 満尺台本にイベントを足しても「…秒を超えています」エラーにならない
    expect(screen.queryByText(/秒を超えています/)).not.toBeInTheDocument()
  })

  it('数値入力（観客人数 / Seed / 総尺）がアクセシブルネームを持つ（S9レビュー #8/#9）', () => {
    renderSetup()
    expect(screen.getByRole('spinbutton', { name: '観客人数' })).toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: 'Seed' })).toBeInTheDocument()
    expect(screen.getByRole('spinbutton', { name: '台本の総尺（秒）' })).toBeInTheDocument()
  })

  it('featureVector スライダーがアクセシブルネームを持つ（S9レビュー #6）', () => {
    renderSetup()
    // FEATURE_LABELS.incongruity='不調和', DELIVERY_LABELS.tempo='テンポ'
    expect(screen.getByRole('slider', { name: '不調和' })).toBeInTheDocument()
    expect(screen.getByRole('slider', { name: 'テンポ' })).toBeInTheDocument()
  })

  it('台本テーブルの行を選択ボタン（キーボード可能）で選べる（S9レビュー #7）', () => {
    renderSetup()
    const selectButtons = screen.getAllByRole('button', { name: /を選択して詳細を編集/ })
    expect(selectButtons.length).toBeGreaterThan(1)
    const second = selectButtons[1]
    expect(second).toBeDefined()
    if (second !== undefined) {
      fireEvent.click(second)
      expect(second).toHaveAttribute('aria-pressed', 'true')
    }
  })

  it('localStorage スロットへ保存 → 一覧に出て、読込・削除できる', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderSetup()
    fireEvent.change(screen.getByLabelText('保存先スロット名'), { target: { value: 'テスト保存' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))
    expect(screen.getByText(/スロット「テスト保存」に保存しました/)).toBeInTheDocument()

    const slotItem = screen.getByText('テスト保存').closest('li') as HTMLElement
    expect(slotItem).not.toBeNull()
    fireEvent.click(within(slotItem).getByRole('button', { name: '読込' }))
    expect(screen.getByText(/スロット「テスト保存」を読み込みました/)).toBeInTheDocument()

    fireEvent.click(within(slotItem).getByRole('button', { name: '削除' }))
    expect(screen.getByText(/スロット「テスト保存」を削除しました/)).toBeInTheDocument()
    expect(screen.queryByText('テスト保存')).not.toBeInTheDocument()
  })
})

describe('App 統合（Setup が既定描画される）', () => {
  it('初期表示で Setup の実行条件パネルが見える', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 3, name: '実行条件' })).toBeInTheDocument()
  })

  // DV31: About は React.lazy なのでチャンク解決を待つ
  it('About タブでプライバシー・ライセンス・限界が表示される', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'About' }))
    expect(await screen.findByRole('heading', { level: 3, name: 'プライバシー' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'ライセンス' })).toBeInTheDocument()
    expect(screen.getByText(/係数は実測データで校正されていない/)).toBeInTheDocument()
    expect(screen.getByText(/入力内容（台本・設定）は外部に送信されません/)).toBeInTheDocument()
  })
})
