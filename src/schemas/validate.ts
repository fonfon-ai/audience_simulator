/**
 * JSON import 用の検証 API（docs/product_spec.md §7、docs/ui_design.md §1）。
 *
 * - 検証失敗はパスと理由を列挙して**全拒否**する（部分 import しない）
 * - 検証成功時は正規化済みデータと警告（エラーにしない指摘）を返す
 *   - 整合性ルール 7: 同一 performer の時間重複 → 警告
 *   - docs/assumptions.md A10: 観客 0 人 → 警告
 */
import { z } from 'zod'
import type { SimulationConfig } from '../simulation/models/types'
import { scriptSchema } from './script'
import { simulationConfigSchema } from './simulationConfig'

// zod のデフォルトエラーメッセージを日本語化（UI 言語は日本語のみ。A15）
z.config(z.locales.ja())

/** 検証エラー・警告の 1 件（path 例: 'events[3].featureVector.surprise'） */
export interface ValidationIssue {
  path: string
  message: string
}

export type ValidationResult<T> =
  | { ok: true; data: T; warnings: ValidationIssue[] }
  | { ok: false; errors: ValidationIssue[] }

/** zod の issue path を 'events[3].featureVector.surprise' 形式へ整形する */
export function formatIssuePath(path: ReadonlyArray<PropertyKey>): string {
  if (path.length === 0) return '(root)'
  return path.reduce<string>((acc, segment) => {
    if (typeof segment === 'number') return `${acc}[${segment}]`
    return acc === '' ? String(segment) : `${acc}.${String(segment)}`
  }, '')
}

function toIssues(error: z.ZodError): ValidationIssue[] {
  return error.issues.map((issue) => ({
    path: formatIssuePath(issue.path),
    message: issue.message,
  }))
}

/** 正規化済み Script の型（scriptSchema の出力 = types.ts の Script と一致） */
export type ValidatedScript = z.infer<typeof scriptSchema>

/**
 * 整合性ルール 7: 同一 performer のイベント時間重複を警告として列挙する。
 * events は (startTime, id) 昇順に正規化済みであることを前提とする。
 */
function collectOverlapWarnings(script: ValidatedScript): ValidationIssue[] {
  const warnings: ValidationIssue[] = []
  const lastEventByPerformer = new Map<string, { id: string; end: number; index: number }>()
  script.events.forEach((event, i) => {
    if (event.performerId === null) return
    const previous = lastEventByPerformer.get(event.performerId)
    if (previous !== undefined && event.startTime < previous.end) {
      warnings.push({
        path: `events[${i}]`,
        message: `performer '${event.performerId}' のイベント '${event.id}' が直前のイベント '${previous.id}' と時間重複しています（許可されますが意図を確認してください）`,
      })
    }
    const end = event.startTime + event.duration
    if (previous === undefined || end > previous.end) {
      lastEventByPerformer.set(event.performerId, { id: event.id, end, index: i })
    }
  })
  return warnings
}

/** 台本 JSON の検証。成功時は (startTime, id) 昇順に正規化済みの Script を返す */
export function validateScript(input: unknown): ValidationResult<ValidatedScript> {
  const parsed = scriptSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, errors: toIssues(parsed.error) }
  }
  return { ok: true, data: parsed.data, warnings: collectOverlapWarnings(parsed.data) }
}

/** 実行設定 JSON の検証 */
export function validateSimulationConfig(input: unknown): ValidationResult<SimulationConfig> {
  const parsed = simulationConfigSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, errors: toIssues(parsed.error) }
  }
  const warnings = collectOverlapWarnings(parsed.data.script).map((warning) => ({
    path: `script.${warning.path}`,
    message: warning.message,
  }))
  if (parsed.data.audienceSpec.size === 0) {
    warnings.push({
      path: 'audienceSpec.size',
      message: '観客 0 人はテスト・デモ用です。集計指標は null / 空になります（A10）',
    })
  }
  return { ok: true, data: parsed.data, warnings }
}
