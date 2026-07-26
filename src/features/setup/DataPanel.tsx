import { useEffect, useState, type ReactElement } from 'react'
import type { ValidationResult } from '../../schemas'
import type { SimulationConfig } from '../../simulation/models/types'
import { useConfigDispatch, useConfigState } from '../../app/store/configStore'
import { useLocale, useT } from '../../i18n/locale'
import { scriptPresetLanguage, scriptPresetsForLocale } from './scriptPresetLocale'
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
  const t = useT()
  const dp = t.setup.dataPanel
  const locale = useLocale()
  const { config } = useConfigState()
  const dispatch = useConfigDispatch()

  // 台本は言語ごとに別コンテンツ（A23）。表示言語に対応する台本だけを候補にする。
  const availablePresets = scriptPresetsForLocale(locale)
  const [presetId, setPresetId] = useState<string>('')
  // 言語を切り替えると候補が入れ替わるため、選択が候補外になったら先頭へ寄せる
  // （state を effect で書き戻さず描画時に解決する。候補が空なら空文字＝読込不可）
  const selectedPresetId = availablePresets.some((p) => p.id === presetId)
    ? presetId
    : (availablePresets[0]?.id ?? '')
  // 実際に読み込まれている台本の言語（セレクタの選択とはずれうる。下の注記を参照）
  const currentScriptLanguage = scriptPresetLanguage({ id: '', name: '', script: config.script })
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
    if (selectedPresetId === '') return
    if (!confirmDanger(dp.confirmLoadPreset)) return
    dispatch({ type: 'loadScriptPreset', presetId: selectedPresetId })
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
    if (!confirmDanger(dp.confirmApplyImport)) return
    dispatch({ type: 'replaceConfig', config: result.data })
  }

  function handleSaveSlot(): void {
    const name = slotName.trim()
    if (name === '') {
      setStorageMessage({ tone: 'error', text: dp.slotNameRequired })
      return
    }
    const exists = slots.some((s) => s.name === name)
    if (exists && !confirmDanger(dp.confirmOverwriteSlot(name))) return
    const result = saveSlot(name, config)
    if (result.ok) {
      setStorageMessage({ tone: 'ok', text: dp.slotSaved(name) })
      refreshSlots()
    } else {
      setStorageMessage({ tone: 'error', text: result.message })
    }
  }

  function handleLoadSlot(name: string): void {
    const raw = loadSlotRaw(name)
    if (raw === undefined) {
      setStorageMessage({ tone: 'error', text: dp.slotLoadFailed(name) })
      return
    }
    const result = validateSimulationConfig(raw)
    if (!result.ok) {
      setSlotResult(result)
      setStorageMessage({
        tone: 'error',
        text: dp.slotValidationFailed(name),
      })
      return
    }
    setSlotResult(null)
    if (!confirmDanger(dp.confirmLoadSlot(name))) return
    dispatch({ type: 'replaceConfig', config: result.data })
    setStorageMessage({ tone: 'ok', text: dp.slotLoaded(name) })
  }

  function handleDeleteSlot(name: string): void {
    if (!confirmDanger(dp.confirmDeleteSlot(name))) return
    deleteSlot(name)
    setStorageMessage({ tone: 'ok', text: dp.slotDeleted(name) })
    refreshSlots()
  }

  const used = usedBytes()
  const usedKb = (used / 1024).toFixed(1)
  const quotaKb = (NOMINAL_QUOTA_BYTES / 1024).toFixed(0)

  return (
    <div className="setup-panel" aria-labelledby="data-panel-heading">
      <h3 id="data-panel-heading">{dp.heading}</h3>

      <section className="data-section">
        <h4>{dp.presetSectionHeading}</h4>
        {availablePresets.length === 0 ? (
          <p className="field-hint" role="note">
            {dp.noPresetsForLocale}
          </p>
        ) : (
          <div className="field-inline">
            <select
              value={selectedPresetId}
              onChange={(e) => setPresetId(e.target.value)}
              aria-label={dp.presetSelectAriaLabel}
            >
              {availablePresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button type="button" className="btn" onClick={handleLoadPreset}>
              {dp.load}
            </button>
          </div>
        )}
        {/*
          言語を切り替えても編集中の台本は作り直さない（編集内容を失わせないため。DV27）。
          その結果セレクタの選択と実際に読み込まれている台本の言語がずれるので、
          「読み込み操作が必要」であることを明示する（P2-4 レビュー M4）。
        */}
        {availablePresets.length > 0 && currentScriptLanguage !== locale ? (
          <p className="field-hint" role="note">
            {dp.otherLanguageScriptLoaded}
          </p>
        ) : null}
      </section>

      <section className="data-section">
        <h4>{dp.exportSectionHeading}</h4>
        <div className="field-inline">
          <button type="button" className="btn" onClick={handleExportDownload}>
            {dp.download}
          </button>
        </div>
        <textarea
          className="json-view"
          readOnly
          rows={5}
          aria-label={dp.currentConfigJsonAriaLabel}
          value={exportConfigJson(config)}
        />
      </section>

      <section className="data-section">
        <h4>{dp.importSectionHeading}</h4>
        <p className="copyright-notice" role="note">
          {dp.copyrightNotice}
        </p>
        <input
          type="file"
          accept="application/json,.json"
          aria-label={dp.fileInputAriaLabel}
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
                      message: dp.fileReadError(err instanceof Error ? err.message : String(err)),
                    },
                  ],
                })
              })
          }}
        />
        <textarea
          className="json-input"
          rows={5}
          placeholder={dp.importPlaceholder}
          aria-label={dp.importTextareaAriaLabel}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
        />
        <div className="field-inline">
          <button type="button" className="btn" onClick={handleValidateImport}>
            {dp.validateOnly}
          </button>
          <button type="button" className="btn btn-primary" onClick={handleApplyImport}>
            {dp.validateAndImport}
          </button>
        </div>
        {importResult !== null ? (
          <ValidationSummary
            errors={importResult.ok ? [] : importResult.errors}
            warnings={importResult.ok ? importResult.warnings : []}
            okLabel={importResult.ok ? dp.importOkLabel : undefined}
          />
        ) : null}
      </section>

      <section className="data-section">
        <h4>{dp.storageSectionHeading}</h4>
        <div className="field-inline">
          <input
            type="text"
            value={slotName}
            placeholder={dp.slotNamePlaceholder}
            aria-label={dp.slotNameAriaLabel}
            onChange={(e) => setSlotName(e.target.value)}
          />
          <button type="button" className="btn btn-primary" onClick={handleSaveSlot}>
            {dp.save}
          </button>
        </div>
        <p className="storage-usage">{dp.storageUsage(usedKb, quotaKb)}</p>
        {storageMessage !== null ? (
          <p
            className={storageMessage.tone === 'error' ? 'field-warning' : 'validation-ok'}
            role={storageMessage.tone === 'error' ? 'alert' : 'status'}
          >
            {storageMessage.text}
          </p>
        ) : null}
        {slots.length === 0 ? (
          <p className="field-hint">{dp.noSlots}</p>
        ) : (
          <ul className="slot-list">
            {slots.map((slot) => (
              <li key={slot.name} className="slot-item">
                <span className="slot-name">{slot.name}</span>
                <span className="slot-meta">{(slot.sizeBytes / 1024).toFixed(1)} KB</span>
                <button type="button" className="btn btn-small" onClick={() => handleLoadSlot(slot.name)}>
                  {dp.load}
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-danger"
                  onClick={() => handleDeleteSlot(slot.name)}
                >
                  {t.setup.scriptEditor.delete}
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
