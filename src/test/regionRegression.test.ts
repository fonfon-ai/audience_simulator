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
import { findAudienceTypePreset } from '../simulation/presets/audiencePresets'
import { findRegionPreset } from '../simulation/presets/regionPresets'
import { findVenuePreset } from '../simulation/presets/venuePresets'
import { SCRIPT_PRESET_NEKOJITA, SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'
import {
  SCRIPT_PRESET_HELPFUL_WAITER,
  SCRIPT_PRESET_MUSCLE_MUSSEL,
} from '../simulation/presets/scriptAssets'
import { composeAudienceParams } from '../simulation/presets/composeAudience'
import type { AudiencePreset, RegionPreset, Script, VenuePreset } from '../simulation/models/types'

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

/** aggression / embarrassment がともに高い台本（emb 平均 0.250 で同梱中最大） */
const OFFENSE_PRONE: Script = SCRIPT_PRESET_HELPFUL_WAITER.script

function requireVenue(id: string): VenuePreset {
  const venue = findVenuePreset(id)
  if (!venue) throw new Error(`venue missing: ${id}`)
  return venue
}

const VENUE = requireVenue('ven_large_hall')
const SIZE = 60
/**
 * seed 4 本。2 本では雑音が大きく、低 cd 側の相対差が seed の引き次第で 0.1002 に達して
 * 閾値 0.10 を実際に割った（レビューで `SEEDS = [16, 18]` により再現）。
 * 4 本にすると seed 窓 1..24 を 1 つずつずらした 21 窓 × 8 タイプ = 168 標本で
 * 高 cd の最小 0.1398 / 低 cd の最大 0.0878 / 差の最小 0.0835 となり、
 * 下の閾値はいずれも 35% 以上の余裕を持つ（下記の表明のコメント参照）。
 */
const SEEDS = [1, 2, 3, 4]

/**
 * タイプと国を解決して返す。**事前合成はしない**。
 * DV39 で `subculture` の合成が台本の言語に依存するようになったため、
 * 合成は `runSimulation` に任せる（本番と同じ経路を通す）。
 */
function resolve(typeId: string, regionId: string): { type: AudiencePreset; region: RegionPreset } {
  const type = findAudienceTypePreset(typeId)
  const region = findRegionPreset(regionId)
  if (!type || !region) throw new Error(`preset missing: ${typeId} / ${regionId}`)
  return { type, region }
}

interface Measured {
  comprehension: number
  expression: number
  /** offenseRate の平均。Culture Map「Disagreeing」層の主効果はここにしか出ない */
  offense: number
}

/**
 * 同じ (台本, タイプ, 国) を複数のテストが参照するため結果を再利用する。
 * 素で回すと 205 回のシミュレーションになるところが 80 回に減る。
 */
const measureCache = new Map<string, Measured>()

function measure(script: Script, typeId: string, regionId: string): Measured {
  const key = `${script.id}/${typeId}/${regionId}`
  const cached = measureCache.get(key)
  if (cached !== undefined) return cached
  const computed = measureUncached(script, typeId, regionId)
  measureCache.set(key, computed)
  return computed
}

function measureUncached(script: Script, typeId: string, regionId: string): Measured {
  const { type, region } = resolve(typeId, regionId)
  const runs = SEEDS.map((seed) =>
    runSimulation({
      seed,
      script,
      audienceTypePreset: type,
      audienceRegionPreset: region,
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
    offense: mean(runs.map((r) => mean(r.eventMetrics.map((m) => m.offenseRate ?? 0)))),
  }
}

/** (JP母語 − 外国最低) ÷ JP母語 */
function relativeGap(script: Script, typeId: string): number {
  const jp = measure(script, typeId, 'rgn_jp').comprehension
  const foreignWorst = Math.min(
    ...FOREIGN_IDS.map((regionId) => measure(script, typeId, regionId).comprehension),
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
    // 主表明は「高 cd > 低 cd」と「両者が十分離れている」こと。これは 168 標本で
    // 違反 0 / 差の最小 0.0835 と安定している。
    // 絶対閾値は**観測された端に合わせず**、35% 以上の余裕を残した粗い値にしてある
    //（実測レンジ: 高 cd 0.1398〜0.2433 / 低 cd 0.0372〜0.0878）。
    // 端に詰めると「性質」ではなく「seed 分布へのフィット」になり、
    // seed を変えた瞬間に落ちるテストになる。
    for (const typeId of TYPE_IDS) {
      const high = relativeGap(HIGH_CD, typeId)
      const low = relativeGap(LOW_CD, typeId)
      expect(high, `${typeId}: 高cd ${high} > 低cd ${low}`).toBeGreaterThan(low)
      // 2 つの cd 水準がはっきり分離していること（最小実測 0.0835 に対し 0.05）
      expect(high - low, `${typeId} の高cd/低cd 分離幅`).toBeGreaterThan(0.05)
      // 以下は「桁が変わっていないか」のサニティ（最小実測 0.1398 / 最大実測 0.0878）
      expect(high, `${typeId} の高cd相対差`).toBeGreaterThan(0.1)
      expect(low, `${typeId} の低cd相対差`).toBeLessThan(0.12)
    }
  }, 60_000)

  it('全 8 タイプで、日本語母語の理解率が 4 カ国すべてを上回る', () => {
    for (const typeId of TYPE_IDS) {
      const jp = measure(HIGH_CD, typeId, 'rgn_jp').comprehension
      for (const regionId of FOREIGN_IDS) {
        const foreign = measure(HIGH_CD, typeId, regionId).comprehension
        expect(jp, `${typeId}: rgn_jp > ${regionId}`).toBeGreaterThan(foreign)
      }
    }
  }, 60_000)

  it('表出率の国別順序 IN > US > GB > CN > JP', () => {
    // 理解ではなく expressiveness / inhibition に由来する順序。
    //
    // **Culture Map 層（段階 2）で順序が変わった。** 旧: IN > US > JP > CN > GB。
    // JP が最下位へ、GB が最下位から 3 位へ移った。原因は上書き規則で、
    // JP は expressiveness 0 → -0.15 / inhibition 0 → +0.15、
    // GB は expressiveness -0.10 → +0.05 / inhibition +0.10 → -0.05 と**符号が反転**し、
    // 実効変化がこの 2 国で最大（±0.15）になるため。US は `deltas` 側が既に
    // +0.20 / -0.15 を主張していたので実効変化は -0.05 / ±0 にとどまる。
    //
    // 旧順序は modelVersion 0.7.0 まで（docs/culture_map_deltas.md）。
    const order = ['rgn_in', 'rgn_us', 'rgn_gb', 'rgn_cn', 'rgn_jp']
    const values = order.map((regionId) => measure(LOW_CD, 'aud_general_theater', regionId).expression)
    for (let i = 1; i < values.length; i++) {
      expect(values[i - 1] ?? 0, `${order[i - 1]} > ${order[i]}`).toBeGreaterThan(values[i] ?? 0)
    }
  })

  /**
   * Culture Map「Disagreeing」層（段階 3）の効き先。
   *
   * この層は**表出率にはほとんど出ない**（同梱 7 台本の featureVector.aggression が
   * 平均 0.000〜0.138 と低く、実測でも表出率の変化は最大 ±0.5pp）。効いているのは
   * `offense = F.aggression × T.offenseSensitivity × (1 - T.humorPreferences.aggression)
   *          + F.embarrassment × T.offenseSensitivity × embarrassWeight`
   * の側で、しかも主経路は aggression ではなく **embarrassment**（同梱台本では
   * こちらが平均 0.042〜0.250 と大きい）。
   *
   * 表出率しか見ていないと段階 3 は「何も起きていない」ように見えるため、
   * ここで offenseRate を明示的に押さえる。
   */
  it('Disagreeing 層により offenseRate が JP > CN > IN > GB > US になる', () => {
    // aggression / embarrassment がともに高い台本で見る（留守番のプロは agg 平均 0.007 で
    // offenseRate が 0.1% 台に張り付き、国差が数値雑音に埋もれる）
    const order = ['rgn_jp', 'rgn_cn', 'rgn_in', 'rgn_gb', 'rgn_us']
    const values = order.map((regionId) => measure(OFFENSE_PRONE, 'aud_general_theater', regionId).offense)
    for (let i = 1; i < values.length; i++) {
      expect(values[i - 1] ?? 0, `${order[i - 1]} > ${order[i]}`).toBeGreaterThan(values[i] ?? 0)
    }
    // 段階 3 前は JP 7.31% / CN 12.53% で **CN が最上位**だった。JP の offenseSensitivity が
    // 0 → +0.15、CN が +0.15 → +0.05 になったことで順位が入れ替わっている
    expect(values[0] ?? 0, 'JP の offenseRate').toBeGreaterThan(0.1)
    expect(values[4] ?? 0, 'US の offenseRate').toBeLessThan(0.04)
  }, 60_000)
})

describe('40 通りの実行で退化しない', () => {
  it('8 タイプ × 5 国 のすべてが理解・表出とも非退化の範囲に入る', () => {
    for (const typeId of TYPE_IDS) {
      for (const regionId of REGION_IDS) {
        for (const script of [HIGH_CD, LOW_CD]) {
          const m = measure(script, typeId, regionId)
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

describe('DV39: subculture は「台本が前提とする言語文化への親しみ」', () => {
  /** 英語の同音異義に依存する台本（cd 平均 0.417） */
  const EN_HIGH_CD: Script = SCRIPT_PRESET_MUSCLE_MUSSEL.script

  it('英語台本では米英の理解率が日本を上回る（DV39 の逆転解消）', () => {
    const us = measure(EN_HIGH_CD, 'aud_general_theater', 'rgn_us').comprehension
    const gb = measure(EN_HIGH_CD, 'aud_general_theater', 'rgn_gb').comprehension
    const jp = measure(EN_HIGH_CD, 'aud_general_theater', 'rgn_jp').comprehension
    expect(us, '米 > 日').toBeGreaterThan(jp)
    expect(gb, '英 > 日').toBeGreaterThan(jp)
    // 差は雑音（seed 間 sd 約 1pp）に対して十分大きい
    expect(us - jp, '米と日の差').toBeGreaterThan(0.05)
    expect(gb - jp, '英と日の差').toBeGreaterThan(0.05)
  }, 60_000)

  it('英語台本でも「未指定」は中間に来る（言語文脈なし＝タイプ側のまま）', () => {
    const jp = measure(EN_HIGH_CD, 'aud_general_theater', 'rgn_jp').comprehension
    const us = measure(EN_HIGH_CD, 'aud_general_theater', 'rgn_us').comprehension
    const none = measureUncached(EN_HIGH_CD, 'aud_general_theater', 'rgn_jp')
    void none
    const unspecified = SEEDS.map((seed) =>
      runSimulation({
        seed,
        script: EN_HIGH_CD,
        audienceTypePreset: resolve('aud_general_theater', 'rgn_jp').type,
        audienceRegionPreset: null,
        audienceSize: SIZE,
        venuePreset: VENUE,
        coeff: defaultCoefficients,
      }),
    ).map((r) => r.eventMetrics.reduce((s, m) => s + (m.comprehensionRate ?? 0), 0) / r.eventMetrics.length)
    const mid = unspecified.reduce((s, x) => s + x, 0) / unspecified.length
    expect(mid, '未指定 > 日本').toBeGreaterThan(jp)
    expect(mid, '未指定 < アメリカ').toBeLessThan(us)
  }, 60_000)

  it('日本語台本の結果は DV39 の前後で反応列までビット一致する', () => {
    // DV39 前は subculture の差分を region.deltas.knowledgeProfile.subculture に
    // 置いており、合成規則は clamp01(mean + deltaMean) / sd × sdScale だった。
    // ja 側の差分値は一切変えていないので、その旧式を独立に計算した結果と
    // 現行（subcultureByLanguage.ja 経由）は完全に一致しなければならない。
    for (const script of [HIGH_CD, LOW_CD]) {
      for (const typeId of TYPE_IDS) {
        for (const regionId of REGION_IDS) {
          const { type, region } = resolve(typeId, regionId)
          const jaDelta = region.subcultureByLanguage.ja
          const baseSub = type.paramDistributions.knowledgeProfile.subculture

          // 旧式を独立に計算する（合成器を通さない）
          const legacyParams = {
            ...composeAudienceParams(type.paramDistributions, region),
            knowledgeProfile: {
              ...composeAudienceParams(type.paramDistributions, region).knowledgeProfile,
              subculture: {
                mean: Math.min(1, Math.max(0, baseSub.mean + (jaDelta?.deltaMean ?? 0))),
                sd: baseSub.sd * (jaDelta?.sdScale ?? 1),
              },
            },
          }
          const viaLanguage = composeAudienceParams(type.paramDistributions, region, 'ja')
          expect(viaLanguage, `${typeId} × ${regionId} の合成結果`).toEqual(legacyParams)

          const fingerprint = (params: typeof legacyParams) =>
            JSON.stringify(
              runSimulation({
                seed: 1,
                script,
                audienceTypePreset: { ...type, paramDistributions: params },
                audienceRegionPreset: null,
                audienceSize: 40,
                venuePreset: VENUE,
                coeff: defaultCoefficients,
              }).reactions.map((r) => [r.laughed, r.amusement, r.understood]),
            )
          expect(fingerprint(viaLanguage), `${script.id} / ${typeId} × ${regionId} の反応列`).toBe(
            fingerprint(legacyParams),
          )
        }
      }
    }
  }, 120_000)
})
