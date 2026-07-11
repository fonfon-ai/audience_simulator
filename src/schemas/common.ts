/**
 * スキーマ共通プリミティブ（docs/domain_model.md §0 / §7）。
 * zod スキーマは JSON import の検証に使い、TS 型（simulation/models/types.ts）との
 * 一致は src/test/schemas.test.ts の型レベルテストで担保する。
 */
import { z } from 'zod'

/**
 * 0〜1 の正規化値（整合性ルール 4）。
 * 範囲外はエラーとし、丸め・クランプはしない（不変条件 I1）。
 * zod 4 の z.number() は NaN / ±Infinity を拒否する。
 */
export const unitInterval = z.number().min(0).max(1)

/**
 * 空でない ID 文字列（docs/domain_model.md §0: `scr_` / `evt_` / `agt_` 等）。
 * 長さ上限は巨大ファイル対策の仮置き（validation_plan §2「巨大ファイル」。
 * name / text 等の上限と同じ趣旨で、ID にも一貫して掛ける）。
 */
export const idString = z.string().min(1).max(64)
