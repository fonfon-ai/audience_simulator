import { describe, expect, expectTypeOf, it } from 'vitest'
import type { z } from 'zod'
import { audiencePresetSchema, scriptPresetSchema, venuePresetSchema } from '../schemas'
import { generateAudience, seatColumns } from '../simulation/generate/generateAudience'
import { INITIAL_VENUE_STATE } from '../simulation/generate/initialState'
import { instantiateVenue } from '../simulation/generate/instantiateVenue'
import { AUDIENCE_TYPE_PRESETS, findAudienceTypePreset } from '../simulation/presets/audiencePresets'
import { findVenuePreset, VENUE_PRESETS } from '../simulation/presets/venuePresets'
import type {
  AudienceAgent,
  AudiencePreset,
  AudiencePresetParams,
  HumorPreferences,
  NumericDistribution,
  Performer,
  ScriptPreset,
  VenuePreset,
  VenueTraits,
} from '../simulation/models/types'
import { HUMOR_PREFERENCE_KEYS } from '../simulation/models/types'

// ---------------------------------------------------------------------------
// フィクスチャ
// ---------------------------------------------------------------------------

const PERFORMERS: Performer[] = [
  { id: 'prf_a', name: 'ボケ役', role: 'boke', basePopularity: 0.5 },
  { id: 'prf_b', name: 'ツッコミ役', role: 'tsukkomi', basePopularity: 0.8 },
]

const TEST_VENUE: VenueTraits = {
  capacity: 300,
  intimacy: 0.5,
  baselineWarmth: 0.5,
  contextLabel: 'test',
}

/** capacity 9 → 3×3 グリッド（座席・neighbor の決定性テスト用） */
const TINY_VENUE: VenueTraits = {
  capacity: 9,
  intimacy: 0.5,
  baselineWarmth: 0.5,
  contextLabel: 'tiny',
}

function d0(mean: number): NumericDistribution {
  return { mean, sd: 0 }
}

/** 全分布 sd=0・カテゴリ one-hot の一様プリセット（「全員同一属性」テスト用） */
function uniformParams(): AudiencePresetParams {
  return {
    ageBand: { '10s': 0, '20s': 1, '30s': 0, '40s': 0, '50s': 0, '60s+': 0 },
    gender: { female: 0, male: 0, unspecified: 1 },
    comedyExposure: d0(0.5),
    performerFamiliarity: d0(0.6),
    genrePreferences: {
      manzai: d0(0.6),
      conte: d0(0.5),
      pin: d0(0.5),
      rakugo: d0(0.4),
      other: d0(0.5),
    },
    humorPreferences: {
      incongruity: d0(0.6),
      wordplay: d0(0.5),
      relatability: d0(0.6),
      absurdity: d0(0.4),
      aggression: d0(0.3),
      embarrassment: d0(0.4),
      physicality: d0(0.5),
      novelty: d0(0.5),
    },
    knowledgeProfile: { general: d0(0.6), subculture: d0(0.4), wordSense: d0(0.5) },
    comprehensionSpeed: d0(0.55),
    noveltySeeking: d0(0.5),
    empathy: d0(0.55),
    conformity: d0(0.5),
    expressiveness: d0(0.5),
    inhibition: d0(0.45),
    offenseSensitivity: d0(0.45),
    fatigueSensitivity: d0(0.4),
    attentionStability: d0(0.6),
  }
}

const UNIFORM_PRESET: AudiencePreset = {
  id: 'aud_test_uniform',
  name: 'テスト用一様プリセット',
  description: '全分布 sd=0・カテゴリ one-hot（テスト専用）',
  paramDistributions: uniformParams(),
}

/** 実プリセット（sd > 0）。存在しなければテスト自体を失敗させる */
function generalPreset(): AudiencePreset {
  const preset = findAudienceTypePreset('aud_general_theater')
  if (preset === undefined) throw new Error('aud_general_theater が見つかりません')
  return preset
}

function generate(seed: number, size: number, preset = generalPreset()): AudienceAgent[] {
  return generateAudience({ seed, preset, size, performers: PERFORMERS, venue: TEST_VENUE })
}

// ---------------------------------------------------------------------------
// 完了条件（validation_plan 対応）
// ---------------------------------------------------------------------------

describe('generateAudience: 全員同一属性（sd=0）', () => {
  it('全分布 sd=0 で全員の traits が完全一致する', () => {
    const agents = generateAudience({
      seed: 42,
      preset: UNIFORM_PRESET,
      size: 20,
      performers: PERFORMERS,
      venue: TEST_VENUE,
    })
    expect(agents.length).toBe(20)
    const first = agents[0]
    if (first === undefined) throw new Error('unreachable')
    for (const agent of agents) {
      expect(agent.traits).toEqual(first.traits)
    }
    // sd=0 なので値は mean そのもの（clamp の影響なし）
    expect(first.traits.comedyExposure).toBe(0.5)
    expect(first.traits.ageBand).toBe('20s')
    expect(first.traits.gender).toBe('unspecified')
    expect(first.traits.performerFamiliarity).toEqual({ prf_a: 0.6, prf_b: 0.6 })
  })

  it('初期 performerTrust = clamp01(basePopularity × familiarity)（DV10 の暫定 f=恒等）', () => {
    const agents = generateAudience({
      seed: 42,
      preset: UNIFORM_PRESET,
      size: 3,
      performers: PERFORMERS,
      venue: TEST_VENUE,
    })
    const first = agents[0]
    if (first === undefined) throw new Error('unreachable')
    expect(first.state.performerTrust['prf_a']).toBeCloseTo(0.5 * 0.6, 10)
    expect(first.state.performerTrust['prf_b']).toBeCloseTo(0.8 * 0.6, 10)
    expect(first.state.mood).toBe(0.5)
    expect(first.state.memory).toEqual([])
  })
})

describe('generateAudience: seed 再現性', () => {
  it('同一 seed で出力が deep equal になる', () => {
    expect(generate(42, 80)).toEqual(generate(42, 80))
  })

  it('異なる seed で traits に差分が生じる', () => {
    const a = generate(1, 50)
    const b = generate(2, 50)
    expect(a).not.toEqual(b)
    // 具体的に数値 trait が異なることも確認（構造差ではなく値差）
    expect(a[0]?.traits.comedyExposure).not.toBe(b[0]?.traits.comedyExposure)
  })

  it('size を変えても既存 index の agent の traits・座席が変わらない（サブシード検証）', () => {
    const small = generate(42, 50)
    const large = generate(42, 120)
    for (let i = 0; i < 50; i++) {
      const a = small[i]
      const b = large[i]
      if (a === undefined || b === undefined) throw new Error('unreachable')
      expect(b.id).toBe(a.id)
      expect(b.traits).toEqual(a.traits)
      expect(b.seat).toEqual(a.seat)
      expect(b.state).toEqual(a.state)
      // socialNeighbors は占有状況に依存するため対象外（A20）
    }
  })
})

describe('generateAudience: 境界と入力検証', () => {
  it('size=0 は空配列（A10）', () => {
    expect(generate(42, 0)).toEqual([])
  })

  it('size=300（上限）で 300 人生成される', () => {
    const agents = generate(42, 300)
    expect(agents.length).toBe(300)
    expect(agents[299]?.id).toBe('agt_299')
  })

  it('size > capacity は例外（A20）', () => {
    expect(() =>
      generateAudience({
        seed: 42,
        preset: UNIFORM_PRESET,
        size: 10,
        performers: PERFORMERS,
        venue: TINY_VENUE, // capacity 9
      }),
    ).toThrow(/capacity/)
  })

  it('size が負・非整数・301 以上は例外', () => {
    expect(() => generate(42, -1)).toThrow()
    expect(() => generate(42, 1.5)).toThrow()
    expect(() => generate(42, 301)).toThrow()
  })
})

describe('generateAudience: 座席充填と neighbor（A18 / A20）', () => {
  it('row-major で決定的に充填される（capacity 9 → 3 列）', () => {
    expect(seatColumns(9)).toBe(3)
    const agents = generateAudience({
      seed: 7,
      preset: UNIFORM_PRESET,
      size: 5,
      performers: PERFORMERS,
      venue: TINY_VENUE,
    })
    expect(agents.map((a) => a.seat)).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 0 },
      { row: 1, col: 1 },
    ])
  })

  it('socialNeighbors は row±1・col±1 の最大 8 席から空席を除外した agent id', () => {
    const agents = generateAudience({
      seed: 7,
      preset: UNIFORM_PRESET,
      size: 5,
      performers: PERFORMERS,
      venue: TINY_VENUE,
    })
    // grid: 0:(0,0) 1:(0,1) 2:(0,2) / 3:(1,0) 4:(1,1) / 座席5〜8は空席
    expect(agents[0]?.socialNeighbors).toEqual(['agt_001', 'agt_003', 'agt_004'])
    expect(agents[2]?.socialNeighbors).toEqual(['agt_001', 'agt_004'])
    expect(agents[4]?.socialNeighbors).toEqual(['agt_000', 'agt_001', 'agt_002', 'agt_003'])
  })

  it('満席時は中央席に 8 近傍が揃う', () => {
    const agents = generateAudience({
      seed: 7,
      preset: UNIFORM_PRESET,
      size: 9,
      performers: PERFORMERS,
      venue: TINY_VENUE,
    })
    expect(agents[4]?.socialNeighbors).toEqual([
      'agt_000',
      'agt_001',
      'agt_002',
      'agt_003',
      'agt_005',
      'agt_006',
      'agt_007',
      'agt_008',
    ])
  })
})

describe('generateAudience: 既知解（golden vector）と多様性', () => {
  // サンプリング順序・Box-Muller 実装・ストリーム配線の変更を検出するための
  // 既知解固定（rng.test.ts の golden と同趣旨）。意図的にアルゴリズムや
  // サンプリング順序を変更する場合は modelVersion を上げ、期待値を更新すること。
  it('実プリセット + 固定 seed の traits が既知解と一致する（golden）', () => {
    const agents = generate(42, 8)
    expect(agents[0]?.traits).toEqual({
      ageBand: '30s',
      gender: 'female',
      comedyExposure: 0.5252752030253971,
      performerFamiliarity: { prf_a: 0.43556866149424966, prf_b: 0.19235109956153146 },
      genrePreferences: {
        manzai: 0.5364336430923577,
        conte: 0.21585275184704522,
        pin: 0.6598900264197962,
        rakugo: 0.4910085129522978,
        other: 0.25234675144748575,
      },
      humorPreferences: {
        incongruity: 0.7193406844162317,
        wordplay: 0.5284909292129866,
        relatability: 0.5412073878451877,
        absurdity: 0.3952520178054511,
        aggression: 0.06537159858675207,
        embarrassment: 0.559328860988188,
        physicality: 0.4391896473183134,
        novelty: 0.38870942489725674,
      },
      knowledgeProfile: {
        general: 0.4717472201293895,
        subculture: 0.33376790037989496,
        wordSense: 0.37284054302185665,
      },
      comprehensionSpeed: 0.431198495448912,
      noveltySeeking: 0.4909843470970268,
      empathy: 0.7439032224698349,
      conformity: 0.705764345404422,
      expressiveness: 0.4935755943716618,
      inhibition: 0.42958388722591495,
      offenseSensitivity: 0.013074059097251733,
      fatigueSensitivity: 0.32183858980072977,
      attentionStability: 0.666751895692497,
    })
    expect(agents[1]?.traits.comedyExposure).toBe(0.4434763218112708)
    expect(agents[7]?.traits.empathy).toBe(0.7595950848095095)
  })

  it('sd > 0 のプリセットでは agent 間で traits が異なる（index 別サブストリームの配線検証）', () => {
    const agents = generate(42, 10)
    const a = agents[0]
    const b = agents[1]
    if (a === undefined || b === undefined) throw new Error('unreachable')
    expect(a.traits).not.toEqual(b.traits)
    expect(a.traits.comedyExposure).not.toBe(b.traits.comedyExposure)
    // 全 agent が一意（クローン退化の検出）
    const distinct = new Set(agents.map((agent) => agent.traits.comedyExposure))
    expect(distinct.size).toBe(10)
  })

  it('カテゴリサンプリングは重みに概ね比例する（size=300、退化実装の検出）', () => {
    const agents = generate(42, 300)
    const ageCounts = new Map<string, number>()
    const genderCounts = new Map<string, number>()
    for (const agent of agents) {
      ageCounts.set(agent.traits.ageBand, (ageCounts.get(agent.traits.ageBand) ?? 0) + 1)
      genderCounts.set(agent.traits.gender, (genderCounts.get(agent.traits.gender) ?? 0) + 1)
    }
    // 一般劇場客の重み: 20s=0.2, 30s=0.25, 40s=0.25 等 → 複数カテゴリが必ず出現する
    expect(ageCounts.size).toBeGreaterThanOrEqual(4)
    expect(genderCounts.size).toBeGreaterThanOrEqual(2)
    // female の重み 0.5 → 期待 150 人。±50（約 5.7σ）の緩い比例性チェック
    const female = genderCounts.get('female') ?? 0
    expect(female).toBeGreaterThan(100)
    expect(female).toBeLessThan(200)
    // 10s の重み 0.05 → 期待 15 人。多数派（期待 75 の 30s/40s）より確実に少ない
    const teens = ageCounts.get('10s') ?? 0
    expect(teens).toBeGreaterThan(0)
    expect(teens).toBeLessThan(50)
  })

  it('NumericDistribution の min / max がサンプルに適用される（clamp 経路の検証）', () => {
    const params = uniformParams()
    params.comedyExposure = { mean: 0.7, sd: 0.5, min: 0.6, max: 0.8 }
    const preset: AudiencePreset = { ...UNIFORM_PRESET, paramDistributions: params }
    const agents = generateAudience({
      seed: 42,
      preset,
      size: 50,
      performers: PERFORMERS,
      venue: TEST_VENUE,
    })
    const values = agents.map((a) => a.traits.comedyExposure)
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0.6)
      expect(value).toBeLessThanOrEqual(0.8)
    }
    // sd=0.5 は範囲幅 0.2 より十分大きいので、境界へ clamp される agent が必ず出る（A21）
    expect(values.some((v) => v === 0.6 || v === 0.8)).toBe(true)
  })
})

describe('generateAudience: 実プリセットの値域', () => {
  it('数値 trait がすべて [0,1] に収まる（clamp。A21）', () => {
    for (const preset of AUDIENCE_TYPE_PRESETS) {
      const agents = generateAudience({
        seed: 2026,
        preset,
        size: 30,
        performers: PERFORMERS,
        venue: TEST_VENUE,
      })
      for (const agent of agents) {
        const t = agent.traits
        const numericValues = [
          t.comedyExposure,
          ...Object.values(t.performerFamiliarity),
          ...Object.values(t.genrePreferences),
          ...Object.values(t.humorPreferences),
          t.knowledgeProfile.general,
          t.knowledgeProfile.subculture,
          t.knowledgeProfile.wordSense,
          t.comprehensionSpeed,
          t.noveltySeeking,
          t.empathy,
          t.conformity,
          t.expressiveness,
          t.inhibition,
          t.offenseSensitivity,
          t.fatigueSensitivity,
          t.attentionStability,
        ]
        for (const value of numericValues) {
          expect(value).toBeGreaterThanOrEqual(0)
          expect(value).toBeLessThanOrEqual(1)
          expect(Number.isFinite(value)).toBe(true)
        }
      }
    }
  })
})

// ---------------------------------------------------------------------------
// プリセット（8 + 6）とスキーマ適合
// ---------------------------------------------------------------------------

describe('presets: スキーマ適合と一意性', () => {
  it('観客プリセットは 8 種以上で、すべて audiencePresetSchema に適合する', () => {
    // 国別プリセット追加で件数は増えうる（DV34）。下限と全件適合を見る。
    expect(AUDIENCE_TYPE_PRESETS.length).toBeGreaterThanOrEqual(8)
    for (const preset of AUDIENCE_TYPE_PRESETS) {
      const result = audiencePresetSchema.safeParse(preset)
      expect(result.success, `${preset.id}: ${JSON.stringify(result.error?.issues)}`).toBe(true)
    }
    expect(new Set(AUDIENCE_TYPE_PRESETS.map((p) => p.id)).size).toBe(AUDIENCE_TYPE_PRESETS.length)
  })

  it('会場プリセットは 6 種で、すべて venuePresetSchema に適合する', () => {
    expect(VENUE_PRESETS.length).toBe(6)
    for (const preset of VENUE_PRESETS) {
      const result = venuePresetSchema.safeParse(preset)
      expect(result.success, `${preset.id}: ${JSON.stringify(result.error?.issues)}`).toBe(true)
      expect(preset.traits.capacity).toBeLessThanOrEqual(300)
    }
    expect(new Set(VENUE_PRESETS.map((p) => p.id)).size).toBe(6)
  })

  it('JSON 往復（stringify → parse）で改変なくスキーマに適合する（直列化形式の確定）', () => {
    for (const preset of AUDIENCE_TYPE_PRESETS) {
      const roundTripped: unknown = JSON.parse(JSON.stringify(preset))
      const result = audiencePresetSchema.safeParse(roundTripped)
      expect(result.success).toBe(true)
      // parse 結果が元データと同値であること（default / transform による黙った改変の検出）
      if (result.success) expect(result.data).toEqual(preset)
    }
    for (const preset of VENUE_PRESETS) {
      const roundTripped: unknown = JSON.parse(JSON.stringify(preset))
      const result = venuePresetSchema.safeParse(roundTripped)
      expect(result.success).toBe(true)
      if (result.success) expect(result.data).toEqual(preset)
    }
  })

  it('findAudienceTypePreset / findVenuePreset は未知 id に undefined を返す', () => {
    expect(findAudienceTypePreset('aud_unknown')).toBeUndefined()
    expect(findVenuePreset('ven_unknown')).toBeUndefined()
    expect(findAudienceTypePreset('aud_general_theater')?.name).toBe('一般劇場客')
    expect(findVenuePreset('ven_large_hall')?.traits.capacity).toBe(300)
  })
})

describe('instantiateVenue', () => {
  it('roomWarmth の既定は traits.baselineWarmth（DV10）', () => {
    const preset = findVenuePreset('ven_large_hall')
    if (preset === undefined) throw new Error('unreachable')
    const venue = instantiateVenue(preset)
    expect(venue.state.roomWarmth).toBe(preset.traits.baselineWarmth)
    expect(venue.state.recentLaughterLevel).toBe(0)
    expect(venue.state.socialPermissionToLaugh).toBe(INITIAL_VENUE_STATE.socialPermissionToLaugh)
  })

  it('preset.initialState が既定値を上書きする', () => {
    const preset = findVenuePreset('ven_contest_prelim')
    if (preset === undefined) throw new Error('unreachable')
    const venue = instantiateVenue(preset)
    expect(venue.state.socialPermissionToLaugh).toBe(0.35)
    expect(venue.state.collectiveTension).toBe(0.3)
    // 指定していない値は既定
    expect(venue.state.performerMomentum).toBe(INITIAL_VENUE_STATE.performerMomentum)
  })

  it('traits はコピーされ、プリセット本体を共有しない', () => {
    const preset = findVenuePreset('ven_small_warm')
    if (preset === undefined) throw new Error('unreachable')
    const venue = instantiateVenue(preset)
    expect(venue.traits).toEqual(preset.traits)
    expect(venue.traits).not.toBe(preset.traits)
  })
})

// ---------------------------------------------------------------------------
// 型レベル（tsc -b で担保。schemas.test.ts の注意書き参照）
// ---------------------------------------------------------------------------

describe('型レベル: プリセットスキーマとドメイン型の一致', () => {
  it('z.infer が types.ts のプリセット型と一致する', () => {
    expectTypeOf<z.infer<typeof audiencePresetSchema>>().toEqualTypeOf<AudiencePreset>()
    expectTypeOf<z.infer<typeof venuePresetSchema>>().toEqualTypeOf<VenuePreset>()
    expectTypeOf<z.infer<typeof scriptPresetSchema>>().toEqualTypeOf<ScriptPreset>()
  })

  it('HUMOR_PREFERENCE_KEYS は HumorPreferences のキー空間を過不足なく覆う', () => {
    expectTypeOf<(typeof HUMOR_PREFERENCE_KEYS)[number]>().toEqualTypeOf<
      keyof HumorPreferences
    >()
  })
})
