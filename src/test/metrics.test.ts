import { describe, expect, it } from 'vitest'
import type { StateCurvePoint } from '../simulation/engine/engine'
import { defaultCoefficients } from '../simulation/models/coefficients'
import type {
  AudienceReaction,
  ScriptEvent,
  TimelinePoint,
} from '../simulation/models/types'
import { computeEventMetrics } from '../simulation/metrics/eventMetrics'
import { computeScriptMetrics } from '../simulation/metrics/scriptMetrics'
import { computeSegmentMetrics } from '../simulation/metrics/segmentMetrics'
import { hashCoefficients } from '../simulation/metrics/assembleResult'
import { makeAgent, makeEvent } from './helpers/pipelineFixtures'

const C = defaultCoefficients

/** 反応レコードのフィクスチャ（既定は理解・非表出） */
function reaction(overrides: Partial<AudienceReaction> = {}): AudienceReaction {
  return {
    agentId: 'agt_000',
    eventId: 'evt_1',
    understood: true,
    comprehensionConfidence: 0.8,
    appraisal: 0.5,
    amusement: 0.2,
    offense: 0,
    surprise: 0.4,
    empathy: 0.2,
    laughProbability: 0.3,
    laughed: false,
    laughIntensity: 0,
    laughDuration: 0,
    reactionDelay: 0.5,
    socialContagionContribution: 0,
    primaryReason: 'understoodNotAmused',
    secondaryReasons: [],
    noLaughReason: 'understoodNotAmused',
    ...overrides,
  }
}

// ---------------------------------------------------------------------------
// EventMetrics
// ---------------------------------------------------------------------------

describe('computeEventMetrics', () => {
  const event = makeEvent({ id: 'evt_1' })

  it('各指標が定義どおり（分母は観客総数、average/contagionShare のみ表出者数）', () => {
    const reactions = [
      reaction({ agentId: 'a', understood: true, amusement: 0.5, laughed: true, laughIntensity: 0.8, socialContagionContribution: 0.7, noLaughReason: undefined, primaryReason: 'socialContagion' }),
      reaction({ agentId: 'b', understood: true, amusement: 0.5, laughed: true, laughIntensity: 0.4, socialContagionContribution: 0.1, noLaughReason: undefined, primaryReason: 'amused' }),
      reaction({ agentId: 'c', understood: true, amusement: 0.1, laughed: false }),
      reaction({ agentId: 'd', understood: false, laughed: false, noLaughReason: 'notUnderstood', primaryReason: 'notUnderstood' }),
      reaction({ agentId: 'e', understood: false, laughed: false, noLaughReason: 'notAttending', primaryReason: 'notAttending' }),
    ]
    const [m] = computeEventMetrics([event], reactions, 5, C.metric.amusedThreshold)
    if (m === undefined) throw new Error('unreachable')
    expect(m.attentionRate).toBeCloseTo(4 / 5, 10) // e のみ非注意
    expect(m.comprehensionRate).toBeCloseTo(3 / 5, 10) // a,b,c
    expect(m.amusementRate).toBeCloseTo(2 / 5, 10) // a,b が amusement≥0.35
    expect(m.expressedLaughRate).toBeCloseTo(2 / 5, 10) // a,b
    expect(m.averageLaughIntensity).toBeCloseTo((0.8 + 0.4) / 2, 10) // 表出者平均
    expect(m.socialContagionShare).toBeCloseTo(1 / 2, 10) // 表出者 a,b のうち a のみ >0.5
    expect(m.confusionRate).toBeCloseTo(1 / 5, 10) // d
    expect(m.offenseRate).toBe(0)
  })

  it('観客 0 人（反応なし）は全指標 null（R3）', () => {
    const [m] = computeEventMetrics([event], [], 0, C.metric.amusedThreshold)
    if (m === undefined) throw new Error('unreachable')
    expect(m.attentionRate).toBeNull()
    expect(m.comprehensionRate).toBeNull()
    expect(m.expressedLaughRate).toBeNull()
    expect(m.averageLaughIntensity).toBeNull()
    expect(m.socialContagionShare).toBeNull()
  })

  it('表出者 0 なら average/contagionShare のみ null（他は 0）', () => {
    const reactions = [reaction({ agentId: 'a', laughed: false }), reaction({ agentId: 'b', laughed: false })]
    const [m] = computeEventMetrics([event], reactions, 2, C.metric.amusedThreshold)
    if (m === undefined) throw new Error('unreachable')
    expect(m.expressedLaughRate).toBe(0)
    expect(m.averageLaughIntensity).toBeNull()
    expect(m.socialContagionShare).toBeNull()
  })

  it('受動的伝播（notAttending だが laughed）は非注意にカウントされる', () => {
    const reactions = [
      reaction({ agentId: 'a', understood: false, laughed: true, laughIntensity: 0.3, noLaughReason: undefined, primaryReason: 'socialContagion', secondaryReasons: ['notAttending'] }),
    ]
    const [m] = computeEventMetrics([event], reactions, 1, C.metric.amusedThreshold)
    if (m === undefined) throw new Error('unreachable')
    expect(m.attentionRate).toBe(0) // 唯一の観客が非注意
    expect(m.expressedLaughRate).toBe(1) // だが表出はした
  })
})

// ---------------------------------------------------------------------------
// ScriptMetrics
// ---------------------------------------------------------------------------

describe('computeScriptMetrics', () => {
  const tickSeconds = 0.25
  const threshold = 0.15

  /**
   * laughersFraction（表出者比率）の列から timeline を作る（DV17 で判定軸を比率へ変更）。
   * roomLaughterLevel には**異なるダミー値**（0.999）を入れ、computeScriptMetrics が
   * 誤って roomLaughterLevel を読む退行を単体テストでも検出できるようにする（S11レビュー）。
   */
  function timelineOf(levels: number[]): TimelinePoint[] {
    return levels.map((level, i) => ({
      tick: i,
      time: i * tickSeconds,
      roomLaughterLevel: 0.999,
      laughersFraction: level,
      roomWarmth: 0.5,
      collectiveAttention: 0.7,
      collectiveTension: 0.1,
      roomFatigue: 0,
    }))
  }

  function baseInput(levels: number[]) {
    return {
      events: [] as ScriptEvent[],
      reactions: [] as AudienceReaction[],
      timeline: timelineOf(levels),
      stateCurves: levels.map(() => ({ meanComprehensionLoad: 0.1, meanFatigue: 0.2 })) as StateCurvePoint[],
      callbackCounterfactuals: [],
      tickSeconds,
      durationSeconds: levels.length * tickSeconds,
      laughThresholdFraction: threshold,
    }
  }

  it('timeToFirstLaugh / laughDensity / peak / sustained / dry spell', () => {
    // levels: 0 0 0.3 0.3 0 0 0 0.5 0（閾値 0.15）
    const levels = [0, 0, 0.3, 0.3, 0, 0, 0, 0.5, 0]
    const m = computeScriptMetrics(baseInput(levels))
    expect(m.timeToFirstLaugh).toBeCloseTo(2 * tickSeconds, 10) // index 2
    expect(m.laughDensity).toBeCloseTo(3 / 9, 10) // 3 tick 超え
    expect(m.maximumLaughPeak).toEqual({ value: 0.5, time: 7 * tickSeconds })
    expect(m.sustainedLaughterDuration).toBeCloseTo(2 * tickSeconds, 10) // index 2-3 の連続
    // 最長 dry: index 4-6（3 tick）
    expect(m.longestDrySpell?.durationSeconds).toBeCloseTo(3 * tickSeconds, 10)
    expect(m.longestDrySpell?.start).toBeCloseTo(4 * tickSeconds, 10)
  })

  it('閾値を超えなければ timeToFirstLaugh は null（peak は生の最大値を返す）', () => {
    const m = computeScriptMetrics(baseInput([0, 0, 0.1, 0])) // 0.1 < 閾値 0.15
    expect(m.timeToFirstLaugh).toBeNull()
    expect(m.laughDensity).toBe(0)
    // peak は閾値ではなく生の laughersFraction の最大値（笑い自体は存在する）
    expect(m.maximumLaughPeak).toEqual({ value: 0.1, time: 2 * tickSeconds })
  })

  it('笑いが一度もなければ（全ゼロ）maximumLaughPeak は null', () => {
    const m = computeScriptMetrics(baseInput([0, 0, 0, 0]))
    expect(m.maximumLaughPeak).toBeNull()
    expect(m.timeToFirstLaugh).toBeNull()
  })

  it('空 timeline は density/peak/endingLift が null、curve は空配列', () => {
    const m = computeScriptMetrics(baseInput([]))
    expect(m.laughDensity).toBeNull()
    expect(m.maximumLaughPeak).toBeNull()
    expect(m.endingLift).toBeNull()
    expect(m.cognitiveLoadCurve).toEqual([])
    expect(m.longestDrySpell).toBeNull()
  })

  it('endingLift: 終盤に笑いが偏ると >1、序盤偏りで <1', () => {
    // 終盤偏り: 前半 0、後半に山
    const backLoaded = computeScriptMetrics(baseInput([0, 0, 0, 0, 0, 0, 0, 0, 0.8, 0.8]))
    expect(backLoaded.endingLift).not.toBeNull()
    expect(backLoaded.endingLift ?? 0).toBeGreaterThan(1)
    const frontLoaded = computeScriptMetrics(baseInput([0.8, 0.8, 0, 0, 0, 0, 0, 0, 0, 0]))
    expect(frontLoaded.endingLift ?? 99).toBeLessThan(1)
  })

  it('callbackLift: 反実仮想の平均差（withCallback − withoutCallback）', () => {
    const input = {
      ...baseInput([0.2]),
      callbackCounterfactuals: [
        { eventId: 'evt_c', agentId: 'a', amusementWithCallback: 0.6, amusementWithoutCallback: 0.4 },
        { eventId: 'evt_c', agentId: 'b', amusementWithCallback: 0.5, amusementWithoutCallback: 0.5 },
      ],
    }
    const m = computeScriptMetrics(input)
    expect(m.callbackLift).toBeCloseTo((0.2 + 0) / 2, 10)
  })

  it('callback がなければ callbackLift は null', () => {
    expect(computeScriptMetrics(baseInput([0.2])).callbackLift).toBeNull()
  })

  it('setupEfficiency: setup 系がなければ null', () => {
    expect(computeScriptMetrics(baseInput([0.2])).setupEfficiency).toBeNull()
  })

  it('curve の長さは timeline と一致する', () => {
    const m = computeScriptMetrics(baseInput([0.1, 0.2, 0.3]))
    expect(m.cognitiveLoadCurve.length).toBe(3)
    expect(m.audienceFatigueCurve).toEqual([0.2, 0.2, 0.2])
  })
})

// ---------------------------------------------------------------------------
// SegmentMetrics（値レベル。手計算フィクスチャで 4 フィールドと disengagement 方向を固定）
// ---------------------------------------------------------------------------

describe('computeSegmentMetrics', () => {
  // 2 agent（ともに既定 traits = ageBand '30s'）× 5 event。
  // 序盤窓 = [e0]（先頭 20%）、終盤窓 = [e4]（末尾 20%）。
  const events = ['e0', 'e1', 'e2', 'e3', 'e4'].map((id, i) =>
    makeEvent({ id, startTime: i * 10 }),
  )
  const agents = [makeAgent({}, {}, 'agt_a'), makeAgent({}, {}, 'agt_b')]

  const r = (
    agentId: string,
    eventId: string,
    overrides: Partial<AudienceReaction>,
  ): AudienceReaction => reaction({ agentId, eventId, ...overrides })

  const reactions: AudienceReaction[] = [
    // agt_a
    r('agt_a', 'e0', { understood: true, laughed: false }), // 序盤: 注意あり
    r('agt_a', 'e1', { understood: true, laughed: true, laughIntensity: 0.2, noLaughReason: undefined }),
    r('agt_a', 'e2', { understood: true, laughed: false }),
    r('agt_a', 'e3', { understood: true, laughed: true, laughIntensity: 0.4, noLaughReason: undefined }),
    r('agt_a', 'e4', { understood: false, laughed: false, noLaughReason: 'notAttending' }), // 終盤: 離脱
    // agt_b
    r('agt_b', 'e0', { understood: true, laughed: false }), // 序盤: 注意あり
    r('agt_b', 'e1', { understood: true, laughed: false }),
    r('agt_b', 'e2', { understood: true, laughed: true, laughIntensity: 0.6, noLaughReason: undefined }),
    r('agt_b', 'e3', { understood: false, laughed: false, noLaughReason: 'notUnderstood' }),
    r('agt_b', 'e4', { understood: false, laughed: false, noLaughReason: 'notAttending' }), // 終盤: 離脱
  ]

  function ageSegment() {
    const segs = computeSegmentMetrics(agents, reactions, events)
    const seg = segs.find((s) => s.axis === 'ageBand' && s.segmentKey === '30s')
    if (seg === undefined) throw new Error('ageBand/30s segment missing')
    return seg
  }

  it('comprehensionRate / expressedLaughRate / meanIntensity が値どおり', () => {
    const seg = ageSegment()
    expect(seg.n).toBe(2)
    expect(seg.comprehensionRate).toBeCloseTo(7 / 10, 10) // 理解 7/10
    expect(seg.expressedLaughRate).toBeCloseTo(3 / 10, 10) // 表出 3/10
    expect(seg.meanIntensity).toBeCloseTo((0.2 + 0.4 + 0.6) / 3, 10) // 表出者平均
  })

  it('disengagement は「終盤の非注意率 − 序盤の非注意率」（符号方向を固定）', () => {
    // 序盤 e0: 非注意 0/2、終盤 e4: 非注意 2/2 → disengagement = 1 − 0 = +1
    expect(ageSegment().disengagement).toBeCloseTo(1, 10)
  })

  it('6 軸すべてが算出され、各軸で n の合計が観客数に一致する', () => {
    const segs = computeSegmentMetrics(agents, reactions, events)
    const axes = [...new Set(segs.map((s) => s.axis))]
    expect(axes).toHaveLength(6)
    for (const axis of axes) {
      expect(segs.filter((s) => s.axis === axis).reduce((sum, s) => sum + s.n, 0)).toBe(2)
    }
  })

  it('観客 0 人なら空配列', () => {
    expect(computeSegmentMetrics([], [], events)).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// hashCoefficients
// ---------------------------------------------------------------------------

describe('hashCoefficients', () => {
  it('決定的（同一係数 → 同一ハッシュ）', () => {
    expect(hashCoefficients(C)).toBe(hashCoefficients(C))
  })

  it('係数が変われば（ほぼ確実に）ハッシュが変わる', () => {
    const modified = { ...C, expr: { ...C.expr, gain: C.expr.gain + 0.001 } }
    expect(hashCoefficients(modified)).not.toBe(hashCoefficients(C))
  })

  it('8 桁の 16 進表記', () => {
    expect(hashCoefficients(C)).toMatch(/^[0-9a-f]{8}$/)
  })
})
