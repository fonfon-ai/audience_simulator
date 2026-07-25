/**
 * 対応言語一覧と辞書レジストリ（docs/ui_design.md §6）。
 * 'en' を追加する手順は docs/i18n.md を参照。
 */
import { ja } from './ja'

/** 対応言語コード。現状は 'ja' のみ（A15/A23、Phase 3 で 'en' 追加予定） */
export type Locale = 'ja'

/** 辞書ツリーの型（ja.ts の形が正。将来の en.ts もこの形に合わせる） */
export type Dictionary = typeof ja

export const dictionaries: Record<Locale, Dictionary> = { ja }
