import type { ReactElement } from 'react'
import type { SimulationResult } from '../../simulation/models/types'
import {
  eventMetricsCsv,
  resultFileName,
  resultJson,
  segmentMetricsCsv,
} from './resultsExport'

function triggerDownload(fileName: string, text: string, mime: string): void {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return
  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

/** Export（F11、docs/ui_design.md §3）: result JSON / CSV(eventMetrics・segmentMetrics） */
export function ExportPanel({ result }: { result: SimulationResult }): ReactElement {
  return (
    <div className="export-panel">
      <button
        type="button"
        className="btn"
        onClick={() =>
          triggerDownload(resultFileName(result, 'json'), resultJson(result), 'application/json')
        }
      >
        result JSON
      </button>
      <button
        type="button"
        className="btn"
        onClick={() =>
          triggerDownload(resultFileName(result, 'events'), eventMetricsCsv(result), 'text/csv')
        }
      >
        eventMetrics CSV
      </button>
      <button
        type="button"
        className="btn"
        onClick={() =>
          triggerDownload(resultFileName(result, 'segments'), segmentMetricsCsv(result), 'text/csv')
        }
      >
        segmentMetrics CSV
      </button>
    </div>
  )
}
