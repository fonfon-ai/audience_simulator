import { useState, type ReactElement, type ReactNode } from 'react'
import { useT } from '../i18n/locale'

/**
 * 指標・入力項目の補助説明を出す ⓘ（docs/ui_design.md §0）。
 * クリック / キーボードでトグルする小さなポップオーバー。S9 は最小版で、
 * 完全な「意味 / 計算方法 / 前提 / 解釈上の注意」辞書は後続で拡充する。
 */
export function InfoTip({ label, children }: { label: string; children: ReactNode }): ReactElement {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <span className="info-tip">
      <button
        type="button"
        className="info-tip-button"
        aria-expanded={open}
        aria-label={t.common.infoTipAriaLabel(label)}
        onClick={() => setOpen((prev) => !prev)}
      >
        ⓘ
      </button>
      {open ? (
        <span role="note" className="info-tip-popover">
          {children}
        </span>
      ) : null}
    </span>
  )
}
