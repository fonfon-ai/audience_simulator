/**
 * SimulationConfig の JSON import/export（docs/product_spec.md F3 / §7、docs/ui_design.md §1）。
 *
 * import は必ず zod スキーマ検証（型・範囲・参照整合性）を通し、失敗はパスと理由を列挙して
 * **全拒否**する（部分 import しない）。成功時は正規化済み config と警告を返す。
 */
import type { SimulationConfig } from '../../simulation/models/types'
import { validateSimulationConfig, type ValidationResult } from '../../schemas'
import { activeDict } from '../../i18n/activeLocale'

/** config を人が読める JSON 文字列へ（2 スペースインデント）。 */
export function exportConfigJson(config: SimulationConfig): string {
  return JSON.stringify(config, null, 2)
}

/** ダウンロード用のファイル名（台本 ID + seed）。 */
export function exportFileName(config: SimulationConfig): string {
  const safeId = config.script.id.replace(/[^a-zA-Z0-9_-]/g, '_')
  return `cas-config-${safeId}-seed${config.seed}.json`
}

/**
 * JSON テキストを SimulationConfig として検証する。
 * JSON 構文エラーも検証エラー（path='(root)'）として全拒否側に載せる。
 */
export function importConfigJson(text: string): ValidationResult<SimulationConfig> {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (err) {
    return {
      ok: false,
      errors: [
        {
          path: '(root)',
          message: activeDict().schemas.configIo.jsonParseError(err instanceof Error ? err.message : String(err)),
        },
      ],
    }
  }
  return validateSimulationConfig(parsed)
}
