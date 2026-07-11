import { describe, expect, it } from 'vitest'
import { createRng, deriveRunSeed, RNG_STREAMS } from '../simulation/rng/rng'

/** 先頭 n 個の乱数列を配列で取り出す */
function take(seed: number, streamKey: string, n: number): number[] {
  const rng = createRng(seed, streamKey)
  return Array.from({ length: n }, () => rng.next())
}

describe('createRng: 再現性', () => {
  it('同一 seed・同一 streamKey は同一の数列を返す', () => {
    expect(take(42, 'generation', 200)).toEqual(take(42, 'generation', 200))
  })

  it('複数の seed で再現性が成立する', () => {
    for (const seed of [0, 1, 2, 12345, 2 ** 31 - 1, -7]) {
      expect(take(seed, 'venue', 50)).toEqual(take(seed, 'venue', 50))
    }
  })

  it('異なる seed は異なる数列を返す', () => {
    expect(take(1, 'generation', 100)).not.toEqual(take(2, 'generation', 100))
    // 隣接 seed（1 差）でも数列が大きく異なること（splitmix64 拡張の目的）
    const a = take(100, 'generation', 100)
    const b = take(101, 'generation', 100)
    const identical = a.filter((v, i) => v === b[i]).length
    expect(identical).toBeLessThan(5)
  })

  it('同一 seed でも異なる streamKey は異なる数列を返す', () => {
    expect(take(42, 'generation', 100)).not.toEqual(take(42, 'venue', 100))
    expect(take(42, RNG_STREAMS.agent('agt_001'), 100)).not.toEqual(
      take(42, RNG_STREAMS.agent('agt_002'), 100),
    )
  })
})

describe('createRng: ストリーム独立性（docs/simulation_model.md §2）', () => {
  it('あるストリームの消費が他のストリームの数列に影響しない', () => {
    // 単独で venue ストリームを読んだ場合
    const alone = take(42, 'venue', 100)

    // generation ストリームを大量消費しながら venue を読んだ場合
    const generation = createRng(42, 'generation')
    const venue = createRng(42, 'venue')
    const interleaved: number[] = []
    for (let i = 0; i < 100; i++) {
      for (let j = 0; j < 7; j++) generation.next()
      interleaved.push(venue.next())
    }

    expect(interleaved).toEqual(alone)
  })

  it('エージェント追加が既存エージェントの数列を壊さない', () => {
    // agent:001 と agent:002 の 2 人構成での agent:001 の数列
    const before = take(7, RNG_STREAMS.agent('agt_001'), 50)

    // agent:003 を追加しても（= 別ストリームを新たに読み始めても）agent:001 は不変
    createRng(7, RNG_STREAMS.agent('agt_003')).next()
    const after = take(7, RNG_STREAMS.agent('agt_001'), 50)

    expect(after).toEqual(before)
  })
})

describe('createRng: 既知解（golden vector）', () => {
  // 実装（定数・アルゴリズム）が変わると保存済み seed の再現性が壊れるため、
  // 数列の先頭を既知解として固定する。意図的にアルゴリズムを変更する場合は
  // modelVersion を上げ、この期待値を更新すること。
  it('seed=42, streamKey=generation の先頭 5 値が固定である', () => {
    expect(take(42, 'generation', 5)).toEqual([
      0.6813103412277997, 0.8321718804072589, 0.10841938224621117, 0.8766294114757329,
      0.07724532415159047,
    ])
  })

  it('seed=0, streamKey=venue の先頭 3 値が固定である', () => {
    expect(take(0, 'venue', 3)).toEqual([
      0.974351720418781, 0.6730339375790209, 0.7686063186265528,
    ])
  })

  it('deriveRunSeed(42, 0..3) が固定である', () => {
    expect(Array.from({ length: 4 }, (_, i) => deriveRunSeed(42, i))).toEqual([
      1695576580, 2358461157, 2257628742, 2583233866,
    ])
  })
})

describe('createRng: 値域と統計スモーク', () => {
  const N = 10_000

  it('すべての値が [0, 1) に収まる', () => {
    const rng = createRng(2026, 'generation')
    for (let i = 0; i < N; i++) {
      const v = rng.next()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
      expect(Number.isFinite(v)).toBe(true)
    }
  })

  it('平均が 0.5 に近い（n=10000、許容 ±0.02）', () => {
    const values = take(2026, 'generation', N)
    const mean = values.reduce((sum, v) => sum + v, 0) / N
    expect(mean).toBeGreaterThan(0.48)
    expect(mean).toBeLessThan(0.52)
  })

  it('分散が一様分布の理論値 1/12 に近い（許容 ±0.01）', () => {
    const values = take(2026, 'generation', N)
    const mean = values.reduce((sum, v) => sum + v, 0) / N
    const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / N
    expect(variance).toBeGreaterThan(1 / 12 - 0.01)
    expect(variance).toBeLessThan(1 / 12 + 0.01)
  })

  it('10 分割ヒストグラムが極端に偏らない（各バケット期待値 1000 ± 200）', () => {
    const buckets = new Array<number>(10).fill(0)
    const rng = createRng(777, 'generation')
    for (let i = 0; i < N; i++) {
      const bucket = Math.min(Math.floor(rng.next() * 10), 9)
      buckets[bucket] = (buckets[bucket] ?? 0) + 1
    }
    for (const count of buckets) {
      expect(count).toBeGreaterThan(800)
      expect(count).toBeLessThan(1200)
    }
  })
})

describe('createRng: nextInt', () => {
  it('[0, maxExclusive) の整数を返す', () => {
    const rng = createRng(9, 'generation')
    for (let i = 0; i < 1000; i++) {
      const v = rng.nextInt(6)
      expect(Number.isInteger(v)).toBe(true)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(6)
    }
  })

  it('不正な上限は例外を投げる', () => {
    const rng = createRng(9, 'generation')
    expect(() => rng.nextInt(0)).toThrow()
    expect(() => rng.nextInt(-1)).toThrow()
    expect(() => rng.nextInt(1.5)).toThrow()
  })
})

describe('deriveRunSeed: Monte Carlo run seed（docs/assumptions.md A9）', () => {
  it('決定的である（同一入力 → 同一出力）', () => {
    expect(deriveRunSeed(42, 0)).toBe(deriveRunSeed(42, 0))
    expect(deriveRunSeed(42, 199)).toBe(deriveRunSeed(42, 199))
  })

  it('run index が異なれば seed が衝突しない（0..999）', () => {
    const seeds = new Set<number>()
    for (let i = 0; i < 1000; i++) {
      seeds.add(deriveRunSeed(42, i))
    }
    expect(seeds.size).toBe(1000)
  })

  it('base seed が異なれば run seed 列も異なる', () => {
    const a = Array.from({ length: 100 }, (_, i) => deriveRunSeed(1, i))
    const b = Array.from({ length: 100 }, (_, i) => deriveRunSeed(2, i))
    expect(a).not.toEqual(b)
  })

  it('baseSeed + i の単純加算とは異なる系列になる（相関回避）', () => {
    const derived = Array.from({ length: 100 }, (_, i) => deriveRunSeed(42, i))
    const naive = Array.from({ length: 100 }, (_, i) => 42 + i)
    expect(derived).not.toEqual(naive)
  })

  it('負の runIndex・非整数は例外を投げる', () => {
    expect(() => deriveRunSeed(42, -1)).toThrow()
    expect(() => deriveRunSeed(42, 0.5)).toThrow()
  })

  it('非有限の baseSeed は例外を投げる', () => {
    expect(() => deriveRunSeed(Number.NaN, 0)).toThrow()
    expect(() => deriveRunSeed(Number.POSITIVE_INFINITY, 0)).toThrow()
  })
})
