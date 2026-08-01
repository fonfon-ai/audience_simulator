/**
 * 2 軸化（DV38）後も、国別対応（DV34 / DV35）で確立した傾向が成立し続けることを
 * シミュレーションの実行結果で確かめる退行テスト。
 *
 * DV35 の主張は「`culturalDependency` の高い台本ほど、日本語文脈を共有しない観客の
 * 理解率が相対的に大きく落ちる」である。合成器（`composeAudienceParams`）の単体テストは
 * 分布パラメータまでしか見ないため、その先の**エンジンを通した挙動**をここで押さえる。
 *
 * 主指標は**相対差**（=(JP母語 − 外国最低) ÷ JP母語）。絶対 pp 差は台本ごとの
 * ベースライン理解率に引きずられるため（DV35 のレビュー指摘）。
 */
import { describe, expect, it } from 'vitest'
import { runSimulation } from '../simulation/runSimulation'
import { defaultCoefficients } from '../simulation/models/coefficients'
import { findAudiencePreset } from '../simulation/presets/audiencePresets'
import { findRegionPreset } from '../simulation/presets/regionPresets'
import { composeAudienceParams } from '../simulation/presets/composeAudience'
import { findVenuePreset } from '../simulation/presets/venuePresets'
import { SCRIPT_PRESET_NEKOJITA, SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'
import type { AudiencePreset, Script, VenuePreset } from '../simulation/models/types'

const TYPE_IDS = [
  'aud_young_heavy',
  'aud_general_theater',
  'aud_performer_fans',
  'aud_light',
  'aud_wordplay_lovers',
  'aud_relatability_lovers',
  'aud_absurdity_lovers',
  'aud_tired_weeknight',
] as const
const REGION_IDS = ['rgn_jp', 'rgn_us', 'rgn_gb', 'rgn_cn', 'rgn_in'] as const
const FOREIGN_IDS = ['rgn_us', 'rgn_gb', 'rgn_cn', 'rgn_in'] as const

/** 高 culturalDependency（言葉遊び中心、cd 平均 0.306）と低 cd（0.100）の対照 */
const HIGH_CD: Script = SCRIPT_PRESET_NEKOJITA.script
const LOW_CD: Script = SCRIPT_PRESET_RUSUBAN.script

function requireVenue(id: string): VenuePreset {
  const venue = findVenuePreset(id)
  if (!venue) throw new Error(`venue missing: ${id}`)
  return venue
}

const VENUE = requireVenue('ven_large_hall')
const SIZE = 60
const SEEDS = [1, 2]

function composed(typeId: string, regionId: string): AudiencePreset {
  const type = findAudiencePreset(typeId)
  const region = findRegionPreset(regionId)
  if (!type || !region) throw new Error(`preset missing: ${typeId} / ${regionId}`)
  return {
    id: `${typeId}+${regionId}`,
    name: '',
    description: '',
    paramDistributions: composeAudienceParams(type.paramDistributions, region),
  }
}

interface Measured {
  comprehension: number
  expression: number
}

/**
 * 同じ (台本, タイプ, 国) を複数のテストが参照するため結果を再利用する。
 * 素で回すと 205 回のシミュレーションになるところが 80 回に減る。
 */
const measureCache = new Map<string, Measured>()

function measure(script: Script, preset: AudiencePreset): Measured {
  const key = `${script.id}/${preset.id}`
  const cached = measureCache.get(key)
  if (cached !== undefined) return cached
  const computed = measureUncached(script, preset)
  measureCache.set(key, computed)
  return computed
}

function measureUncached(script: Script, preset: AudiencePreset): Measured {
  const runs = SEEDS.map((seed) =>
    runSimulation({
      seed,
      script,
      audiencePreset: preset,
      audienceSize: SIZE,
      venuePreset: VENUE,
      coeff: defaultCoefficients,
    }),
  )
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
  return {
    comprehension: mean(
      runs.map((r) => mean(r.eventMetrics.map((m) => m.comprehensionRate ?? 0))),
    ),
    expression: mean(runs.map((r) => r.reactions.filter((x) => x.laughed).length / r.reactions.length)),
  }
}

/** (JP母語 − 外国最低) ÷ JP母語 */
function relativeGap(script: Script, typeId: string): number {
  const jp = measure(script, composed(typeId, 'rgn_jp')).comprehension
  const foreignWorst = Math.min(
    ...FOREIGN_IDS.map((regionId) => measure(script, composed(typeId, regionId)).comprehension),
  )
  return (jp - foreignWorst) / jp
}

const cdMean = (script: Script) =>
  script.events.reduce((s, e) => s + e.featureVector.culturalDependency, 0) / script.events.length

describe('DV35 の傾向が 2 軸化後も成立する', () => {
  it('対照に使う 2 台本の culturalDependency が想定どおり離れている', () => {
    expect(cdMean(HIGH_CD)).toBeGreaterThan(0.25)
    expect(cdMean(LOW_CD)).toBeCloseTo(0.1, 3)
  })

  it('全 8 タイプで、高 cd 台本の相対差が低 cd 台本を上回る', () => {
    for (const typeId of TYPE_IDS) {
      const high = relativeGap(HIGH_CD, typeId)
      const low = relativeGap(LOW_CD, typeId)
      expect(high, `${typeId}: 高cd ${high} > 低cd ${low}`).toBeGreaterThan(low)
      // 高 cd 側は cd=0.100 帯（DV35 実測 6.6〜7.5%）から明確に離れている
      expect(high, `${typeId} の高cd相対差`).toBeGreaterThan(0.12)
      // 低 cd 側は帯の中に収まる
      expect(low, `${typeId} の低cd相対差`).toBeLessThan(0.1)
    }
  }, 60_000)

  it('全 8 タイプで、日本語母語の理解率が 4 カ国すべてを上回る', () => {
    for (const typeId of TYPE_IDS) {
      const jp = measure(HIGH_CD, composed(typeId, 'rgn_jp')).comprehension
      for (const regionId of FOREIGN_IDS) {
        const foreign = measure(HIGH_CD, composed(typeId, regionId)).comprehension
        expect(jp, `${typeId}: rgn_jp > ${regionId}`).toBeGreaterThan(foreign)
      }
    }
  }, 60_000)

  it('表出率の国別順序 IN > US > JP > CN > GB が保たれる', () => {
    // 理解ではなく expressiveness / inhibition に由来する順序（DV35）
    const order = ['rgn_in', 'rgn_us', 'rgn_jp', 'rgn_cn', 'rgn_gb']
    const values = order.map((regionId) => measure(LOW_CD, composed('aud_general_theater', regionId)).expression)
    for (let i = 1; i < values.length; i++) {
      expect(values[i - 1] ?? 0, `${order[i - 1]} > ${order[i]}`).toBeGreaterThan(values[i] ?? 0)
    }
  })
})

describe('40 通りの実行で退化しない', () => {
  it('8 タイプ × 5 国 のすべてが理解・表出とも非退化の範囲に入る', () => {
    for (const typeId of TYPE_IDS) {
      for (const regionId of REGION_IDS) {
        for (const script of [HIGH_CD, LOW_CD]) {
          const m = measure(script, composed(typeId, regionId))
          const where = `${typeId} × ${regionId} / ${script.id}`
          // 全員理解不能・全員理解可能のどちらにも張り付かない
          expect(m.comprehension, where).toBeGreaterThan(0.05)
          expect(m.comprehension, where).toBeLessThan(0.95)
          // 誰も笑わない・全員笑うのどちらにも張り付かない
          expect(m.expression, where).toBeGreaterThan(0.02)
          expect(m.expression, where).toBeLessThan(0.9)
        }
      }
    }
  }, 60_000)
})
