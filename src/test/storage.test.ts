import { describe, expect, it } from 'vitest'
import {
  deleteSlot,
  listSlots,
  loadSlotRaw,
  saveSlot,
  usedBytes,
  type StorageLike,
} from '../features/setup/storage'
import { makeDefaultConfig } from '../features/setup/defaultConfig'

/** テスト用のインメモリ Storage。quotaBytes を超える setItem で QuotaExceededError を投げる。 */
class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>()
  quotaBytes = Infinity

  get length(): number {
    return this.map.size
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null
  }
  removeItem(key: string): void {
    this.map.delete(key)
  }
  setItem(key: string, value: string): void {
    let total = key.length + value.length
    for (const [k, v] of this.map) {
      if (k !== key) total += k.length + v.length
    }
    if (total * 2 > this.quotaBytes) {
      const err = new Error('quota exceeded') as Error & { name: string }
      err.name = 'QuotaExceededError'
      throw err
    }
    this.map.set(key, value)
  }
}

describe('localStorage スロット管理', () => {
  it('保存 → 一覧 → 読込 が往復する', () => {
    const store = new MemoryStorage()
    const config = makeDefaultConfig()
    const result = saveSlot('slotA', config, store)
    expect(result.ok).toBe(true)

    const slots = listSlots(store)
    expect(slots.map((s) => s.name)).toEqual(['slotA'])
    expect(slots[0]?.savedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)

    const raw = loadSlotRaw('slotA', store)
    expect(raw).toEqual(config)
  })

  it('cas:slot: 接頭辞以外のキーは一覧に出さない', () => {
    const store = new MemoryStorage()
    store.setItem('unrelated', 'x')
    saveSlot('mine', makeDefaultConfig(), store)
    expect(listSlots(store).map((s) => s.name)).toEqual(['mine'])
  })

  it('削除でスロットが消える', () => {
    const store = new MemoryStorage()
    saveSlot('slotA', makeDefaultConfig(), store)
    saveSlot('slotB', makeDefaultConfig(), store)
    deleteSlot('slotA', store)
    expect(listSlots(store).map((s) => s.name)).toEqual(['slotB'])
  })

  it('容量超過時は例外を投げず reason=quota を返す', () => {
    const store = new MemoryStorage()
    store.quotaBytes = 200 // 数百バイトの config は必ず超過する
    const result = saveSlot('big', makeDefaultConfig(), store)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.reason).toBe('quota')
      expect(result.message).toContain('容量上限')
    }
    // 失敗時はスロットが増えていない
    expect(listSlots(store)).toHaveLength(0)
  })

  it('usedBytes は保存量に応じて増える', () => {
    const store = new MemoryStorage()
    expect(usedBytes(store)).toBe(0)
    saveSlot('slotA', makeDefaultConfig(), store)
    expect(usedBytes(store)).toBeGreaterThan(0)
  })

  it('存在しないスロットの読込は undefined', () => {
    const store = new MemoryStorage()
    expect(loadSlotRaw('missing', store)).toBeUndefined()
  })

  it('壊れた JSON のスロットは loadSlotRaw=undefined・listSlots の savedAt=null（S9レビュー #13）', () => {
    const store = new MemoryStorage()
    store.setItem('cas:slot:broken', '{ これは JSON ではない')
    expect(loadSlotRaw('broken', store)).toBeUndefined()
    const slot = listSlots(store).find((s) => s.name === 'broken')
    expect(slot).toBeDefined()
    expect(slot?.savedAt).toBeNull()
  })
})
