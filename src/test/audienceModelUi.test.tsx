import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ConfigProvider } from '../app/store/configStore'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { RunConditionsPanel } from '../features/setup/RunConditionsPanel'
import { ResultsScreen } from '../features/results/ResultsScreen'
import { LocaleProvider } from '../i18n/locale'
import { withAudienceModel } from '../simulation/crowd/audienceModel'

describe('観客モデルの画面（1.0.0、DV46）', () => {
  it('実行条件で 5 つから選べ（1.2.0 で M-1 の係数の 8 段階を追加）、型ごとの説明と注意が出る', () => {
    render(
      <LocaleProvider initialLocale="ja" persist={false}>
        <ConfigProvider initialConfig={makeDefaultConfig('ja')}>
          <RunConditionsPanel />
        </ConfigProvider>
      </LocaleProvider>,
    )
    const select = screen.getByRole('combobox', { name: '観客モデル' })
    expect(within(select).getAllByRole('option')).toHaveLength(5)
    expect(screen.getByText(/一人ずつ注意・知覚・理解/)).toBeInTheDocument()
    expect(screen.queryByText(/1 回ごとの結果は大きくばらつきます/)).not.toBeInTheDocument()

    fireEvent.change(select, { target: { value: 'claude' } })
    expect(screen.getByText(/AUC 0.73/)).toBeInTheDocument()
    // 既定の台本には Claude の採点が無いので、注意が出る
    expect(screen.getByText(/Claude の採点が 0 \//)).toBeInTheDocument()
    expect(screen.getByText(/1 回ごとの結果は大きくばらつきます/)).toBeInTheDocument()

    fireEvent.change(select, { target: { value: 'marks' } })
    expect(screen.queryByText(/Claude の採点が 0 \//)).not.toBeInTheDocument()
  })

  it('結果画面のイベント表に、群衆モデルのときだけ「笑いの見込み」列が出る', async () => {
    const base = makeDefaultConfig('ja')
    const { unmount } = render(
      <LocaleProvider initialLocale="ja" persist={false}>
        <ConfigProvider initialConfig={base}>
          <ResultsScreen />
        </ConfigProvider>
      </LocaleProvider>,
    )
    expect(await screen.findByRole('columnheader', { name: /イベント/ })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: /笑いの見込み/ })).not.toBeInTheDocument()
    unmount()

    const crowdConfig = { ...base }
    const override = withAudienceModel(undefined, 'text')
    if (override !== undefined) crowdConfig.coefficientsOverride = override
    render(
      <LocaleProvider initialLocale="ja" persist={false}>
        <ConfigProvider initialConfig={crowdConfig}>
          <ResultsScreen />
        </ConfigProvider>
      </LocaleProvider>,
    )
    expect(await screen.findByRole('columnheader', { name: /笑いの見込み/ })).toBeInTheDocument()
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows.length).toBeGreaterThan(0)
    // 見込みは 0.0〜100.0% の小数 1 桁で出る
    const cell = within(rows[0] as HTMLElement).getAllByRole('cell')[1]
    expect(cell?.textContent).toMatch(/^\d{1,3}\.\d%$/)
  })
})
