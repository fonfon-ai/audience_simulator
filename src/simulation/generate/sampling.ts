/**
 * プリセット分布からのサンプリング（implementation_plan.md S4）。
 * すべて seed 付き RNG（../rng/rng）経由で行い、組み込み乱数は使用しない。
 */
import { clamp } from '../../utils/math'
import type { NumericDistribution } from '../models/types'
import type { Rng } from '../rng/rng'

/**
 * 正規分布からのサンプル（Box-Muller 法）。
 *
 * - 常に一様乱数をちょうど 2 つ消費する（sd=0 でも消費する）。
 *   サンプリングの消費数を一定に保ち、数列の決定性を守るため
 * - 値は clamp(min ?? 0, max ?? 1) で範囲へ収める。端寄り分布
 *   （例 mean=0.9, sd=0.3）では clamp 起因の分布歪み（境界への確率質量の
 *   集中）が生じるが、許容仮定とする（docs/assumptions.md A21。
 *   切断正規分布は実装しない）
 * - Math.log / Math.cos は ECMAScript 仕様上 implementation-approximated の
 *   ため、バイト同一の再現性は同一 JS エンジン・同一バージョン内に限る
 *   （docs/assumptions.md A22）
 */
export function sampleNormal(rng: Rng, dist: NumericDistribution): number {
  const u1 = 1 - rng.next() // (0, 1] にして log(0) を回避
  const u2 = rng.next()
  const standardNormal = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
  return clamp(dist.mean + dist.sd * standardNormal, dist.min ?? 0, dist.max ?? 1)
}

/**
 * 重み付きカテゴリサンプル。一様乱数をちょうど 1 つ消費する。
 * keys の走査順が結果を決めるため、呼び出し側は必ず正準順
 * （AGE_BANDS / GENDERS 等）を渡すこと（決定性）。
 */
export function sampleCategory<T extends string>(
  rng: Rng,
  keys: readonly T[],
  weights: Record<T, number>,
): T {
  let total = 0
  for (const key of keys) {
    const weight = weights[key]
    if (!Number.isFinite(weight) || weight < 0) {
      throw new Error(`カテゴリ重みは非負の有限数である必要があります: ${key}=${String(weight)}`)
    }
    total += weight
  }
  if (total <= 0) {
    throw new Error('カテゴリ重みの合計は正である必要があります')
  }
  let threshold = rng.next() * total
  for (const key of keys) {
    threshold -= weights[key]
    if (threshold < 0) return key
  }
  // 浮動小数の丸めで threshold が 0 以上のまま走査し切った場合のフォールバック
  const last = keys.at(-1)
  if (last === undefined) throw new Error('カテゴリキーが空です')
  return last
}
