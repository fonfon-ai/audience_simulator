import { describe, expect, it } from 'vitest'
import { composeAudienceParams } from '../simulation/presets/composeAudience'
import { AUDIENCE_PRESETS, findAudiencePreset } from '../simulation/presets/audiencePresets'
import {
  LEGACY_REGION_PRESET_IDS,
  REGION_PRESETS,
  findRegionPreset,
} from '../simulation/presets/regionPresets'
import type {
  AudiencePresetParams,
  DistributionDelta,
  NumericDistribution,
  RegionPreset,
} from '../simulation/models/types'

/** 2 軸化後に「観客タイプ」として残る 8 種（国別 5 種を除いたもの） */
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

function typeParams(id: string): AudiencePresetParams {
  const preset = findAudiencePreset(id)
  if (!preset) throw new Error(`preset missing: ${id}`)
  return preset.paramDistributions
}

const isDist = (v: unknown): v is NumericDistribution =>
  v !== null && typeof v === 'object' && 'mean' in (v as object)

/** 分布を葉として持つ木を平坦化する（'ageBand.10s' 等のカテゴリ重みは対象外） */
function distLeaves(node: unknown, prefix = ''): Map<string, NumericDistribution> {
  const out = new Map<string, NumericDistribution>()
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    const path = prefix === '' ? key : `${prefix}.${key}`
    if (isDist(value)) out.set(path, value)
    else if (value !== null && typeof value === 'object') {
      for (const [k, v] of distLeaves(value, path)) out.set(k, v)
    }
  }
  return out
}

/** 差分側を平坦化する（葉は DistributionDelta） */
function deltaLeaves(node: unknown, prefix = ''): Map<string, DistributionDelta> {
  const out = new Map<string, DistributionDelta>()
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    const path = prefix === '' ? key : `${prefix}.${key}`
    if (value === null || typeof value !== 'object') continue
    const record = value as Record<string, unknown>
    if ('deltaMean' in record || 'sdScale' in record) out.set(path, record as DistributionDelta)
    else for (const [k, v] of deltaLeaves(value, path)) out.set(k, v)
  }
  return out
}

const ALL_COMBOS: { typeId: string; region: RegionPreset }[] = TYPE_IDS.flatMap((typeId) =>
  REGION_PRESETS.map((region) => ({ typeId, region })),
)

describe('composeAudienceParams: 合成規則', () => {
  it('国を指定しなければタイプ側の複製がそのまま返る', () => {
    for (const typeId of TYPE_IDS) {
      expect(composeAudienceParams(typeParams(typeId))).toEqual(typeParams(typeId))
    }
  })

  it('deltaMean は加算され、clamp(0,1) される', () => {
    const base = typeParams('aud_general_theater')
    const composed = composeAudienceParams(base, {
      empathy: { deltaMean: 0.2 },
      conformity: { deltaMean: -0.9 }, // 0.5 - 0.9 = -0.4 → 0 に丸まる
      attentionStability: { deltaMean: 0.9 }, // 0.6 + 0.9 = 1.5 → 1 に丸まる
    })
    expect(composed.empathy.mean).toBeCloseTo(base.empathy.mean + 0.2, 12)
    expect(composed.conformity.mean).toBe(0)
    expect(composed.attentionStability.mean).toBe(1)
  })

  it('sdScale は乗算され、mean には影響しない', () => {
    const base = typeParams('aud_general_theater')
    const composed = composeAudienceParams(base, { empathy: { sdScale: 0.5 } })
    expect(composed.empathy.sd).toBeCloseTo(base.empathy.sd * 0.5, 12)
    expect(composed.empathy.mean).toBe(base.empathy.mean)
  })

  it('負の sdScale は投げる（設計ミスの検出）', () => {
    expect(() =>
      composeAudienceParams(typeParams('aud_general_theater'), { empathy: { sdScale: -1 } }),
    ).toThrow(/sdScale/)
  })

  it('ageBand / gender は国側の担当外でタイプ側がそのまま残る', () => {
    const base = typeParams('aud_tired_weeknight')
    for (const region of REGION_PRESETS) {
      const composed = composeAudienceParams(base, region)
      expect(composed.ageBand).toEqual(base.ageBand)
      expect(composed.gender).toEqual(base.gender)
    }
  })

  it('純関数である: 入力を書き換えず、同じ入力から等しい出力を返す', () => {
    const base = typeParams('aud_wordplay_lovers')
    const before = structuredClone(base)
    const region = findRegionPreset('rgn_us')
    if (!region) throw new Error('region missing')
    const regionBefore = structuredClone(region)

    const a = composeAudienceParams(base, region)
    const b = composeAudienceParams(base, region)

    expect(base).toEqual(before) // タイプ側を書き換えていない
    expect(region).toEqual(regionBefore) // 国側を書き換えていない
    expect(a).toEqual(b) // 決定的（I2 の前提）
    expect(a).not.toBe(b) // 参照を使い回していない
    // 出力の書き換えが入力に波及しない
    a.empathy.mean = 0.123
    expect(base.empathy.mean).toEqual(before.empathy.mean)
  })
})

describe('composeAudienceParams: 旧・絶対値プリセットとの連続性（DV35 の基準を保つ）', () => {
  it('一般劇場客 × 各国 が旧「絶対値の国別プリセット」を再現する', () => {
    for (const [legacyId, regionId] of Object.entries(LEGACY_REGION_PRESET_IDS)) {
      const legacy = findAudiencePreset(legacyId)
      const region = findRegionPreset(regionId)
      if (!legacy || !region) throw new Error(`preset missing: ${legacyId} / ${regionId}`)

      const composed = composeAudienceParams(typeParams('aud_general_theater'), region)
      const expected = distLeaves(legacy.paramDistributions)
      const actual = distLeaves(composed)

      expect(actual.size).toBe(expected.size)
      for (const [path, want] of expected) {
        const got = actual.get(path)
        expect(got, `${legacyId} の ${path}`).toBeDefined()
        // sdScale を比率で書いているため浮動小数の丸めが乗る
        expect(got?.mean, `${legacyId} の ${path}.mean`).toBeCloseTo(want.mean, 12)
        expect(got?.sd, `${legacyId} の ${path}.sd`).toBeCloseTo(want.sd, 12)
      }
      // カテゴリ重みは旧プリセットでも基準のままだった
      expect(composed.ageBand).toEqual(legacy.paramDistributions.ageBand)
      expect(composed.gender).toEqual(legacy.paramDistributions.gender)
    }
  })
})

describe('composeAudienceParams: 8 タイプ × 5 国 = 40 通り', () => {
  it('40 通りすべてが生成でき、重複の無い組み合わせになる', () => {
    expect(ALL_COMBOS.length).toBe(40)
    expect(new Set(ALL_COMBOS.map((c) => `${c.typeId}/${c.region.id}`)).size).toBe(40)
  })

  it('全組み合わせで mean が 0〜1、sd が正、min/max が保たれる', () => {
    for (const { typeId, region } of ALL_COMBOS) {
      const composed = composeAudienceParams(typeParams(typeId), region)
      for (const [path, dist] of distLeaves(composed)) {
        const where = `${typeId} × ${region.id} の ${path}`
        expect(Number.isFinite(dist.mean), where).toBe(true)
        expect(dist.mean, where).toBeGreaterThanOrEqual(0)
        expect(dist.mean, where).toBeLessThanOrEqual(1)
        // sd が 0 になると個人差が消え、集団としての観客の意味が失われる
        expect(dist.sd, where).toBeGreaterThan(0)
        expect(dist.sd, where).toBeLessThanOrEqual(0.5)
      }
    }
  })

  it('退化しない: どの組み合わせでも全フィールドが一方の端に張り付くことはない', () => {
    for (const { typeId, region } of ALL_COMBOS) {
      const means = [...distLeaves(composeAudienceParams(typeParams(typeId), region)).values()].map(
        (d) => d.mean,
      )
      const where = `${typeId} × ${region.id}`
      // 全部 0（何にも反応しない観客）／全部 1（何にでも反応する観客）を排除する
      expect(means.some((m) => m > 0), where).toBe(true)
      expect(means.some((m) => m < 1), where).toBe(true)
      // 分布の広がりが保たれている（定数化していない）
      expect(Math.max(...means) - Math.min(...means), where).toBeGreaterThan(0.2)
    }
  })

  it('clamp で飽和する組み合わせは既知のものだけ（新たな飽和を検出する）', () => {
    // 飽和＝ deltaMean を足した結果が 0 or 1 を越えて丸められた状態。
    // 丸められた点では国どうしの強弱が潰れる（下の単調性テストで厳密比較ができなくなる）。
    // 現状の恣意的初期値でどこが飽和するかを明示的に固定し、値を動かしたときに気づけるようにする。
    const saturated: string[] = []
    for (const { typeId, region } of ALL_COMBOS) {
      const base = distLeaves(typeParams(typeId))
      const composed = distLeaves(composeAudienceParams(typeParams(typeId), region))
      for (const [path, delta] of deltaLeaves(region.deltas)) {
        const raw = (base.get(path)?.mean ?? 0) + (delta.deltaMean ?? 0)
        const got = composed.get(path)?.mean ?? 0
        if (Math.abs(raw - got) > 1e-12) saturated.push(`${typeId} × ${region.id} の ${path}`)
      }
    }
    // 7 件すべてが「もともと端に寄っているタイプ」×「同じ方向へ押す国」の組み合わせ。
    // 加算モデルの境界では避けられない性質で、意味としてはいずれも妥当
    //（例「不条理好き × イギリス」＝ 不条理嗜好が振り切れた観客）。
    // ただしその点では国差が理論値より圧縮されるため、明示的に固定しておく。
    expect(saturated.sort()).toEqual([
      'aud_absurdity_lovers × rgn_gb の humorPreferences.absurdity', // 0.90 + 0.30 = 1.20
      'aud_absurdity_lovers × rgn_in の humorPreferences.absurdity', // 0.90 + 0.15 = 1.05
      'aud_absurdity_lovers × rgn_jp の knowledgeProfile.subculture', // 0.70 + 0.45 = 1.15
      'aud_relatability_lovers × rgn_us の humorPreferences.relatability', // 0.90 + 0.15 = 1.05
      'aud_wordplay_lovers × rgn_cn の humorPreferences.wordplay', // 0.90 + 0.20 = 1.10
      'aud_wordplay_lovers × rgn_jp の knowledgeProfile.wordSense', // 0.85 + 0.20 = 1.05
      'aud_young_heavy × rgn_jp の knowledgeProfile.subculture', // 0.75 + 0.45 = 1.20
    ])
    // 飽和は 40 通り × 全フィールドのうち一握りに留まる（全面的な頭打ちではない）
    expect(saturated.length).toBeLessThan(10)
  })
})

describe('composeAudienceParams: 単調性（国の差分の符号どおりに順序が保たれる）', () => {
  it('deltaMean の符号どおりにタイプ側の値からずれる', () => {
    for (const { typeId, region } of ALL_COMBOS) {
      const base = distLeaves(typeParams(typeId))
      const composed = distLeaves(composeAudienceParams(typeParams(typeId), region))
      for (const [path, delta] of deltaLeaves(region.deltas)) {
        const deltaMean = delta.deltaMean ?? 0
        if (deltaMean === 0) continue
        const from = base.get(path)?.mean ?? 0
        const to = composed.get(path)?.mean ?? 0
        const where = `${typeId} × ${region.id} の ${path}`
        if (deltaMean > 0) expect(to, where).toBeGreaterThanOrEqual(from)
        else expect(to, where).toBeLessThanOrEqual(from)
      }
    }
  })

  it('国どうしの順序が全タイプで一貫する（DV35 の国別傾向が 2 軸化後も成立する条件）', () => {
    // subculture は culturalDependency と対で理解率に効く軸。
    // 「日本 > 中国 > アメリカ = イギリス > インド」という差分の大小関係が、
    // どの観客タイプに重ねても崩れないことを確かめる。
    const order = ['rgn_jp', 'rgn_cn', 'rgn_us', 'rgn_gb', 'rgn_in']
    const deltaOf = (regionId: string) => {
      const region = findRegionPreset(regionId)
      if (!region) throw new Error(`region missing: ${regionId}`)
      return region.deltas.knowledgeProfile?.subculture?.deltaMean ?? 0
    }
    // 前提: 差分そのものが降順に並んでいる
    for (let i = 1; i < order.length; i++) {
      expect(deltaOf(order[i - 1] ?? ''), `${order[i - 1]} > ${order[i]}`).toBeGreaterThanOrEqual(
        deltaOf(order[i] ?? ''),
      )
    }
    // 合成後も全タイプで同じ順序になる
    for (const typeId of TYPE_IDS) {
      const means = order.map((regionId) => {
        const region = findRegionPreset(regionId)
        if (!region) throw new Error(`region missing: ${regionId}`)
        return composeAudienceParams(typeParams(typeId), region).knowledgeProfile.subculture.mean
      })
      for (let i = 1; i < means.length; i++) {
        expect(means[i - 1] ?? 0, `${typeId}: ${order[i - 1]} >= ${order[i]}`).toBeGreaterThanOrEqual(
          means[i] ?? 0,
        )
      }
      // 端どうしは飽和があっても必ず差が残る（国の違いが消えていない）
      expect((means[0] ?? 0) - (means[means.length - 1] ?? 0), typeId).toBeGreaterThan(0.3)
    }
  })

  it('タイプ側の差は国を重ねても保たれる（タイプ軸が国に潰されない）', () => {
    // 「言葉遊び好き」は wordplay 0.9、「ライト層」は 0.4。どの国を重ねても
    // 前者が後者を上回ることを確かめる（案A ならここが壊れていた）。
    for (const region of REGION_PRESETS) {
      const lovers = composeAudienceParams(typeParams('aud_wordplay_lovers'), region)
      const light = composeAudienceParams(typeParams('aud_light'), region)
      expect(
        lovers.humorPreferences.wordplay.mean,
        `${region.id}: 言葉遊び好き > ライト層`,
      ).toBeGreaterThan(light.humorPreferences.wordplay.mean)
    }
  })
})

describe('2 軸化は既存構造に影響しない（段階 1 は型と合成器の追加のみ）', () => {
  it('AUDIENCE_PRESETS は 13 種のまま変わらない', () => {
    expect(AUDIENCE_PRESETS.length).toBe(13)
    expect(AUDIENCE_PRESETS.map((p) => p.id)).toContain('aud_us_general')
  })

  it('REGION_PRESETS は AudiencePreset とは別物で、単体では観客を生成できない', () => {
    expect(REGION_PRESETS.length).toBe(5)
    for (const region of REGION_PRESETS) {
      expect(region).not.toHaveProperty('paramDistributions')
      expect(Object.keys(region.deltas).length).toBeGreaterThan(0)
    }
  })
})
