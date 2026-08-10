import { describe, expect, it } from 'vitest'
import { defaultCoefficients, MODEL_VERSION } from '../simulation/models/coefficients'
import type { AudiencePreset, SegmentAxis } from '../simulation/models/types'
import { runSimulation } from '../simulation/runSimulation'
import { findAudienceTypePreset } from '../simulation/presets/audiencePresets'
import { SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'
import { findVenuePreset } from '../simulation/presets/venuePresets'

const SCRIPT = SCRIPT_PRESET_RUSUBAN.script

function run(size: number, seed = 42) {
  const audiencePreset = findAudienceTypePreset('aud_general_theater')
  const venuePreset = findVenuePreset('ven_large_hall')
  if (!audiencePreset || !venuePreset) throw new Error('preset missing')
  return runSimulation({
    seed,
    script: SCRIPT,
    audienceTypePreset: audiencePreset,
    audienceRegionPreset: null,
    audienceSize: size,
    venuePreset,
    coeff: defaultCoefficients,
  })
}

describe('runSimulation: 構造と決定性', () => {
  it('SimulationResult の骨格（modelVersion / config / 三層 metrics / warnings）', () => {
    const result = run(60)
    expect(result.schemaVersion).toBe(1)
    expect(result.modelVersion).toBe(MODEL_VERSION)
    expect(result.config.audienceSize).toBe(60)
    expect(result.config.coefficientsHash).toMatch(/^[0-9a-f]{8}$/)
    expect(result.eventMetrics.length).toBe(SCRIPT.events.length)
    expect(result.reactions.length).toBe(60 * SCRIPT.events.length)
  })

  it('I2: 同一 seed で result が完全一致する', () => {
    expect(run(40)).toEqual(run(40))
  })

  it('観客 0 人: 完走し warning・null 指標・空 segment を返す（A10）', () => {
    const result = run(0)
    // engine は文言ではなくコードを積む（表示は UI 層で和訳。DV31）
    expect(result.warnings).toContain('emptyAudience')
    expect(result.eventMetrics.every((m) => m.expressedLaughRate === null)).toBe(true)
    expect(result.segmentMetrics).toEqual([])
    expect(result.scriptMetrics.cognitiveLoadCurve.length).toBeGreaterThan(0)
  })
})

describe('runSimulation: segment 指標', () => {
  it('6 軸すべてが算出され、各軸で n の合計が観客数に一致する', () => {
    const result = run(60)
    const axes: SegmentAxis[] = [
      'ageBand',
      'gender',
      'comedyExposure',
      'humorPreference',
      'genrePreference',
      'performerFamiliarity',
    ]
    for (const axis of axes) {
      const segs = result.segmentMetrics.filter((s) => s.axis === axis)
      expect(segs.length).toBeGreaterThan(0)
      expect(segs.reduce((sum, s) => sum + s.n, 0)).toBe(60)
    }
  })

  it('comedyExposure 軸は母集団三分位で low/mid/high に分かれる', () => {
    const keys = new Set(
      run(120)
        .segmentMetrics.filter((s) => s.axis === 'comedyExposure')
        .map((s) => s.segmentKey),
    )
    expect(keys.has('low')).toBe(true)
    expect(keys.has('high')).toBe(true)
  })

  it('n<5 のセグメントも算出される（UI で「参考値」判定できるよう n を併記）', () => {
    // 極端に偏らせて小セグメントを作る（全員 30s の一様プリセット）
    const uniform: AudiencePreset = {
      id: 'aud_all_30s',
      name: 't',
      description: 't',
      paramDistributions: {
        ...(findAudienceTypePreset('aud_general_theater') as AudiencePreset).paramDistributions,
        ageBand: { '10s': 0, '20s': 0, '30s': 1, '40s': 0, '50s': 0, '60s+': 0 },
      },
    }
    const venuePreset = findVenuePreset('ven_large_hall')
    if (!venuePreset) throw new Error('preset missing')
    const result = runSimulation({
      seed: 1,
      script: SCRIPT,
      audienceTypePreset: uniform,
      audienceRegionPreset: null,
      audienceSize: 3,
      venuePreset,
      coeff: defaultCoefficients,
    })
    const ageSegs = result.segmentMetrics.filter((s) => s.axis === 'ageBand')
    expect(ageSegs).toHaveLength(1)
    expect(ageSegs[0]?.segmentKey).toBe('30s')
    expect(ageSegs[0]?.n).toBe(3) // n<5。UI 側で参考値バッジ
  })
})

describe('runSimulation: 傾向（validation_plan §3）', () => {
  it('callbackLift は正（callback が平均 amusement を押し上げる）', () => {
    // サンプル台本は evt_r18 で evt_r05 を callback する。理解・記憶した層で効く
    const result = run(120)
    expect(result.scriptMetrics.callbackLift).not.toBeNull()
    expect(result.scriptMetrics.callbackLift ?? 0).toBeGreaterThan(0)
  })

  it('golden: 標準シナリオの ScriptMetrics 指紋が既知解と一致する', () => {
    // 指標定義・engine 出力・閾値較正の変更を一括検出する。
    // 意図的変更時は modelVersion を上げ期待値を更新すること。
    // modelVersion 0.4.0（DV17）: 判定軸を平均表出強度から表出者比率（laughersFraction）へ
    // 変更し閾値 laughThresholdFraction=0.10 に較正。timeline 閾値ベースの指標のみ更新
    // （callbackLift / setupEfficiency / escalationStrength は反応ベースで不変）。
    const sm = run(60).scriptMetrics
    expect(sm.timeToFirstLaugh).toBe(20.5)
    expect(sm.laughDensity).toBeCloseTo(0.05314009661835749, 9)
    expect(sm.maximumLaughPeak).toEqual({ value: 0.3333333333333333, time: 122.75 })
    expect(sm.sustainedLaughterDuration).toBeCloseTo(1, 10)
    expect(sm.longestDrySpell).toEqual({ durationSeconds: 20.5, start: 0, end: 20.5 })
    expect(sm.callbackLift).toBeCloseTo(0.021306974761190308, 9)
    expect(sm.endingLift).toBeCloseTo(1.4516070528967258, 9)
    expect(sm.setupEfficiency).toBeCloseTo(3.924099746777751, 9)
    expect(sm.escalationStrength).toBeCloseTo(0.04179676887959953, 9)
    expect(sm.pacingVariation).toBeCloseTo(0.045915671847469426, 9)
  })
})

describe('offenseRate: 不快の実量を伴う場合だけ立つ（DV37）', () => {
  /** イベント種別と featureVector を突き合わせるための索引 */
  const eventById = new Map(SCRIPT.events.map((e) => [e.id, e]))

  it('攻撃性ゼロ・僅かな embarrassment だけの silence では offenseRate が 0 になる', () => {
    // evt_r11 は「（間）」（aggression=0, embarrassment=0.1）。DV37 以前はここが
    // offenseRate 27.5% になり、offenseRate が「おかしみがゼロだった比率」を
    // 測る指標に化けていた実例（docs/deviations.md DV37）。
    const silence = eventById.get('evt_r11')
    expect(silence?.eventType).toBe('silence')
    expect(silence?.featureVector.aggression).toBe(0)
    expect(silence?.featureVector.embarrassment).toBeLessThanOrEqual(0.1)

    const metrics = run(60).eventMetrics.find((m) => m.eventId === 'evt_r11')
    expect(metrics?.offenseRate).toBe(0)
  })

  it('offenseRate が立つイベントは攻撃性か気まずさを実際に持つ', () => {
    const result = run(60)
    const withOffense = result.eventMetrics.filter((m) => (m.offenseRate ?? 0) > 0)
    for (const metric of withOffense) {
      const f = eventById.get(metric.eventId)?.featureVector
      expect(f).toBeDefined()
      // 下限 0.05 を超える offense は aggression か embarrassment のどちらかを要する
      expect(Math.max(f?.aggression ?? 0, f?.embarrassment ?? 0)).toBeGreaterThan(0.1)
    }
  })

  it('負のコントロール: 下限を 0 に戻すと silence の offenseRate が復活する', () => {
    const audiencePreset = findAudienceTypePreset('aud_general_theater')
    const venuePreset = findVenuePreset('ven_large_hall')
    if (!audiencePreset || !venuePreset) throw new Error('preset missing')
    const result = runSimulation({
      seed: 42,
      script: SCRIPT,
      audienceTypePreset: audiencePreset,
      audienceRegionPreset: null,
      audienceSize: 60,
      venuePreset,
      coeff: {
        ...defaultCoefficients,
        metric: { ...defaultCoefficients.metric, offenseFloor: 0 },
      },
    })
    const metrics = result.eventMetrics.find((m) => m.eventId === 'evt_r11')
    expect(metrics?.offenseRate ?? 0).toBeGreaterThan(0)
  })

  it('下限は laughed / 乱数消費に影響しない（分類だけが変わる）', () => {
    const audiencePreset = findAudienceTypePreset('aud_general_theater')
    const venuePreset = findVenuePreset('ven_large_hall')
    if (!audiencePreset || !venuePreset) throw new Error('preset missing')
    const base = {
      seed: 42,
      script: SCRIPT,
      audienceTypePreset: audiencePreset,
      audienceRegionPreset: null,
      audienceSize: 60,
      venuePreset,
    }
    const withFloor = runSimulation({ ...base, coeff: defaultCoefficients })
    const withoutFloor = runSimulation({
      ...base,
      coeff: {
        ...defaultCoefficients,
        metric: { ...defaultCoefficients.metric, offenseFloor: 0 },
      },
    })
    // 表出の有無・強度・タイムラインは完全一致（DV37 は分類のみの変更である証拠）
    expect(withFloor.reactions.map((r) => r.laughed)).toEqual(
      withoutFloor.reactions.map((r) => r.laughed),
    )
    expect(withFloor.reactions.map((r) => r.laughIntensity)).toEqual(
      withoutFloor.reactions.map((r) => r.laughIntensity),
    )
    expect(withFloor.timeline).toEqual(withoutFloor.timeline)
    expect(withFloor.scriptMetrics).toEqual(withoutFloor.scriptMetrics)
    // 変わるのは理由分類だけ
    expect(withFloor.reactions.map((r) => r.noLaughReason)).not.toEqual(
      withoutFloor.reactions.map((r) => r.noLaughReason),
    )
  })
})
