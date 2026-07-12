import { describe, expect, it } from 'vitest'
import { exportConfigJson, exportFileName, importConfigJson } from '../features/setup/configIo'
import { makeDefaultConfig } from '../features/setup/defaultConfig'

describe('config の JSON import/export', () => {
  it('export → import が往復する（正規化後も等価）', () => {
    const config = makeDefaultConfig()
    const json = exportConfigJson(config)
    const result = importConfigJson(json)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.data.seed).toBe(config.seed)
      expect(result.data.script.id).toBe(config.script.id)
      expect(result.data.audienceSpec.size).toBe(config.audienceSpec.size)
    }
  })

  it('JSON 構文エラーは (root) エラーとして全拒否', () => {
    const result = importConfigJson('{ not valid json')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors[0]?.path).toBe('(root)')
      expect(result.errors[0]?.message).toContain('JSON')
    }
  })

  it('スキーマ違反（範囲外の値）はパス付きで全拒否', () => {
    const config = makeDefaultConfig()
    // featureVector を 0〜1 の範囲外にする
    const broken = structuredClone(config)
    if (broken.script.events[0] !== undefined) {
      broken.script.events[0].featureVector.incongruity = 5
    }
    const result = importConfigJson(JSON.stringify(broken))
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.errors.length).toBeGreaterThan(0)
      expect(result.errors.some((e) => e.path.includes('incongruity'))).toBe(true)
    }
  })

  it('exportFileName は台本 ID と seed を含む', () => {
    const config = makeDefaultConfig()
    const name = exportFileName(config)
    expect(name).toContain('cas-config-')
    expect(name).toContain(`seed${config.seed}`)
    expect(name.endsWith('.json')).toBe(true)
  })
})
