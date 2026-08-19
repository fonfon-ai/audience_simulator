/**
 * 保存済み設定の 2 軸化移行（docs/deviations.md DV38 段階 3）。
 *
 * 旧形式（`audienceSpec.presetId` 1 個）の設定が、スロット読み込み・JSON import の
 * どちらの経路でも新形式へ持ち上がることと、段階 1+2 のレビューで追加した
 * 入力ガード（NaN / `deltas` 欠落）が**永続化のラウンドトリップでも効く**ことを確かめる。
 */
import { describe, expect, it } from 'vitest'
import {
  MIGRATED_REGION_ID_FOR_LEGACY_TYPE,
  migrateAudienceSpec,
  migrateSimulationConfig,
} from '../schemas/migrateConfig'
import {
  distributionDeltaSchema,
  regionPresetDeltasSchema,
  regionPresetSchema,
} from '../schemas/presets'
import { validateSimulationConfig } from '../schemas'
import { composeAudienceParams } from '../simulation/presets/composeAudience'
import {
  AUDIENCE_TYPE_PRESETS,
  LEGACY_ABSOLUTE_REGION_PRESETS,
  findAudienceTypePreset,
  findLegacyAbsoluteRegionPreset,
} from '../simulation/presets/audiencePresets'
import { runSimulation } from '../simulation/runSimulation'
import { defaultCoefficients } from '../simulation/models/coefficients'
import { findVenuePreset } from '../simulation/presets/venuePresets'
import { LEGACY_REGION_PRESET_IDS, findRegionPreset } from '../simulation/presets/regionPresets'
import { importConfigJson, exportConfigJson } from '../features/setup/configIo'
import { loadSlotRaw, saveSlot, type StorageLike } from '../features/setup/storage'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'
import type {
  AudiencePreset,
  RegionPreset,
  SimulationConfig,
  VenuePreset,
} from '../simulation/models/types'
import { stripCultureMapDeltas } from './helpers/cultureMapLayers'

function requireVenue(id: string): VenuePreset {
  const venue = findVenuePreset(id)
  if (!venue) throw new Error(`venue missing: ${id}`)
  return venue
}

/** テスト用のメモリ Storage（storage.test.ts と同じ考え方） */
function memoryStore(): StorageLike {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v)
    },
    removeItem: (k) => {
      map.delete(k)
    },
    key: (i) => [...map.keys()][i] ?? null,
  }
}

/** 旧形式の設定（presetId 1 個） */
function legacyConfig(presetId: string): Record<string, unknown> {
  const base = makeDefaultConfig()
  return {
    schemaVersion: 1,
    seed: base.seed,
    script: SCRIPT_PRESET_RUSUBAN.script,
    audienceSpec: { presetId, size: 40 },
    venuePresetId: 'ven_small_warm',
    tickSeconds: 0.25,
  }
}

describe('migrateAudienceSpec: 旧 presetId から 2 軸へ', () => {
  it('旧・国別 5 種は「一般劇場客 × 該当国」になる', () => {
    for (const [legacyId, regionId] of Object.entries(LEGACY_REGION_PRESET_IDS)) {
      expect(migrateAudienceSpec({ presetId: legacyId, size: 40 })).toEqual({
        typePresetId: 'aud_general_theater',
        regionPresetId: regionId,
        size: 40,
      })
    }
  })

  it('旧・国別 5 種の移行先が元の分布を再現する（DV35 の基準を保つ）', () => {
    for (const [legacyId, regionId] of Object.entries(LEGACY_REGION_PRESET_IDS)) {
      const legacy = findLegacyAbsoluteRegionPreset(legacyId)
      const type = findAudienceTypePreset('aud_general_theater')
      const region = findRegionPreset(regionId)
      if (!legacy || !type || !region) throw new Error(`preset missing: ${legacyId}`)
      // 旧プリセットは「日本語文脈への親しみ」だったので ja 文脈で比較する（DV39）。
      // Culture Map 層は剥がす（`deltas` が旧プリセットの引き算であることの主張なので。
      // 剥がさない本番経路との差は下の「Culture Map 層で意図的に離れる」で押さえる）
      const composed = composeAudienceParams(
        type.paramDistributions,
        stripCultureMapDeltas(region),
        'ja',
      )
      // 差分は引き算で作ったため厳密一致はしない（浮動小数の丸め）
      expect(composed.knowledgeProfile.subculture.mean).toBeCloseTo(
        legacy.paramDistributions.knowledgeProfile.subculture.mean,
        12,
      )
      expect(composed.expressiveness.mean).toBeCloseTo(
        legacy.paramDistributions.expressiveness.mean,
        12,
      )
    }
  })

  it('旧・タイプ 8 種は「該当タイプ × 日本」になる', () => {
    expect(migrateAudienceSpec({ presetId: 'aud_young_heavy', size: 20 })).toEqual({
      typePresetId: 'aud_young_heavy',
      regionPresetId: MIGRATED_REGION_ID_FOR_LEGACY_TYPE,
      size: 20,
    })
    expect(MIGRATED_REGION_ID_FOR_LEGACY_TYPE).toBeNull()
  })

  it('未知の id はそのまま通し、id 検証側で落とす（移行が握りつぶさない）', () => {
    expect(migrateAudienceSpec({ presetId: 'aud_does_not_exist', size: 40 })).toEqual({
      typePresetId: 'aud_does_not_exist',
      regionPresetId: MIGRATED_REGION_ID_FOR_LEGACY_TYPE,
      size: 40,
    })
  })

  it('新形式はそのまま素通しする（二重適用しない）', () => {
    const already = { typePresetId: 'aud_light', regionPresetId: 'rgn_us', size: 10 }
    expect(migrateAudienceSpec(already)).toBe(already)
    expect(migrateSimulationConfig({ audienceSpec: already })).toEqual({ audienceSpec: already })
  })

  it('overrides など他のフィールドは保たれる', () => {
    const migrated = migrateAudienceSpec({
      presetId: 'aud_light',
      size: 30,
      overrides: { empathy: { mean: 0.9, sd: 0.1 } },
    }) as Record<string, unknown>
    expect(migrated.overrides).toEqual({ empathy: { mean: 0.9, sd: 0.1 } })
    expect(migrated.typePresetId).toBe('aud_light')
  })
})

describe('移行が旧 result を再現する（product_spec §4 再現性原則）', () => {
  const VENUE = requireVenue('ven_large_hall')
  const SEEDS = [1, 2]

  /** 反応列の指紋。集約指標だけでなく個々の反応まで一致するかを見る */
  function fingerprint(type: AudiencePreset, region: RegionPreset | null): string {
    return JSON.stringify(
      SEEDS.map((seed) =>
        runSimulation({
          seed,
          script: SCRIPT_PRESET_RUSUBAN.script,
          audienceTypePreset: type,
          audienceRegionPreset: region,
          audienceSize: 40,
          venuePreset: VENUE,
          coeff: defaultCoefficients,
        }).reactions.map((r) => [r.laughed, r.amusement, r.understood]),
      ),
    )
  }

  /** 移行規則を実際に通して (タイプ, 国) を解決する */
  function resolveMigrated(legacyPresetId: string): {
    type: AudiencePreset
    region: RegionPreset | null
  } {
    const spec = migrateAudienceSpec({ presetId: legacyPresetId, size: 40 }) as {
      typePresetId: string
      regionPresetId: string | null
    }
    const type = findAudienceTypePreset(spec.typePresetId)
    if (!type) throw new Error(`type missing: ${spec.typePresetId}`)
    const region = spec.regionPresetId === null ? null : (findRegionPreset(spec.regionPresetId) ?? null)
    return { type, region }
  }

  it('旧タイプ 8 種は移行後も反応列までビット一致する', () => {
    // 旧 8 種は「文化を特定しない」設定だったので、移行先は国 null でなければならない。
    // rgn_jp に寄せると subculture が +0.45 され理解率が最大 +3.04pp 変わる（DV38）。
    for (const legacy of AUDIENCE_TYPE_PRESETS) {
      const before = fingerprint(legacy, null)
      const { type, region } = resolveMigrated(legacy.id)
      expect(region, `${legacy.id} の移行先は「未指定」であること`).toBeNull()
      expect(fingerprint(type, region), `${legacy.id} の反応列`).toBe(before)
    }
  }, 60_000)

  it('旧・国別 5 種は移行後も集約指標が一致する', () => {
    // こちらは差分を引き算で作った都合で浮動小数の最終桁がずれうるため、
    // 反応列ではなく理解率・表出率で見る（DV38 段階 2 で調査済み）。
    for (const legacy of LEGACY_ABSOLUTE_REGION_PRESETS) {
      const run = (type: AudiencePreset, region: RegionPreset | null) => {
        const r = runSimulation({
          seed: 1,
          script: SCRIPT_PRESET_RUSUBAN.script,
          audienceTypePreset: type,
          audienceRegionPreset: region,
          audienceSize: 40,
          venuePreset: VENUE,
          coeff: defaultCoefficients,
        })
        return {
          comprehension:
            r.eventMetrics.reduce((s, m) => s + (m.comprehensionRate ?? 0), 0) / r.eventMetrics.length,
          expression: r.reactions.filter((x) => x.laughed).length / r.reactions.length,
        }
      }
      const before = run(legacy, null)
      const { type, region } = resolveMigrated(legacy.id)
      expect(region?.id, `${legacy.id} の移行先の国`).toBe(LEGACY_REGION_PRESET_IDS[legacy.id])
      // 一致の主張は `deltas` 層について。Culture Map 層は意図して結果を動かす（次のテスト）
      const after = run(type, region === null ? null : stripCultureMapDeltas(region))
      expect(after.comprehension, `${legacy.id} の理解率`).toBeCloseTo(before.comprehension, 10)
      expect(after.expression, `${legacy.id} の表出率`).toBeCloseTo(before.expression, 10)
    }
  }, 60_000)

  /**
   * **オーナー判断事項（マージ前提条件）。**
   *
   * 旧・国別 5 種を保存したスロットを開き直すと、移行先の国が Culture Map 層を
   * 持つようになったため**結果が変わる**。product_spec §4 の再現性は modelVersion に
   * 紐づくので、この変化は **MODEL_VERSION を上げた場合にのみ許される**。
   * このブランチを main にマージするなら 0.8.0 への引き上げが必須になる。
   *
   * ここでは「どれだけ変わるか」を golden として固定し、後段（段階 3・4）で
   * 別のフィールドが増えたときにこの数値が動くことに気づけるようにする。
   */
  it('Culture Map 層により旧・国別 5 種の再現が意図的に崩れる（MODEL_VERSION 前提）', () => {
    const expected: Record<string, { withoutLayer: number; withLayer: number }> = {
      aud_jp_general: { withoutLayer: 0.2062, withLayer: 0.1338 }, // -7.2pp
      aud_us_general: { withoutLayer: 0.25, withLayer: 0.2412 }, // -0.9pp（deltas 側が既に主張済み）
      aud_gb_general: { withoutLayer: 0.1187, withLayer: 0.1825 }, // +6.4pp（段階2で符号が反転した国）
      aud_cn_general: { withoutLayer: 0.1775, withLayer: 0.1437 }, // -3.4pp
      // インドは Culture Map の対象外なので 1 ビットも動かない（層の分離の負のコントロール）
      aud_in_general: { withoutLayer: 0.2775, withLayer: 0.2775 },
    }
    for (const legacy of LEGACY_ABSOLUTE_REGION_PRESETS) {
      const { type, region } = resolveMigrated(legacy.id)
      if (!region) throw new Error(`region missing: ${legacy.id}`)
      const run = (r: RegionPreset) => {
        const result = runSimulation({
          seed: 1,
          script: SCRIPT_PRESET_RUSUBAN.script,
          audienceTypePreset: type,
          audienceRegionPreset: r,
          audienceSize: 40,
          venuePreset: VENUE,
          coeff: defaultCoefficients,
        })
        return result.reactions.filter((x) => x.laughed).length / result.reactions.length
      }
      const want = expected[legacy.id]
      if (!want) throw new Error(`expectation missing: ${legacy.id}`)
      expect(run(stripCultureMapDeltas(region)), `${legacy.id} 層なし`).toBeCloseTo(
        want.withoutLayer,
        3,
      )
      expect(run(region), `${legacy.id} 層あり`).toBeCloseTo(want.withLayer, 3)
    }
  }, 60_000)
})

describe('移行が実際の永続化経路で効く', () => {
  it('旧形式の JSON import が新形式として検証を通る', () => {
    const result = importConfigJson(JSON.stringify(legacyConfig('aud_us_general')))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.audienceSpec).toMatchObject({
      typePresetId: 'aud_general_theater',
      regionPresetId: 'rgn_us',
    })
    expect('presetId' in result.data.audienceSpec).toBe(false)
  })

  it('旧形式で保存されたスロットが読み込み時に移行される', () => {
    const store = memoryStore()
    // 旧バージョンが書いた状態を再現する（storage は生の JSON を保存するだけ）
    store.setItem(
      'cas:slot:old',
      JSON.stringify({ savedAt: '2026-01-01T00:00:00.000Z', config: legacyConfig('aud_tired_weeknight') }),
    )
    const raw = loadSlotRaw('old', store)
    const result = validateSimulationConfig(raw)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.audienceSpec).toMatchObject({
      typePresetId: 'aud_tired_weeknight',
      regionPresetId: null,
    })
  })

  it('書き出しは常に新形式になる（往復して形が変わらない）', () => {
    const store = memoryStore()
    const config = makeDefaultConfig()
    saveSlot('new', config, store)
    const back = validateSimulationConfig(loadSlotRaw('new', store))
    expect(back.ok).toBe(true)
    if (!back.ok) return
    expect(back.data.audienceSpec.typePresetId).toBe(config.audienceSpec.typePresetId)
    expect(back.data.audienceSpec.regionPresetId).toBe(config.audienceSpec.regionPresetId)

    const roundTripped = importConfigJson(exportConfigJson(back.data))
    expect(roundTripped.ok).toBe(true)
    if (!roundTripped.ok) return
    expect(roundTripped.data).toEqual(back.data)
  })

  it('未知の国 id は検証で弾かれる（移行後も id は検証される）', () => {
    const config = makeDefaultConfig() as SimulationConfig
    const broken = {
      ...config,
      audienceSpec: { ...config.audienceSpec, regionPresetId: '' },
    }
    expect(validateSimulationConfig(broken).ok).toBe(false)
  })
})

describe('レビュー指摘のガードが永続化ラウンドトリップでも効く', () => {
  // 段階 1+2 のレビューで見つかった 2 件:
  //   F1: `sdScale < 0` は NaN を捕まえられない（NaN < 0 は false）
  //   F3: `deltas` キーが欠けると国の寄与が黙って消える
  // どちらも「型を通っていない値」＝永続化から復元した値で踏む経路なので、
  // 実際に JSON を往復させて zod スキーマが拒否することを確かめる。

  it('NaN は JSON 化の時点で null になり、スキーマが拒否する', () => {
    const withNaN = { deltaMean: NaN, sdScale: 0.5 }
    // JSON は NaN を表現できないため null になる（静かに壊れる典型）
    const roundTripped: unknown = JSON.parse(JSON.stringify(withNaN))
    expect(roundTripped).toEqual({ deltaMean: null, sdScale: 0.5 })
    expect(distributionDeltaSchema.safeParse(roundTripped).success).toBe(false)
    // 直接 NaN を渡した場合も拒否する（zod 4 の z.number() は NaN を通さない）
    expect(distributionDeltaSchema.safeParse(withNaN).success).toBe(false)
    expect(distributionDeltaSchema.safeParse({ sdScale: Infinity }).success).toBe(false)
    expect(distributionDeltaSchema.safeParse({ sdScale: -0.1 }).success).toBe(false)
    // 正常値は通る
    expect(distributionDeltaSchema.safeParse({ deltaMean: -0.2, sdScale: 0.6 }).success).toBe(true)
  })

  it('deltas キーが欠けた RegionPreset をスキーマが拒否する', () => {
    const region = findRegionPreset('rgn_us')
    if (!region) throw new Error('region missing')
    expect(regionPresetSchema.safeParse(region).success).toBe(true)

    // JSON.stringify は undefined のフィールドを落とす＝キーごと消える
    const lost: unknown = JSON.parse(
      JSON.stringify({ id: region.id, name: region.name, description: region.description, deltas: undefined }),
    )
    expect(Object.keys(lost as object)).not.toContain('deltas')
    expect(regionPresetSchema.safeParse(lost).success).toBe(false)

    // JSON.parse は null を生む
    expect(regionPresetSchema.safeParse({ ...region, deltas: null }).success).toBe(false)
  })

  it('合成器側のガードも同じ入力を拒否する（スキーマと二重に塞ぐ）', () => {
    const type = findAudienceTypePreset('aud_general_theater')
    if (!type) throw new Error('preset missing')
    const params = type.paramDistributions
    expect(() => composeAudienceParams(params, { empathy: { sdScale: NaN } })).toThrow(/sdScale/)
    expect(() => composeAudienceParams(params, { empathy: { deltaMean: NaN } })).toThrow(/deltaMean/)
    const lostDeltas = { id: 'rgn_x', name: 'x', description: 'x' } as never
    expect(() => composeAudienceParams(params, lostDeltas)).toThrow(/未知のキー/)
  })

  it('全 5 国の差分がスキーマ検証と JSON 往復を通る', () => {
    for (const regionId of Object.values(LEGACY_REGION_PRESET_IDS)) {
      const region = findRegionPreset(regionId)
      if (!region) throw new Error(`region missing: ${regionId}`)
      expect(regionPresetDeltasSchema.safeParse(region.deltas).success, regionId).toBe(true)
      const roundTripped: unknown = JSON.parse(JSON.stringify(region))
      const parsed = regionPresetSchema.safeParse(roundTripped)
      expect(parsed.success, regionId).toBe(true)
      // 往復しても差分の値が変わらない
      expect(roundTripped).toEqual(region)
    }
  })

  it('ageBand / gender を差分に書くとスキーマが拒否する（国側の担当外）', () => {
    expect(regionPresetDeltasSchema.safeParse({ ageBand: { '20s': 0.5 } }).success).toBe(false)
    expect(regionPresetDeltasSchema.safeParse({ gender: { male: 0.5 } }).success).toBe(false)
  })
})
