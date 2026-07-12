import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../app/App'
import { SetupScreen } from '../features/setup/SetupScreen'
import { ConfigProvider } from '../app/store/configStore'
import { makeDefaultConfig } from '../features/setup/defaultConfig'

function renderSetup() {
  return render(
    <ConfigProvider initialConfig={makeDefaultConfig()}>
      <SetupScreen />
    </ConfigProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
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

  it('観客プリセット 8 種・会場プリセット 6 種が選べる', () => {
    renderSetup()
    const audience = screen.getByRole('combobox', { name: /観客プリセット/ })
    expect(within(audience).getAllByRole('option')).toHaveLength(8)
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

  it('About タブでプライバシー・ライセンス・限界が表示される', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'About' }))
    expect(screen.getByRole('heading', { level: 3, name: 'プライバシー' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'ライセンス' })).toBeInTheDocument()
    expect(screen.getByText(/係数は実測データで校正されていない/)).toBeInTheDocument()
    expect(screen.getByText(/入力内容（台本・設定）は外部に送信されません/)).toBeInTheDocument()
  })
})
