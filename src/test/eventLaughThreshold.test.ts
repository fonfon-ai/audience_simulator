/**
 * 0.12.0 の追加（文ごとに「笑いが起きたか」を判定する `metric.eventLaughThreshold`、
 * docs/deviations.md DV45）のテスト。
 * - 線が未設定（既定）なら eventLaughed は出ない（0.11.0 と同じ出力）
 * - 線を設定すると、expressedLaughRate が線を**超えた**文だけ true（ちょうど同じは false）
 * - 観客 0 人なら null
 * - スキーマが新しい係数を受け付け、0〜1 の外を拒む
 * - m1LaughLineCoefficients がスキーマを通り、動きの係数は m1LengthCoefficients と同じ
 * - 通しの実行で、eventLaughed が expressedLaughRate と線から決まる
 * - CSV は線を使った実行だけ eventLaughed 列を足す
 */
import { describe, expect, it } from 'vitest'
import { eventMetricsCsv } from '../features/results/resultsExport'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { modelCoefficientsSchema } from '../schemas/coefficients'
import { computeEventMetrics } from '../simulation/metrics/eventMetrics'
import { defaultCoefficients } from '../simulation/models/coefficients'
import {
  M1_LAUGH_LINE,
  m1LaughLineCoefficients,
  m1LengthCoefficients,
} from '../simulation/models/coefficientsM1'
import type { AudienceReaction } from '../simulation/models/types'
import { buildPlaybackModelFromConfig } from '../simulation/playback'
import { makeEvent } from './helpers/pipelineFixtures'

const C = defaultCoefficients

function reaction(agentId: string, laughed: boolean): AudienceReaction {
  return {
    agentId,
    eventId: 'evt_1',
    understood: true,
    comprehensionConfidence: 0.8,
    appraisal: 0.5,
    amusement: laughed ? 0.6 : 0.1,
    offense: 0,
    surprise: 0.4,
    empathy: 0.2,
    laughProbability: laughed ? 0.8 : 0.1,
    laughed,
    laughIntensity: laughed ? 0.5 : 0,
    laughDuration: laughed ? 1 : 0,
    reactionDelay: 0.5,
    socialContagionContribution: 0,
    primaryReason: laughed ? 'amused' : 'understoodNotAmused',
    secondaryReasons: [],
    noLaughReason: laughed ? undefined : 'understoodNotAmused',
  }
}

/** 観客 size 人のうち laughers 人が笑った反応 */
function reactions(size: number, laughers: number): AudienceReaction[] {
  return Array.from({ length: size }, (_, i) => reaction(`a${i}`, i < laughers))
}

const event = makeEvent({ id: 'evt_1' })

describe('metric.eventLaughThreshold（0.12.0）', () => {
  it('既定係数では線が未設定で、eventLaughed は出ない', () => {
    expect(C.metric.eventLaughThreshold).toBeUndefined()
    const [m] = computeEventMetrics([event], reactions(10, 9), 10, C.metric.amusedThreshold)
    expect(m).toBeDefined()
    expect(m).not.toHaveProperty('eventLaughed')
  })

  it('笑った人の割合が線を超えた文だけ true（ちょうど同じは false）', () => {
    const at = (laughers: number) =>
      computeEventMetrics([event], reactions(20, laughers), 20, C.metric.amusedThreshold, 0.45)[0]
        ?.eventLaughed
    expect(at(8)).toBe(false) // 0.40
    expect(at(9)).toBe(false) // 0.45 ちょうど
    expect(at(10)).toBe(true) // 0.50
  })

  it('観客 0 人なら null', () => {
    const [m] = computeEventMetrics([event], [], 0, C.metric.amusedThreshold, 0.45)
    expect(m?.eventLaughed).toBeNull()
  })

  it('スキーマは線を受け付け、0〜1 の外を拒む', () => {
    const withLine = (v: number) => ({ ...C, metric: { ...C.metric, eventLaughThreshold: v } })
    expect(modelCoefficientsSchema.safeParse(C).success).toBe(true)
    expect(modelCoefficientsSchema.safeParse(withLine(0.45)).success).toBe(true)
    expect(modelCoefficientsSchema.safeParse(withLine(-0.1)).success).toBe(false)
    expect(modelCoefficientsSchema.safeParse(withLine(1.1)).success).toBe(false)
  })

  it('m1LaughLineCoefficients はスキーマを通り、線だけが m1LengthCoefficients と違う', () => {
    expect(modelCoefficientsSchema.safeParse(m1LaughLineCoefficients).success).toBe(true)
    expect(m1LaughLineCoefficients.metric.eventLaughThreshold).toBe(M1_LAUGH_LINE)
    expect(M1_LAUGH_LINE).toBe(0.46)
    const { metric: lineMetric, ...lineRest } = m1LaughLineCoefficients
    const { metric: lengthMetric, ...lengthRest } = m1LengthCoefficients
    expect(lineRest).toEqual(lengthRest)
    expect({ ...lineMetric, eventLaughThreshold: undefined }).toEqual({
      ...lengthMetric,
      eventLaughThreshold: undefined,
    })
    expect(m1LengthCoefficients.metric.eventLaughThreshold).toBeUndefined()
  })
})

describe('通しの実行と CSV', () => {
  function run(coeff?: typeof C) {
    const config = makeDefaultConfig()
    config.audienceSpec.size = 40
    if (coeff !== undefined) config.coefficientsOverride = { metric: coeff.metric }
    const res = buildPlaybackModelFromConfig(config)
    if (!res.ok || res.model === undefined) throw new Error('build failed')
    return res.model.result
  }

  it('線を設定した実行では、各文の eventLaughed = expressedLaughRate > 線', () => {
    const line = 0.1
    const result = run({ ...C, metric: { ...C.metric, eventLaughThreshold: line } })
    expect(result.eventMetrics.length).toBeGreaterThan(0)
    for (const m of result.eventMetrics) {
      expect(m.eventLaughed).toBe((m.expressedLaughRate ?? 0) > line)
    }
    const csv = eventMetricsCsv(result).split('\n')
    expect(csv[0]?.endsWith(',eventLaughed')).toBe(true)
    expect((csv[1] ?? '').split(',')).toHaveLength(10)
  })

  it('既定の実行の CSV は 9 列のまま', () => {
    const csv = eventMetricsCsv(run()).split('\n')
    expect(csv[0]?.includes('eventLaughed')).toBe(false)
    expect((csv[1] ?? '').split(',')).toHaveLength(9)
  })
})
