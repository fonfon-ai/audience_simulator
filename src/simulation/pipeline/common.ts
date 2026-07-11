/**
 * pipeline 共通ヘルパー（docs/simulation_model.md §3）。
 * 各 Stage の式はそれぞれのモジュールに置き、ここは数学ユーティリティのみ。
 */
import type { Rng } from '../rng/rng'

/** 線形補間: t=0 で a、t=1 で b */
export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** 傾き k・中点 mid のシグモイド（Stage 2 の sigmoid_k） */
export function sigmoidK(x: number, shape: { k: number; mid: number }): number {
  return 1 / (1 + Math.exp(-shape.k * (x - shape.mid)))
}

/** 標準シグモイド（Stage 8） */
export function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x))
}

/** 確率 p のベルヌーイ試行。一様乱数をちょうど 1 つ消費する */
export function bernoulli(rng: Rng, p: number): boolean {
  return rng.next() < p
}
