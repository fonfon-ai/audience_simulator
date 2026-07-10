import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { describe, expect, it } from 'vitest'

/**
 * src/simulation 配下で Math.random を直接使用していないことの機械検査
 * （docs/product_spec.md 設計原則 4、docs/simulation_model.md §2）。
 *
 * oxlint の no-restricted-properties（.oxlintrc.json）と二重に担保する。
 * コメント・文字列リテラルも含めて一切の出現を禁止する（回避パターンの
 * 見逃しより誤検出の方が安全側のため）。
 */

// Vitest は vite.config.ts のあるプロジェクトルートを cwd として実行する
const SIMULATION_DIR = join(process.cwd(), 'src', 'simulation')
const FORBIDDEN_PATTERN = /Math\s*\.\s*random/

function collectSourceFiles(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath))
    } else if (/\.(ts|tsx|js|jsx|mts|cts)$/.test(entry.name)) {
      files.push(fullPath)
    }
  }
  return files
}

describe('src/simulation の Math.random 禁止', () => {
  it('simulation 配下に検査対象ファイルが存在する（検査の空振り防止）', () => {
    expect(collectSourceFiles(SIMULATION_DIR).length).toBeGreaterThan(0)
  })

  it('simulation 配下のどのソースにも Math.random が出現しない', () => {
    const violations = collectSourceFiles(SIMULATION_DIR).filter((file) =>
      FORBIDDEN_PATTERN.test(readFileSync(file, 'utf-8')),
    )
    expect(violations, `Math.random が使用されています: ${violations.join(', ')}`).toEqual([])
  })
})
