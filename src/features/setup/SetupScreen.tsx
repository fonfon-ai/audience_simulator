import type { ReactElement } from 'react'
import { useConfigState } from '../../app/store/configStore'
import { validateSimulationConfig } from '../../schemas'
import { DataPanel } from './DataPanel'
import { RunConditionsPanel } from './RunConditionsPanel'
import { ScriptEditorPanel } from './ScriptEditorPanel'
import { ValidationSummary } from './ValidationSummary'

/**
 * Setup 画面（docs/ui_design.md §1、product_spec F1〜F4）。
 * 3 カラム（狭幅では縦積み）: 実行条件 / 台本エディタ / 保存とデータ。
 * 現在の設定のスキーマ検証を常時表示（エラーがあれば実行不可・import は全拒否）。
 */
export function SetupScreen(): ReactElement {
  const { config } = useConfigState()
  const validation = validateSimulationConfig(config)

  return (
    <section className="screen setup-screen" aria-labelledby="setup-heading">
      <h2 id="setup-heading">Setup</h2>
      <p className="screen-lead">
        台本・観客・会場・人数・seed を設定します。指標名や入力項目の ⓘ で意味を確認できます。
      </p>

      <div className="setup-columns">
        <RunConditionsPanel />
        <ScriptEditorPanel />
        <DataPanel />
      </div>

      <div className="setup-validation" aria-label="現在の設定の検証結果">
        <h3>現在の設定の検証</h3>
        <ValidationSummary
          errors={validation.ok ? [] : validation.errors}
          warnings={validation.ok ? validation.warnings : []}
          okLabel={validation.ok ? '検証 OK（この設定でシミュレーション実行可能）' : undefined}
        />
      </div>
    </section>
  )
}
