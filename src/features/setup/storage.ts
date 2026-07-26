/**
 * SimulationConfig の localStorage スロット保存（docs/product_spec.md F4 / §7、docs/ui_design.md §1）。
 *
 * - 保存先はこのブラウザの localStorage のみ（外部送信なし）。
 * - 容量超過は setItem の例外で検知し、明示エラー + 古いスロット削除の導線を UI 側に返す。
 * - 残容量は正確に取れないため、名目上限（NOMINAL_QUOTA_BYTES）に対する使用量の目安を返す。
 * - テスト用に Storage を注入可能にする（既定は globalThis.localStorage）。
 */
import type { SimulationConfig } from '../../simulation/models/types'
import { activeDict } from '../../i18n/activeLocale'

const PREFIX = 'cas:slot:'

/** localStorage の名目上限（多くのブラウザで約 5MB）。厳密ではなく目安表示に使う。 */
export const NOMINAL_QUOTA_BYTES = 5 * 1024 * 1024

/** 使用する Storage メソッドだけの最小インターフェース（DOM Storage は構造的に適合。テスト注入用）。 */
export interface StorageLike {
  readonly length: number
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
  key(index: number): string | null
}

interface StoredSlot {
  savedAt: string
  config: SimulationConfig
}

export interface SlotInfo {
  name: string
  /** ISO 8601。読めない場合は null */
  savedAt: string | null
  sizeBytes: number
}

export type SaveResult =
  | { ok: true; info: SlotInfo }
  | { ok: false; reason: 'quota' | 'unavailable' | 'error'; message: string }

function getStore(explicit?: StorageLike): StorageLike | null {
  if (explicit !== undefined) return explicit
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage !== undefined) {
      return globalThis.localStorage
    }
  } catch {
    // プライバシーモード等で localStorage アクセス自体が例外を投げることがある
  }
  return null
}

/** UTF-16 前提の概算バイト数（1 文字 = 2 バイト） */
function byteLength(text: string): number {
  return text.length * 2
}

function isQuotaError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false
  const name = (err as { name?: unknown }).name
  const code = (err as { code?: unknown }).code
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22
}

/** 保存済みスロット一覧（name 昇順） */
export function listSlots(store?: StorageLike): SlotInfo[] {
  const s = getStore(store)
  if (s === null) return []
  const slots: SlotInfo[] = []
  for (let i = 0; i < s.length; i += 1) {
    const key = s.key(i)
    if (key === null || !key.startsWith(PREFIX)) continue
    const raw = s.getItem(key) ?? ''
    let savedAt: string | null = null
    try {
      const parsed = JSON.parse(raw) as Partial<StoredSlot>
      savedAt = typeof parsed.savedAt === 'string' ? parsed.savedAt : null
    } catch {
      savedAt = null
    }
    slots.push({ name: key.slice(PREFIX.length), savedAt, sizeBytes: byteLength(key) + byteLength(raw) })
  }
  return slots.sort((a, b) => a.name.localeCompare(b.name))
}

/** cas スロットの使用バイト数合計（目安） */
export function usedBytes(store?: StorageLike): number {
  return listSlots(store).reduce((sum, slot) => sum + slot.sizeBytes, 0)
}

/** スロットへ保存。容量超過時は reason='quota' で失敗を返す（例外は投げない）。 */
export function saveSlot(name: string, config: SimulationConfig, store?: StorageLike): SaveResult {
  const s = getStore(store)
  if (s === null) return { ok: false, reason: 'unavailable', message: activeDict().schemas.storage.unavailable }
  const key = PREFIX + name
  const payload: StoredSlot = { savedAt: new Date().toISOString(), config }
  const raw = JSON.stringify(payload)
  try {
    s.setItem(key, raw)
    return { ok: true, info: { name, savedAt: payload.savedAt, sizeBytes: byteLength(key) + byteLength(raw) } }
  } catch (err) {
    if (isQuotaError(err)) {
      return {
        ok: false,
        reason: 'quota',
        message: activeDict().schemas.storage.quotaExceeded,
      }
    }
    return {
      ok: false,
      reason: 'error',
      message: activeDict().schemas.storage.saveFailed(err instanceof Error ? err.message : String(err)),
    }
  }
}

/**
 * スロットから config 部分を取り出す（生データ。スキーマ検証は呼び出し側で
 * validateSimulationConfig に通す）。存在しない/壊れている場合は undefined。
 */
export function loadSlotRaw(name: string, store?: StorageLike): unknown {
  const s = getStore(store)
  if (s === null) return undefined
  const raw = s.getItem(PREFIX + name)
  if (raw === null) return undefined
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSlot>
    return parsed.config
  } catch {
    return undefined
  }
}

/** スロット削除（存在しなくても no-op） */
export function deleteSlot(name: string, store?: StorageLike): void {
  const s = getStore(store)
  if (s === null) return
  s.removeItem(PREFIX + name)
}
