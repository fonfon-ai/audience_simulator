import { useEffect, useState, type ReactElement } from 'react'
import type { ValidationResult } from '../../schemas'
import type { SimulationConfig } from '../../simulation/models/types'
import { SCRIPT_PRESETS } from '../../simulation/presets/scriptPresets'
import { useConfigDispatch, useConfigState } from '../../app/store/configStore'
import { exportConfigJson, exportFileName, importConfigJson } from './configIo'
import {
  NOMINAL_QUOTA_BYTES,
  deleteSlot,
  listSlots,
  loadSlotRaw,
  saveSlot,
  usedBytes,
  type SlotInfo,
} from './storage'
import { ValidationSummary } from './ValidationSummary'
import { validateSimulationConfig } from '../../schemas'

const COPYRIGHT_NOTICE =
  '著作権のある台本（実在芸人のネタ・TV 番組の台詞等）を無断で入力して公開・共有しないでください。入力内容は外部送信されません（保存先はこのブラウザの localStorage のみ）。'

function confirmDanger(message: string): boolean {
  if (typeof window === 'undefined' || typeof window.confirm !== 'function') return true
  return window.confirm(message)
}

function triggerDownload(fileName: string, text: string): void {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

/** Setup 右カラム: 保存とデータ（プリセット読込 / JSON I/O / スロット / 著作権注意） */
export function DataPanel(): ReactElement {
  const { config } = useConfigState()
  const dispatch = useConfigDispatch()

  const [presetId, setPresetId] = useState<string>(SCRIPT_PRESETS[0]?.id ?? '')
  const [importText, setImportText] = useState('')
  const [importResult, setImportResult] = useState<ValidationResult<SimulationConfig> | null>(null)
  const [slotName, setSlotName] = useState('')
  const [slots, setSlots] = useState<SlotInfo[]>([])
  const [slotResult, setSlotResult] = useState<ValidationResult<SimulationConfig> | null>(null)
  const [storageMessage, setStorageMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(
    null,
  )

  function refreshSlots(): void {
    setSlots(listSlots())
  }
  useEffect(refreshSlots, [])

  function handleLoadPreset(): void {
    if (presetId === '') return
    if (!confirmDanger('現在の台本を破棄してプリセットを読み込みます。よろしいですか？')) return
    dispatch({ type: 'loadScriptPreset', presetId })
  }

  function handleExportDownload(): void {
    triggerDownload(exportFileName(config), exportConfigJson(config))
  }

  function handleValidateImport(): void {
    setImportResult(importConfigJson(importText))
  }

  function handleApplyImport(): void {
    const result = importConfigJson(importText)
    setImportResult(result)
    if (!result.ok) return
    if (!confirmDanger('現在の設定を破棄して import 内容で上書きします。よろしいですか？')) return
    dispatch({ type: 'replaceConfig', config: result.data })
  }

  function handleSaveSlot(): void {
    const name = slotName.trim()
    if (name === '') {
      setStorageMessage({ tone: 'error', text: 'スロット名を入力してください' })
      return
    }
    const exists = slots.some((s) => s.name === name)
    if (exists && !confirmDanger(`スロット「${name}」を上書きします。よろしいですか？`)) return
    const result = saveSlot(name, config)
    if (result.ok) {
      setStorageMessage({ tone: 'ok', text: `スロット「${name}」に保存しました` })
      refreshSlots()
    } else {
      setStorageMessage({ tone: 'error', text: result.message })
    }
  }

  function handleLoadSlot(name: string): void {
    const raw = loadSlotRaw(name)
    if (raw === undefined) {
      setStorageMessage({ tone: 'error', text: `スロット「${name}」を読み込めませんでした` })
      return
    }
    const result = validateSimulationConfig(raw)
    if (!result.ok) {
      setSlotResult(result)
      setStorageMessage({
        tone: 'error',
        text: `スロット「${name}」の内容が検証に失敗しました（このスロット欄の下に詳細を表示）`,
      })
      return
    }
    setSlotResult(null)
    if (!confirmDanger(`現在の設定を破棄してスロット「${name}」を読み込みます。よろしいですか？`)) return
    dispatch({ type: 'replaceConfig', config: result.data })
    setStorageMessage({ tone: 'ok', text: `スロット「${name}」を読み込みました` })
  }

  function handleDeleteSlot(name: string): void {
    if (!confirmDanger(`スロット「${name}」を削除します。よろしいですか？`)) return
    deleteSlot(name)
    setStorageMessage({ tone: 'ok', text: `スロット「${name}」を削除しました` })
    refreshSlots()
  }

  const used = usedBytes()
  const usedKb = (used / 1024).toFixed(1)
  const quotaKb = (NOMINAL_QUOTA_BYTES / 1024).toFixed(0)

  return (
    <div className="setup-panel" aria-labelledby="data-panel-heading">
      <h3 id="data-panel-heading">保存とデータ</h3>

      <section className="data-section">
        <h4>台本プリセット読込</h4>
        <div className="field-inline">
          <select value={presetId} onChange={(e) => setPresetId(e.target.value)} aria-label="台本プリセット">
            {SCRIPT_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn" onClick={handleLoadPreset}>
            読込
          </button>
        </div>
      </section>

      <section className="data-section">
        <h4>JSON エクスポート</h4>
        <div className="field-inline">
          <button type="button" className="btn" onClick={handleExportDownload}>
            ダウンロード
          </button>
        </div>
        <textarea
          className="json-view"
          readOnly
          rows={5}
          aria-label="現在の設定 JSON"
          value={exportConfigJson(config)}
        />
      </section>

      <section className="data-section">
        <h4>JSON インポート</h4>
        <p className="copyright-notice" role="note">
          {COPYRIGHT_NOTICE}
        </p>
        <input
          type="file"
          accept="application/json,.json"
          aria-label="JSON ファイルを選択"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file === undefined) return
            void file
              .text()
              .then((text) => {
                setImportText(text)
                setImportResult(importConfigJson(text))
              })
              .catch((err: unknown) => {
                setImportResult({
                  ok: false,
                  errors: [
                    {
                      path: '(file)',
                      message: `ファイルを読み取れませんでした: ${err instanceof Error ? err.message : String(err)}`,
                    },
                  ],
                })
              })
          }}
        />
        <textarea
          className="json-input"
          rows={5}
          placeholder="ここに設定 JSON を貼り付け"
          aria-label="インポートする JSON"
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
        />
        <div className="field-inline">
          <button type="button" className="btn" onClick={handleValidateImport}>
            検証のみ
          </button>
          <button type="button" className="btn btn-primary" onClick={handleApplyImport}>
            検証してインポート
          </button>
        </div>
        {importResult !== null ? (
          <ValidationSummary
            errors={importResult.ok ? [] : importResult.errors}
            warnings={importResult.ok ? importResult.warnings : []}
            okLabel={importResult.ok ? '検証 OK（インポート可能）' : undefined}
          />
        ) : null}
      </section>

      <section className="data-section">
        <h4>localStorage スロット</h4>
        <div className="field-inline">
          <input
            type="text"
            value={slotName}
            placeholder="スロット名"
            aria-label="保存先スロット名"
            onChange={(e) => setSlotName(e.target.value)}
          />
          <button type="button" className="btn btn-primary" onClick={handleSaveSlot}>
            保存
          </button>
        </div>
        <p className="storage-usage">
          使用量の目安: {usedKb} KB / 約 {quotaKb} KB（名目上限。超過時は保存に失敗します）
        </p>
        {storageMessage !== null ? (
          <p
            className={storageMessage.tone === 'error' ? 'field-warning' : 'validation-ok'}
            role={storageMessage.tone === 'error' ? 'alert' : 'status'}
          >
            {storageMessage.text}
          </p>
        ) : null}
        {slots.length === 0 ? (
          <p className="field-hint">保存済みスロットはありません。</p>
        ) : (
          <ul className="slot-list">
            {slots.map((slot) => (
              <li key={slot.name} className="slot-item">
                <span className="slot-name">{slot.name}</span>
                <span className="slot-meta">{(slot.sizeBytes / 1024).toFixed(1)} KB</span>
                <button type="button" className="btn btn-small" onClick={() => handleLoadSlot(slot.name)}>
                  読込
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-danger"
                  onClick={() => handleDeleteSlot(slot.name)}
                >
                  削除
                </button>
              </li>
            ))}
          </ul>
        )}
        {slotResult !== null && !slotResult.ok ? (
          <ValidationSummary errors={slotResult.errors} warnings={[]} />
        ) : null}
      </section>
    </div>
  )
}
