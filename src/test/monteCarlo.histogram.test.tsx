import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { McHistogram } from '../features/monteCarlo/McHistogram'
import { MC_METRIC_BY_KEY } from '../features/monteCarlo/monteCarloFormat'
import { LocaleProvider } from '../i18n/locale'

const metric = MC_METRIC_BY_KEY.laughDensity

describe('McHistogram（null / 空標本・単一値の分岐）', () => {
  it('全 null は「有効な標本がありません」を出し SVG を描かない', () => {
    render(
      <LocaleProvider initialLocale="ja" persist={false}>
        <McHistogram values={[null, null, null]} metric={metric} />
      </LocaleProvider>,
    )
    expect(screen.getByText(/有効な標本がありません/)).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('一部 null は有効標本数と除外数を注記して描画する', () => {
    render(
      <LocaleProvider initialLocale="ja" persist={false}>
        <McHistogram values={[0.1, null, 0.2, 0.3, null]} metric={metric} />
      </LocaleProvider>,
    )
    const caption = screen.getByText(/有効 3 標本/)
    expect(caption).toBeInTheDocument()
    expect(caption.textContent).toMatch(/null 2 件を除外/)
    expect(screen.getByRole('img')).toBeInTheDocument()
  })

  it('全同値でも単一ビンで描画する（min===max 分岐でクラッシュしない）', () => {
    render(
      <LocaleProvider initialLocale="ja" persist={false}>
        <McHistogram values={[0.2, 0.2, 0.2]} metric={metric} />
      </LocaleProvider>,
    )
    expect(screen.getByRole('img')).toBeInTheDocument()
  })
})
