/**
 * Worker 経路の等価性検証（DV25 段階 0 / Phase 2 Worker 化）。
 *
 * jsdom は `Worker` を実装していないため（実測: `typeof window.Worker === 'undefined'`）、
 * 実 Worker を動かすには追加依存が要る。本リポジトリは依存最小の方針なので、
 * **`handleRequest()` を純関数として直接呼び、境界は `structuredClone()` で明示的に再現する**
 * 方式で検証する（handler.ts の docstring 参照）。
 *
 * `postMessage` の実体は構造化クローンなので、`structuredClone(request)` を渡して
 * `structuredClone(response)` を受け取れば、**実 Worker と同じ境界を通した検証**になる。
 * 未検証で残るのは `simulation.worker.ts` の配線数行だけ。
 *
 * 重点（オーナー指示）: 不変条件 I2（決定性）が境界を跨いでも保たれること。
 */
import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { handleRequest } from '../simulation/worker/handler'
import { assembleComparison, assembleMonteCarloResult, type CollectedRun } from '../simulation/worker/assemble'
import type { WorkerRequest, WorkerResponse } from '../simulation/worker/protocol'
import {
  buildPlaybackModelFromConfig,
  derivePlaybackModel,
  deriveInputFromConfig,
} from '../simulation/playback'
import { compareConditions, runMonteCarlo } from '../simulation/monteCarlo'
import { resolveRunCondition } from '../features/monteCarlo/monteCarloRun'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import type { SimulationConfig } from '../simulation/models/types'
import { arbConfig, makeConfigArb } from './helpers/arbitraries'

/** I2 検証用の小さめ config（既存 properties.test.ts の arbConfigTiny と同条件） */
const arbConfigTiny = makeConfigArb({ sizeMin: 1, sizeMax: 12 })

/**
 * 実 Worker の postMessage 往復を再現する。
 * 送信時・受信時の両方で structuredClone を通すことで、構造化クローン境界を厳密に模す。
 */
function roundTrip(request: WorkerRequest): WorkerResponse[] {
  const responses: WorkerResponse[] = []
  handleRequest(structuredClone(request), (response) => {
    responses.push(structuredClone(response))
  })
  return responses
}

function expectTerminal(responses: WorkerResponse[]): WorkerResponse {
  const last = responses[responses.length - 1]
  expect(last).toBeDefined()
  if (last === undefined) throw new Error('no response')
  return last
}

/** simulate リクエストを境界越しに実行し、非 Worker 経路と同じ PlaybackModel を組み立てる */
function modelViaBoundary(config: SimulationConfig) {
  const responses = roundTrip({ kind: 'simulate', id: 1, config })
  const terminal = expectTerminal(responses)
  if (terminal.kind !== 'simulated') throw new Error(`failed: ${JSON.stringify(terminal)}`)
  return derivePlaybackModel(terminal.core, deriveInputFromConfig(config))
}

function collectRuns(responses: WorkerResponse[]): CollectedRun[] {
  return responses
    .filter((r): r is Extract<WorkerResponse, { kind: 'runDone' }> => r.kind === 'runDone')
    .map(({ index, seed, a, b }) => ({ index, seed, a, b }))
}

// ---- 1. メッセージ契約 ---------------------------------------------------

describe('Worker メッセージ契約', () => {
  it('simulate は simulated 1 通で終端する', () => {
    const responses = roundTrip({ kind: 'simulate', id: 7, config: makeDefaultConfig('ja') })
    expect(responses).toHaveLength(1)
    expect(responses[0]?.kind).toBe('simulated')
    expect(responses[0]?.id).toBe(7)
  })

  it('monteCarlo は runDone × runs のあと completed で終端する', () => {
    const cond = resolveRunCondition(makeDefaultConfig('ja'))
    if (!cond.ok) throw new Error('resolve failed')
    const responses = roundTrip({
      kind: 'monteCarlo',
      id: 3,
      input: { ...cond.condition, runs: 4, baseSeed: 999 },
    })
    expect(responses.filter((r) => r.kind === 'runDone')).toHaveLength(4)
    expect(expectTerminal(responses).kind).toBe('completed')
    expect(responses.every((r) => r.id === 3)).toBe(true)
    // 中間メッセージは index 昇順で、compare でないので b は null
    responses
      .filter((r): r is Extract<WorkerResponse, { kind: 'runDone' }> => r.kind === 'runDone')
      .forEach((r, i) => {
        expect(r.index).toBe(i)
        expect(r.b).toBeNull()
      })
  })

  it('compare は runDone に a/b 両方を載せる', () => {
    const base = makeDefaultConfig('ja')
    const other = makeDefaultConfig('ja')
    other.audienceSpec.size = base.audienceSpec.size + 3
    const a = resolveRunCondition(base)
    const b = resolveRunCondition(other)
    if (!a.ok || !b.ok) throw new Error('resolve failed')
    const responses = roundTrip({
      kind: 'compare',
      id: 5,
      conditionA: a.condition,
      conditionB: b.condition,
      runs: 3,
      baseSeed: 42,
    })
    const runs = collectRuns(responses)
    expect(runs).toHaveLength(3)
    for (const run of runs) expect(run.b).not.toBeNull()
    expect(expectTerminal(responses).kind).toBe('completed')
  })

  it('未知のプリセットは failed で終端する（例外を投げない）', () => {
    const config = makeDefaultConfig('ja')
    config.audienceSpec.typePresetId = 'aud_does_not_exist'
    const terminal = expectTerminal(roundTrip({ kind: 'simulate', id: 1, config }))
    expect(terminal.kind).toBe('failed')
    if (terminal.kind === 'failed') expect(terminal.message).toContain('aud_does_not_exist')
  })

  it('runs が不正なら failed で終端する', () => {
    const cond = resolveRunCondition(makeDefaultConfig('ja'))
    if (!cond.ok) throw new Error('resolve failed')
    const terminal = expectTerminal(
      roundTrip({ kind: 'monteCarlo', id: 1, input: { ...cond.condition, runs: 0, baseSeed: 1 } }),
    )
    expect(terminal.kind).toBe('failed')
  })
})

// ---- 2. I2: 構造化クローン境界を跨いでも結果が変わらない ------------------

describe('I2（決定性）: Worker 境界の等価性', () => {
  it('simulate の結果が非 Worker 経路と完全一致する（既定 config）', () => {
    const config = makeDefaultConfig('ja')
    const direct = buildPlaybackModelFromConfig(config)
    expect(direct.ok).toBe(true)
    if (direct.model === undefined) throw new Error('no model')
    expect(modelViaBoundary(config)).toEqual(direct.model)
  })

  it('I2: ランダム config でも境界経由と直接実行が完全一致（PBT）', () => {
    fc.assert(
      fc.property(arbConfigTiny, (config) => {
        const direct = buildPlaybackModelFromConfig(config)
        if (!direct.ok || direct.model === undefined) throw new Error('direct build failed')
        // 境界（structuredClone 往復）を通した経路と厳密比較。Map / 数値も含めて全一致。
        expect(modelViaBoundary(config)).toEqual(direct.model)
      }),
      { numRuns: 15 },
    )
  })

  it('I2: 境界経由の simulate を 2 回実行しても同一（境界自体が決定的）', () => {
    fc.assert(
      fc.property(arbConfigTiny, (config) => {
        expect(modelViaBoundary(config)).toEqual(modelViaBoundary(config))
      }),
      { numRuns: 10 },
    )
  })

  it('数値の同一性が境界で失われない（-0 / 極小値 / 極大値を含む往復）', () => {
    // 構造化クローンは IEEE-754 を厳密に保存する。JSON 経由なら壊れる値で確認する。
    const probe = {
      negZero: -0,
      epsilon: Number.EPSILON,
      maxSafe: Number.MAX_SAFE_INTEGER,
      denormal: 5e-324,
      big: 1.7976931348623157e308,
      nested: [{ v: -0 }, { v: 0.1 + 0.2 }],
    }
    const cloned = structuredClone(probe)
    expect(cloned).toEqual(probe)
    expect(Object.is(cloned.negZero, -0)).toBe(true)
    expect(Object.is(cloned.nested[0]?.v, -0)).toBe(true)
    expect(cloned.denormal).toBe(5e-324)
    expect(cloned.nested[1]?.v).toBe(0.1 + 0.2)
  })
})

// ---- 3. I9: イベント評価順が境界を跨いでも変わらない ----------------------

describe('I9（評価順）: Worker 境界を跨いでも順序が保たれる', () => {
  it('reactions / timeline / eventMetrics の並びが直接実行と完全一致（PBT）', () => {
    fc.assert(
      fc.property(arbConfigTiny, (config) => {
        const direct = buildPlaybackModelFromConfig(config)
        if (!direct.ok || direct.model === undefined) throw new Error('direct build failed')
        const viaBoundary = modelViaBoundary(config)
        // toEqual は配列順序を区別するため、順序が変われば失敗する
        expect(viaBoundary.reactions.map((r) => `${r.eventId}/${r.agentId}`)).toEqual(
          direct.model.reactions.map((r) => `${r.eventId}/${r.agentId}`),
        )
        expect(viaBoundary.result.eventMetrics.map((m) => m.eventId)).toEqual(
          direct.model.result.eventMetrics.map((m) => m.eventId),
        )
        expect(viaBoundary.timeline).toEqual(direct.model.timeline)
        expect(viaBoundary.schedules).toEqual(direct.model.schedules)
      }),
      { numRuns: 10 },
    )
  })
})

// ---- 4. Monte Carlo: 組み立て結果が既存 API と一致 ------------------------

describe('Monte Carlo: 境界経由 + 組み立てが既存実装と一致', () => {
  it('assembleMonteCarloResult が runMonteCarlo と完全一致する', () => {
    const cond = resolveRunCondition(makeDefaultConfig('ja'))
    if (!cond.ok) throw new Error('resolve failed')
    const input = { ...cond.condition, runs: 5, baseSeed: 20260727 }

    const responses = roundTrip({ kind: 'monteCarlo', id: 1, input })
    const assembled = assembleMonteCarloResult(collectRuns(responses), input.baseSeed)

    expect(assembled).toEqual(runMonteCarlo(input))
  })

  it('assembleComparison が compareConditions と完全一致する', () => {
    const base = makeDefaultConfig('ja')
    const other = makeDefaultConfig('ja')
    other.audienceSpec.size = base.audienceSpec.size + 5
    const a = resolveRunCondition(base)
    const b = resolveRunCondition(other)
    if (!a.ok || !b.ok) throw new Error('resolve failed')

    const responses = roundTrip({
      kind: 'compare',
      id: 1,
      conditionA: a.condition,
      conditionB: b.condition,
      runs: 4,
      baseSeed: 777,
    })
    const assembled = assembleComparison(collectRuns(responses), 777)

    expect(assembled).toEqual(compareConditions(a.condition, b.condition, 4, 777))
  })

  /**
   * 上の roundTrip 経由のテストは境界（structuredClone）が守ってくれるため、
   * handler 自身が入力を mutate しても落ちない。しかし client のフォールバック経路は
   * **生のオブジェクトを handleRequest に渡す**ので、そこでは handler の非破壊性が
   * そのまま I7 の成否になる。ここでは境界を通さず直接呼んで検出力を確保する。
   */
  it('I7: handleRequest は渡されたリクエストを一切 mutate しない（境界を通さず直接呼ぶ）', () => {
    const cond = resolveRunCondition(makeDefaultConfig('ja'))
    if (!cond.ok) throw new Error('resolve failed')
    const request: WorkerRequest = {
      kind: 'monteCarlo',
      id: 1,
      input: { ...cond.condition, runs: 2, baseSeed: 5 },
    }
    const snapshot = structuredClone(request)
    handleRequest(request, () => {})
    expect(request).toEqual(snapshot)
  })

  it('I7: simulate でも handleRequest が config を mutate しない', () => {
    const request: WorkerRequest = { kind: 'simulate', id: 1, config: makeDefaultConfig('ja') }
    const snapshot = structuredClone(request)
    handleRequest(request, () => {})
    expect(request).toEqual(snapshot)
  })

  it('I7: MC を境界経由で回しても呼び出し側の condition が変化しない', () => {
    fc.assert(
      fc.property(arbConfig, (config) => {
        const cond = resolveRunCondition(config)
        if (!cond.ok) return
        const snapshot = structuredClone(cond.condition)
        roundTrip({ kind: 'monteCarlo', id: 1, input: { ...cond.condition, runs: 2, baseSeed: 5 } })
        expect(cond.condition).toEqual(snapshot)
      }),
      { numRuns: 10 },
    )
  })

  it('途中までの runDone だけでも集計が成立する（terminate 相当。完了分は失われない）', () => {
    const cond = resolveRunCondition(makeDefaultConfig('ja'))
    if (!cond.ok) throw new Error('resolve failed')
    const input = { ...cond.condition, runs: 6, baseSeed: 1234 }
    const all = collectRuns(roundTrip({ kind: 'monteCarlo', id: 1, input }))

    // 3 run 目で terminate したとみなす
    const partial = assembleMonteCarloResult(all.slice(0, 3), input.baseSeed)
    expect(partial.runs).toBe(3)
    expect(partial.seeds).toHaveLength(3)
    // 完了分は「最初から 3 run で回した結果」と一致する（欠損・ズレがない）
    expect(partial).toEqual(runMonteCarlo({ ...cond.condition, runs: 3, baseSeed: 1234 }))
  })
})
