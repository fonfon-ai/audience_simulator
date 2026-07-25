import type { ReactElement } from 'react'
import type { ValidationIssue } from '../../schemas'
import { useT } from '../../i18n/locale'

/**
 * 検証結果（エラー / 警告）をパスと理由付きで列挙表示する（docs/ui_design.md §1）。
 * エラーは全拒否・実行不可、警告は許容の意味。
 */
export function ValidationSummary({
  errors,
  warnings,
  okLabel,
}: {
  errors: ValidationIssue[]
  warnings: ValidationIssue[]
  okLabel?: string
}): ReactElement | null {
  const t = useT()
  if (errors.length === 0 && warnings.length === 0) {
    return okLabel !== undefined ? (
      <p className="validation-ok" role="status">
        {okLabel}
      </p>
    ) : null
  }
  return (
    <div className="validation-summary">
      {errors.length > 0 ? (
        <div className="validation-block validation-block--error" role="alert">
          <p className="validation-title">{t.setup.validation.errorTitle(errors.length)}</p>
          <ul>
            {errors.map((e) => (
              <li key={`${e.path}|${e.message}`}>
                <code>{e.path}</code>: {e.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {warnings.length > 0 ? (
        <div className="validation-block validation-block--warning" role="note">
          <p className="validation-title">{t.setup.validation.warningTitle(warnings.length)}</p>
          <ul>
            {warnings.map((w) => (
              <li key={`${w.path}|${w.message}`}>
                <code>{w.path}</code>: {w.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
