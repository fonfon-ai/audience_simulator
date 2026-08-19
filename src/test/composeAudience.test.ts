import { describe, expect, it } from 'vitest'
import { composeAudienceParams } from '../simulation/presets/composeAudience'
import {
  AUDIENCE_TYPE_PRESETS,
  LEGACY_ABSOLUTE_REGION_PRESETS,
  findAudienceTypePreset,
  findLegacyAbsoluteRegionPreset,
} from '../simulation/presets/audiencePresets'
import {
  LEGACY_REGION_PRESET_IDS,
  REGION_PRESETS,
  findRegionPreset,
} from '../simulation/presets/regionPresets'
import type {
  AudiencePresetParams,
  NumericDistribution,
  RegionPreset,
} from '../simulation/models/types'
import {
  effectiveDeltaLeaves,
  flattenDeltas,
  stripCultureMapDeltas,
} from './helpers/cultureMapLayers'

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
  const preset = findAudienceTypePreset(id)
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

  it('NaN / Infinity の差分は投げる（NaN は sdScale < 0 では捕まらない）', () => {
    const base = typeParams('aud_general_theater')
    // `NaN < 0` は false なので、下限チェックだけでは NaN がすり抜けて
    // 観客の trait が NaN のままシミュレーションが走ってしまう
    expect(() => composeAudienceParams(base, { empathy: { sdScale: NaN } })).toThrow(/sdScale/)
    expect(() => composeAudienceParams(base, { empathy: { sdScale: Infinity } })).toThrow(/sdScale/)
    expect(() => composeAudienceParams(base, { empathy: { deltaMean: NaN } })).toThrow(/deltaMean/)
    expect(() => composeAudienceParams(base, { empathy: { deltaMean: Infinity } })).toThrow(
      /deltaMean/,
    )
    // 有限値は通る（ガードが効きすぎていないこと）
    expect(() => composeAudienceParams(base, { empathy: { sdScale: 0, deltaMean: -1 } })).not.toThrow()
  })

  it('国に null を渡しても「国を選ばない」として扱う（永続化のラウンドトリップ対策）', () => {
    // JSON.stringify は undefined のフィールドを落とし、JSON.parse は null を生む
    const base = typeParams('aud_light')
    expect(composeAudienceParams(base, null)).toEqual(base)
    expect(composeAudienceParams(base, undefined)).toEqual(base)
  })

  it('deltas を失った RegionPreset は黙って無視せず投げる', () => {
    const base = typeParams('aud_light')
    // `{id, name, description}` は差分キーを 1 つも持たないため、素朴に
    // RegionPresetDeltas とみなすと「国の寄与ゼロ」で正常終了してしまう
    const brokenShape = { id: 'rgn_x', name: 'x', description: 'x' } as unknown as RegionPreset
    expect(() => composeAudienceParams(base, brokenShape)).toThrow(/未知のキー/)
    const nullDeltas = { id: 'rgn_x', name: 'x', description: 'x', deltas: null } as unknown as RegionPreset
    expect(() => composeAudienceParams(base, nullDeltas)).toThrow(/deltas/)
  })

  it('ageBand / gender は国側の担当外でタイプ側がそのまま残る', () => {
    const base = typeParams('aud_tired_weeknight')
    for (const region of REGION_PRESETS) {
      const composed = composeAudienceParams(base, region)
      expect(composed.ageBand).toEqual(base.ageBand)
      expect(composed.gender).toEqual(base.gender)
    }
  })

  it('40 通り全葉が clamp01(type.mean + deltaMean) / type.sd × sdScale に一致する', () => {
    // 合成規則そのものを 40 通り全葉で固定する。これが無いと、
    // 「一般劇場客 × 各国 が旧プリセットを再現する」1 本だけが実質的な正解データに
    // なってしまい（ミューテーション 22 件中 15 件をそのテストが単独でキルしていた）、
    // 一般劇場客＝基準分布であるがゆえに **他 7 タイプの合成値を固定するものが無い**
    // という単一障害点ができる。実際、あるフィールドが引数のタイプではなく基準分布を
    // 読んでしまう変異は旧テストをすり抜けた。
    for (const { typeId, region } of ALL_COMBOS) {
      const base = distLeaves(typeParams(typeId))
      const composed = distLeaves(composeAudienceParams(typeParams(typeId), region))
      // 期待値の出所は `deltas` ではなく**実効差分**（Culture Map 層で上書きした後）
      const deltas = effectiveDeltaLeaves(region)
      expect(composed.size, `${typeId} × ${region.id} の葉数`).toBe(base.size) // 葉が落ちていない
      for (const [path, b] of base) {
        const got = composed.get(path)
        const delta = deltas.get(path)
        const where = `${typeId} × ${region.id} の ${path}`
        expect(got?.mean, `${where}.mean`).toBeCloseTo(
          Math.min(1, Math.max(0, b.mean + (delta?.deltaMean ?? 0))),
          12,
        )
        expect(got?.sd, `${where}.sd`).toBeCloseTo(b.sd * (delta?.sdScale ?? 1), 12)
      }
    }
  })

  it('出力は入力とオブジェクトを 1 つも共有しない', () => {
    // 「純関数である」の書き換え検査は `a.empathy.mean` しか触っておらず、
    // **ageBand / gender に届いていなかった**（スプレッドを外す変異が生き残った）。
    // 到達可能な全オブジェクト参照を集合で突き合わせる。
    const refs = (node: unknown, acc = new Set<object>()): Set<object> => {
      if (node === null || typeof node !== 'object') return acc
      acc.add(node as object)
      for (const v of Object.values(node as Record<string, unknown>)) refs(v, acc)
      return acc
    }
    for (const typeId of TYPE_IDS) {
      const base = typeParams(typeId)
      const inputRefs = refs(base)
      for (const region of [undefined, ...REGION_PRESETS]) {
        for (const node of refs(composeAudienceParams(base, region))) {
          expect(inputRefs.has(node), `${typeId} × ${region?.id ?? '国なし'}`).toBe(false)
        }
      }
    }
  })

  it('min / max はタイプ側の指定がそのまま引き継がれる', () => {
    // 同梱プリセットは min/max を 1 つも設定していないため、この引き継ぎは
    // 実データでは一度も通らない（削除しても全テストが通ってしまう）。合成器の
    // 契約ではあるので、合成用の入力を作って明示的に押さえる。
    const base = structuredClone(typeParams('aud_general_theater'))
    base.empathy = { mean: 0.5, sd: 0.2, min: 0.1, max: 0.9 }
    const composed = composeAudienceParams(base, { empathy: { deltaMean: 0.25, sdScale: 0.5 } })
    expect(composed.empathy).toEqual({ mean: 0.75, sd: 0.1, min: 0.1, max: 0.9 })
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

describe('composeAudienceParams: subculture の言語依存（DV39）', () => {
  it('同じ国でも台本の言語で subculture が変わる', () => {
    const base = typeParams('aud_general_theater')
    const sub = (regionId: string, lang: string | undefined) => {
      const region = findRegionPreset(regionId)
      if (!region) throw new Error(`region missing: ${regionId}`)
      return composeAudienceParams(base, region, lang).knowledgeProfile.subculture.mean
    }
    // 日本語台本では日本が最も高く、英語台本では米英が最も高い
    expect(sub('rgn_jp', 'ja')).toBeGreaterThan(sub('rgn_us', 'ja'))
    expect(sub('rgn_us', 'en')).toBeGreaterThan(sub('rgn_jp', 'en'))
    expect(sub('rgn_gb', 'en')).toBeGreaterThan(sub('rgn_jp', 'en'))
    // 具体値（タイプ基準 0.40 に対する差分の適用結果）
    expect(sub('rgn_jp', 'ja')).toBeCloseTo(0.85, 12)
    expect(sub('rgn_jp', 'en')).toBeCloseTo(0.2, 12)
    expect(sub('rgn_us', 'ja')).toBeCloseTo(0.2, 12)
    expect(sub('rgn_us', 'en')).toBeCloseTo(0.85, 12)
  })

  it('言語を渡さない / 未収録の言語なら差分なし（タイプ側のまま）', () => {
    const base = typeParams('aud_general_theater')
    const region = findRegionPreset('rgn_jp')
    if (!region) throw new Error('region missing')
    const baseline = base.knowledgeProfile.subculture
    for (const lang of [undefined, 'fr', 'zh', '']) {
      const got = composeAudienceParams(base, region, lang).knowledgeProfile.subculture
      expect(got.mean, `lang=${String(lang)}`).toBe(baseline.mean)
      expect(got.sd, `lang=${String(lang)}`).toBe(baseline.sd)
    }
  })

  it('subculture 以外の差分は言語で変わらない', () => {
    const base = typeParams('aud_general_theater')
    const region = findRegionPreset('rgn_us')
    if (!region) throw new Error('region missing')
    const ja = composeAudienceParams(base, region, 'ja')
    const en = composeAudienceParams(base, region, 'en')
    for (const [path, dist] of distLeaves(ja)) {
      if (path === 'knowledgeProfile.subculture') continue
      expect(distLeaves(en).get(path), path).toEqual(dist)
    }
    expect(en.knowledgeProfile.subculture).not.toEqual(ja.knowledgeProfile.subculture)
  })

  it('全 5 国が ja / en の両方を持ち、値が 0〜1 に収まる', () => {
    const base = typeParams('aud_general_theater')
    for (const region of REGION_PRESETS) {
      for (const lang of ['ja', 'en']) {
        expect(region.subcultureByLanguage[lang], `${region.id} の ${lang}`).toBeDefined()
        const mean = composeAudienceParams(base, region, lang).knowledgeProfile.subculture.mean
        expect(mean, `${region.id} × ${lang}`).toBeGreaterThanOrEqual(0)
        expect(mean, `${region.id} × ${lang}`).toBeLessThanOrEqual(1)
      }
    }
  })
})

describe('composeAudienceParams: 旧・絶対値プリセットとの連続性（DV35 の基準を保つ）', () => {
  it('一般劇場客 × 各国 が旧「絶対値の国別プリセット」を再現する', () => {
    for (const [legacyId, regionId] of Object.entries(LEGACY_REGION_PRESET_IDS)) {
      const legacy = findLegacyAbsoluteRegionPreset(legacyId)
      const region = findRegionPreset(regionId)
      if (!legacy || !region) throw new Error(`preset missing: ${legacyId} / ${regionId}`)

      // 旧・絶対値プリセットは「日本語文脈への親しみ」を表していたので、
      // その再現には ja 台本という文脈が要る（DV39 で subculture が言語依存になった）
      //
      // **Culture Map 層は剥がして比較する。** 再現の主張は「`deltas` が旧プリセットから
      // 機械的に引き算して作られている」ことについてのものであり、Culture Map 層は
      // その上に**意図して別の主張を重ねる**ものだから（下のテストで差分を明示する）。
      const composed = composeAudienceParams(
        typeParams('aud_general_theater'),
        stripCultureMapDeltas(region),
        'ja',
      )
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

  it('Culture Map 層が旧プリセットから動かす葉は、宣言した葉だけ', () => {
    // 上のテストが「Culture Map 層を剥がして」比較している以上、剥がさない本番経路が
    // 旧プリセットからどれだけ離れたかを別に押さえないと、**離れ方が野放しになる**。
    // 変わってよいのは各国が cultureMapDeltas で宣言した葉だけ、というのが本番側の契約。
    for (const [legacyId, regionId] of Object.entries(LEGACY_REGION_PRESET_IDS)) {
      const region = findRegionPreset(regionId)
      if (!region) throw new Error(`preset missing: ${regionId}`)
      const declared = new Set(flattenDeltas(region.cultureMapDeltas).keys())
      const withLayer = distLeaves(composeAudienceParams(typeParams('aud_general_theater'), region, 'ja'))
      const without = distLeaves(
        composeAudienceParams(typeParams('aud_general_theater'), stripCultureMapDeltas(region), 'ja'),
      )
      const changed = [...withLayer]
        .filter(([path, dist]) => {
          const other = without.get(path)
          return other === undefined || other.mean !== dist.mean || other.sd !== dist.sd
        })
        .map(([path]) => path)
      expect(changed.filter((path) => !declared.has(path)), legacyId).toEqual([])
    }
  })
})

describe('composeAudienceParams: 8 タイプ × 5 国 = 40 通り', () => {
  it('40 通りすべてが生成でき、重複の無い組み合わせになる', () => {
    expect(ALL_COMBOS.length).toBe(40)
    expect(new Set(ALL_COMBOS.map((c) => `${c.typeId}/${c.region.id}`)).size).toBe(40)
  })

  it('合成器が持つ差分キー一覧が AudiencePresetParams と一致する', () => {
    // composeAudience.ts の DELTA_FIELD_KEYS は「壊れた入力を弾く」ための実行時集合。
    // 型（Exclude<keyof AudiencePresetParams, 'ageBand' | 'gender'>）とずれると
    // 正しい差分を未知キー扱いで弾いてしまうため、機械的に突き合わせる。
    const fromType = Object.keys(typeParams('aud_general_theater')).filter(
      (key) => key !== 'ageBand' && key !== 'gender',
    )
    // 全 5 国の差分キーは必ずこの集合に含まれる
    for (const region of REGION_PRESETS) {
      for (const key of Object.keys(region.deltas)) {
        expect(fromType, `${region.id} の ${key}`).toContain(key)
      }
    }
    // 未知キーは弾かれる（DELTA_FIELD_KEYS が実際に効いていること）
    expect(() =>
      composeAudienceParams(typeParams('aud_general_theater'), {
        ageBand: {},
      } as never),
    ).toThrow(/未知のキー/)
  })

  it('全組み合わせで sd が正で暴れない', () => {
    // mean が [0,1] に入ることは表明しない。`clamp01` が mean に対する最後の演算なので
    // **構成上恒真**であり、実装の最終行を書き写すだけでバグを 1 つも検出しない
    // （ミューテーションテストでの限界キル数 0）。clamp の効きは
    // 「deltaMean は加算され、clamp(0,1) される」と「40 通り全葉が式どおり」が見る。
    for (const { typeId, region } of ALL_COMBOS) {
      const composed = composeAudienceParams(typeParams(typeId), region)
      for (const [path, dist] of distLeaves(composed)) {
        const where = `${typeId} × ${region.id} の ${path}`
        expect(Number.isFinite(dist.sd), where).toBe(true)
        // sd が 0 になると個人差が消え、集団としての観客の意味が失われる
        expect(dist.sd, where).toBeGreaterThan(0)
        // 上限は「桁が飛んでいないか」のサニティ。実測最大 0.20 に合わせて締めると
        // 分布の縁へのフィットになるため、あえて緩いままにしている。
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
      const composed = distLeaves(composeAudienceParams(typeParams(typeId), region, 'ja'))
      const deltas = effectiveDeltaLeaves(region)
      const subcultureDelta = region.subcultureByLanguage.ja
      if (subcultureDelta !== undefined) deltas.set('knowledgeProfile.subculture', subcultureDelta)
      for (const [path, delta] of deltas) {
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
  })

  it('国どうしが同値に潰れる (タイプ, フィールド) は既知のものだけ', () => {
    // 上の飽和一覧は「clamp で値が丸められたか」しか見ておらず、
    // **raw がちょうど 1.0 の場合を取りこぼす**（丸められていないので差が出ない）。
    // だが DV38 が本当に問題にしているのは「国の違いが消えること」なので、
    // 素の差分が違うのに合成後 mean が一致してしまう組を直接検出する。
    const collapsed: string[] = []
    for (const typeId of TYPE_IDS) {
      const base = distLeaves(typeParams(typeId))
      for (const path of base.keys()) {
        const byRegion = REGION_PRESETS.map((region) => ({
          id: region.id,
          delta:
            path === 'knowledgeProfile.subculture'
              ? (region.subcultureByLanguage.ja?.deltaMean ?? 0)
              : (effectiveDeltaLeaves(region).get(path)?.deltaMean ?? 0),
          mean:
            distLeaves(composeAudienceParams(typeParams(typeId), region, 'ja')).get(path)?.mean ?? 0,
        }))
        for (let i = 0; i < byRegion.length; i++) {
          for (let j = i + 1; j < byRegion.length; j++) {
            const a = byRegion[i]
            const b = byRegion[j]
            if (a === undefined || b === undefined) continue
            // 差分は違うのに合成後が同じ = その点で国が区別できない
            if (a.delta !== b.delta && Math.abs(a.mean - b.mean) < 1e-12) {
              collapsed.push(`${typeId} の ${path}: ${a.id} = ${b.id}`)
            }
          }
        }
      }
    }
    expect(collapsed.sort()).toEqual([
      'aud_absurdity_lovers の humorPreferences.absurdity: rgn_gb = rgn_in',
      'aud_absurdity_lovers の humorPreferences.absurdity: rgn_us = rgn_gb',
      'aud_absurdity_lovers の humorPreferences.absurdity: rgn_us = rgn_in',
      'aud_relatability_lovers の humorPreferences.relatability: rgn_us = rgn_in',
      'aud_wordplay_lovers の humorPreferences.wordplay: rgn_gb = rgn_cn',
      'aud_wordplay_lovers の knowledgeProfile.wordSense: rgn_jp = rgn_cn',
    ])
  })
})

describe('composeAudienceParams: 単調性（国の差分の符号どおりに順序が保たれる）', () => {
  it('deltaMean の符号どおりにタイプ側の値からずれる', () => {
    for (const { typeId, region } of ALL_COMBOS) {
      const base = distLeaves(typeParams(typeId))
      const composed = distLeaves(composeAudienceParams(typeParams(typeId), region, 'ja'))
      const deltas = effectiveDeltaLeaves(region)
      const subcultureDelta = region.subcultureByLanguage.ja
      if (subcultureDelta !== undefined) deltas.set('knowledgeProfile.subculture', subcultureDelta)
      for (const [path, delta] of deltas) {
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
    //
    // 注意: 下の**順序連鎖そのものは数学的に導出できる**。前提「δ が降順」と
    // 実装 `mᵢ = clamp01(t + δᵢ)`（t は全国共通）から、clamp01 が単調非減少なので
    // mᵢ₋₁ ≥ mᵢ は必ず成立する（200 万件の乱択でも違反 0 を確認）。
    // つまりこの連鎖が落ちるのは差分の符号が壊れたときだけで、
    // **検出力を担っているのは最後の head−tail > 0.3**（国差が消えていないこと）。
    // 連鎖は前提の明示として残す。なお rgn_us と rgn_gb はどちらも −0.2 なので
    // 厳密不等号にはできない。
    const order = ['rgn_jp', 'rgn_cn', 'rgn_us', 'rgn_gb', 'rgn_in']
    const deltaOf = (regionId: string) => {
      const region = findRegionPreset(regionId)
      if (!region) throw new Error(`region missing: ${regionId}`)
      return region.subcultureByLanguage.ja?.deltaMean ?? 0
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
        return composeAudienceParams(typeParams(typeId), region, 'ja').knowledgeProfile.subculture.mean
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
  it('観客タイプは 8 種で、旧・絶対値の国別 5 種は選択肢に含まれない', () => {
    expect(AUDIENCE_TYPE_PRESETS.length).toBe(8)
    // 旧 5 種は移行の正解データとしてのみ残す（選択肢としては提供しない）
    expect(AUDIENCE_TYPE_PRESETS.map((p) => p.id)).not.toContain('aud_us_general')
    expect(LEGACY_ABSOLUTE_REGION_PRESETS.length).toBe(5)
  })

  it('REGION_PRESETS は AudiencePreset とは別物で、単体では観客を生成できない', () => {
    expect(REGION_PRESETS.length).toBe(5)
    for (const region of REGION_PRESETS) {
      expect(region).not.toHaveProperty('paramDistributions')
      expect(Object.keys(region.deltas).length).toBeGreaterThan(0)
    }
  })
})
