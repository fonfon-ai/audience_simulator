/**
 * seed 付き疑似乱数生成器（docs/simulation_model.md §2）。
 *
 * - 中核 RNG は splitmix64 でシードを拡張した mulberry32 系（依存ゼロ・高速）。
 * - `createRng(seed, streamKey)` でストリーム分割する。目的は
 *   (a) エージェント追加・削除が他エージェントの乱数列を壊さないこと、
 *   (b) 評価順変更に対する頑健性（docs/design_review.md R6）。
 * - Monte Carlo の run seed は `deriveRunSeed(baseSeed, i)` で導出する
 *   （`baseSeed + i` より衝突・相関に強い。docs/assumptions.md A9）。
 *
 * src/simulation 配下では組み込みのグローバル乱数を直接使用せず、
 * 必ず本モジュール経由で乱数を得ること（product_spec.md 設計原則 4。
 * oxlint の no-restricted-properties とテストで機械的に担保する）。
 */

const UINT64_MASK = 0xffffffffffffffffn

/** FNV-1a 64bit。streamKey 文字列を 64bit 整数へ決定的にハッシュする */
function hashStreamKey(streamKey: string): bigint {
  let hash = 0xcbf29ce484222325n
  for (let i = 0; i < streamKey.length; i++) {
    hash ^= BigInt(streamKey.codePointAt(i) ?? 0)
    hash = (hash * 0x100000001b3n) & UINT64_MASK
  }
  return hash
}

/**
 * splitmix64 の 1 ステップ。
 * ストリーム初期状態の拡張（シード → mulberry32 内部状態）にのみ使い、
 * tick ループ内では BigInt 演算を行わない。
 */
function splitmix64Next(state: bigint): { nextState: bigint; value: bigint } {
  const nextState = (state + 0x9e3779b97f4a7c15n) & UINT64_MASK
  let z = nextState
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & UINT64_MASK
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & UINT64_MASK
  z = z ^ (z >> 31n)
  return { nextState, value: z }
}

/** seed（任意の有限数）と streamKey から mulberry32 の 32bit 初期状態を導出する */
function deriveInitialState(seed: number, streamKey: string): number {
  if (!Number.isFinite(seed)) {
    throw new Error(`seed は有限の数値である必要があります: ${String(seed)}`)
  }
  const seed64 = BigInt(Math.trunc(seed)) & UINT64_MASK
  const mixed = seed64 ^ hashStreamKey(streamKey)
  // 2 ステップ回して低品質シード（0, 1, 連番など）の影響を拡散する
  const step1 = splitmix64Next(mixed)
  const step2 = splitmix64Next(step1.nextState)
  return Number(step2.value & 0xffffffffn) >>> 0
}

/** seed 付き乱数ストリーム */
export interface Rng {
  /** このストリームの生成に使われた seed */
  readonly seed: number
  /** このストリームの識別キー */
  readonly streamKey: string
  /** [0, 1) の一様乱数を 1 つ返し、内部状態を進める */
  next(): number
  /** [0, maxExclusive) の整数乱数を返す */
  nextInt(maxExclusive: number): number
}

/**
 * ストリームキーの規約（docs/simulation_model.md §2）。
 * 観客生成 / エージェント個別 / 会場 / 演者 でストリームを分離する。
 */
export const RNG_STREAMS = {
  generation: 'generation',
  venue: 'venue',
  performer: 'performer',
  /** 群衆エンジン（1.0.0、DV46）。演目の差と文ごとの共通のゆらぎ */
  crowd: 'crowd',
  agent: (agentId: string): string => `agent:${agentId}`,
  /**
   * 観客生成の agent index 別サブストリーム。
   * 観客人数を変えても既存 index の agent の生成乱数列が変わらないことを保証する
   * （implementation_plan.md S4、テストで固定）。
   */
  generationAgent: (agentIndex: number): string => `generation:agent:${agentIndex}`,
} as const

/**
 * seed と streamKey から独立した乱数ストリームを作る。
 * 同一 (seed, streamKey) は常に同一の数列を返す（再現性）。
 * ストリーム同士は内部状態を共有せず、片方の消費が他方へ影響しない。
 *
 * 既知の限界: mulberry32 の内部状態は 32bit のため、異なる (seed, streamKey) の
 * 組が同一ストリームに縮退する確率が理論上存在する（n 組で約 n²/2^33。
 * MVP 上限の観客 300 + 会場/演者ストリームでは約 1e-5）。MVP では許容し、
 * 問題になる場合は 64bit 状態の生成器へ差し替える（その際 modelVersion を上げる）。
 */
export function createRng(seed: number, streamKey: string): Rng {
  // mulberry32（内部状態 32bit、周期 2^32）
  let state = deriveInitialState(seed, streamKey)

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000
  }

  return {
    seed,
    streamKey,
    next,
    nextInt(maxExclusive: number): number {
      if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
        throw new Error(`nextInt の上限は正の整数である必要があります: ${String(maxExclusive)}`)
      }
      return Math.floor(next() * maxExclusive)
    },
  }
}

/**
 * Monte Carlo の run ごとの seed を導出する（docs/assumptions.md A9）。
 * 単純な加算（baseSeed + i）は隣接 run 間の相関を生みやすいため、
 * splitmix64 で混合した 32bit 値を返す。
 */
export function deriveRunSeed(baseSeed: number, runIndex: number): number {
  if (!Number.isFinite(baseSeed)) {
    throw new Error(`baseSeed は有限の数値である必要があります: ${String(baseSeed)}`)
  }
  if (!Number.isInteger(runIndex) || runIndex < 0) {
    throw new Error(`runIndex は 0 以上の整数である必要があります: ${String(runIndex)}`)
  }
  const base64 = BigInt(Math.trunc(baseSeed)) & UINT64_MASK
  const step1 = splitmix64Next(base64)
  const step2 = splitmix64Next((step1.value ^ BigInt(runIndex)) & UINT64_MASK)
  return Number(step2.value & 0xffffffffn) >>> 0
}
