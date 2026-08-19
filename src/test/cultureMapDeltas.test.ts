/**
 * Culture Map 由来の差分層（`RegionPreset.cultureMapDeltas`）の検査。
 *
 * 国側の差分は出所ごとに 2 層で持つ:
 *
 * | 層 | 出所 |
 * | --- | --- |
 * | `deltas` | DV34 で機械的に置いた初期値 |
 * | `cultureMapDeltas` | Erin Meyer 「Culture Map」の相対順位（docs/culture_map_deltas.md） |
 *
 * 本ファイルが表明するのは**合成規則**である。値そのものの妥当性は表明できない
 * （順位を笑いの表出に転用すること自体が仮説であり、テストで真偽を決められる
 * 種類の主張ではない）。ここで固定するのは次の 4 点:
 *
 * 1. 上書きであって**加算ではない**
 * 2. 上書きは `DistributionDelta` の**プロパティ単位**（`sdScale` は `deltas` 側が残る）
 * 3. ネストしたグループは**葉単位**（兄弟の葉は残る）
 * 4. `cultureMapDeltas` を持たない国は**挙動が変わらない**
 */
import { describe, expect, it } from 'vitest'
import { composeAudienceParams } from '../simulation/presets/composeAudience'
import { findAudienceTypePreset } from '../simulation/presets/audiencePresets'
import { REGION_PRESETS } from '../simulation/presets/regionPresets'
import { findVenuePreset } from '../simulation/presets/venuePresets'
import { SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'
import { runSimulation } from '../simulation/runSimulation'
import { defaultCoefficients } from '../simulation/models/coefficients'
import { regionPresetSchema } from '../schemas/presets'
import { clamp01 } from '../utils/math'
import type {
  AudiencePresetParams,
  NumericDistribution,
  RegionPreset,
} from '../simulation/models/types'

function typeParams(id: string): AudiencePresetParams {
  const preset = findAudienceTypePreset(id)
  if (!preset) throw new Error(`preset missing: ${id}`)
  return preset.paramDistributions
}

/** 標準シナリオと同じ基準タイプ */
const TYPE = typeParams('aud_general_theater')

/** `cultureMapDeltas` を剥がした同じ国（A/B 比較用。本番フラグを持たずに済む） */
function stripCultureMap(region: RegionPreset): RegionPreset {
  const { cultureMapDeltas: _dropped, ...rest } = region
  return rest
}

/** `cultureMapDeltas.conformity` だけを外した同じ国 */
function stripConformity(region: RegionPreset): RegionPreset {
  const cm = region.cultureMapDeltas
  if (cm === undefined) return region
  const { conformity: _c, ...rest } = cm
  return { ...region, cultureMapDeltas: rest }
}

function expressionRate(region: RegionPreset): number {
  const venue = findVenuePreset('ven_large_hall')
  const type = findAudienceTypePreset('aud_general_theater')
  if (!venue || !type) throw new Error('preset missing')
  const runs = [1, 2, 3].map((seed) =>
    runSimulation({
      seed,
      script: SCRIPT_PRESET_RUSUBAN.script,
      audienceTypePreset: type,
      audienceRegionPreset: region,
      audienceSize: 60,
      venuePreset: venue,
      coeff: defaultCoefficients,
    }),
  )
  const laughed = runs.reduce((s2, r) => s2 + r.reactions.filter((x) => x.laughed).length, 0)
  const total = runs.reduce((s2, r) => s2 + r.reactions.length, 0)
  return laughed / total
}

const isDist = (v: unknown): v is NumericDistribution =>
  v !== null && typeof v === 'object' && 'mean' in (v as object)

/** 分布を葉として持つ木を平坦化する */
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

/** 差分側の葉パスを列挙する（葉は DistributionDelta） */
function deltaPaths(node: unknown, prefix = ''): string[] {
  const out: string[] = []
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (value === null || typeof value !== 'object') continue
    const path = prefix === '' ? key : `${prefix}.${key}`
    const keys = Object.keys(value as object)
    const isLeaf = keys.every((k) => k === 'deltaMean' || k === 'sdScale')
    if (isLeaf) out.push(path)
    else out.push(...deltaPaths(value, path))
  }
  return out
}

/** 2 つの合成結果で値が異なる葉パスを返す */
function differingLeaves(a: AudiencePresetParams, b: AudiencePresetParams): string[] {
  const left = distLeaves(a)
  const right = distLeaves(b)
  const diff: string[] = []
  for (const [path, dist] of left) {
    const other = right.get(path)
    if (other === undefined || other.mean !== dist.mean || other.sd !== dist.sd) diff.push(path)
  }
  return diff
}

/** テスト用の最小プリセット（実在の国は段階 1 時点で cultureMapDeltas を持たない） */
function fixture(cultureMapDeltas?: RegionPreset['cultureMapDeltas']): RegionPreset {
  const base: RegionPreset = {
    id: 'rgn_test',
    name: 'test',
    description: 'test',
    deltas: {
      expressiveness: { deltaMean: 0.2, sdScale: 0.75 },
      humorPreferences: {
        aggression: { deltaMean: 0.2, sdScale: 0.9 },
        wordplay: { deltaMean: -0.1 },
      },
    },
    subcultureByLanguage: {},
  }
  return cultureMapDeltas === undefined ? base : { ...base, cultureMapDeltas }
}

describe('Culture Map 差分層: 合成規則', () => {
  it('cultureMapDeltas は deltas を上書きする（加算しない）', () => {
    const composed = composeAudienceParams(TYPE, fixture({ expressiveness: { deltaMean: -0.225 } }))

    // 上書き: タイプ側 + Culture Map。deltas の +0.2 は使われない
    expect(composed.expressiveness.mean).toBeCloseTo(clamp01(TYPE.expressiveness.mean - 0.225), 10)

    // 負のコントロール: 加算だった場合／無視だった場合とは値が違うことを明示する。
    // これが無いと「たまたま一致した」を通してしまう
    const additive = clamp01(TYPE.expressiveness.mean + 0.2 - 0.225)
    const ignored = clamp01(TYPE.expressiveness.mean + 0.2)
    expect(composed.expressiveness.mean).not.toBeCloseTo(additive, 6)
    expect(composed.expressiveness.mean).not.toBeCloseTo(ignored, 6)
  })

  it('上書きはプロパティ単位: deltaMean だけ書けば deltas 側の sdScale が残る', () => {
    const composed = composeAudienceParams(TYPE, fixture({ expressiveness: { deltaMean: -0.225 } }))

    // Culture Map からは順位しか取れず sd について主張できないため、
    // DV34 が置いた sdScale 0.75 がそのまま効く（葉ごと差し替えなら 1.0 に戻ってしまう）
    expect(composed.expressiveness.sd).toBeCloseTo(TYPE.expressiveness.sd * 0.75, 10)

    // sdScale を明示すればそちらが勝つ（上書き自体は効いている）
    const overridden = composeAudienceParams(TYPE, fixture({ expressiveness: { sdScale: 0.5 } }))
    expect(overridden.expressiveness.sd).toBeCloseTo(TYPE.expressiveness.sd * 0.5, 10)
    // deltaMean を書かなければ deltas 側の +0.2 が残る
    expect(overridden.expressiveness.mean).toBeCloseTo(clamp01(TYPE.expressiveness.mean + 0.2), 10)
  })

  it('ネストしたグループは葉単位で上書きされ、兄弟の葉は残る', () => {
    const composed = composeAudienceParams(
      TYPE,
      fixture({ humorPreferences: { aggression: { deltaMean: -0.225 } } }),
    )

    expect(composed.humorPreferences.aggression.mean).toBeCloseTo(
      clamp01(TYPE.humorPreferences.aggression.mean - 0.225),
      10,
    )
    expect(composed.humorPreferences.aggression.sd).toBeCloseTo(
      TYPE.humorPreferences.aggression.sd * 0.9,
      10,
    )
    // 兄弟（wordplay）は deltas 側の -0.1 のまま
    expect(composed.humorPreferences.wordplay.mean).toBeCloseTo(
      clamp01(TYPE.humorPreferences.wordplay.mean - 0.1),
      10,
    )
    // グループに触れていない葉もタイプ側のまま
    expect(composed.humorPreferences.absurdity.mean).toBeCloseTo(
      TYPE.humorPreferences.absurdity.mean,
      10,
    )
  })

  it('cultureMapDeltas が無ければ合成結果は 1 ビットも変わらない', () => {
    const without = composeAudienceParams(TYPE, fixture())
    const withEmpty = composeAudienceParams(TYPE, fixture({}))
    expect(withEmpty).toEqual(without)
  })

  it('純関数: 入力の region / cultureMapDeltas を書き換えない', () => {
    const region = fixture({ expressiveness: { deltaMean: -0.225 } })
    const snapshot = JSON.stringify(region)
    composeAudienceParams(TYPE, region)
    composeAudienceParams(TYPE, region)
    expect(JSON.stringify(region)).toBe(snapshot)
  })

  it('壊れた cultureMapDeltas は黙って無視せず落とす', () => {
    const bad = { ...fixture(), cultureMapDeltas: 3 } as unknown as RegionPreset
    expect(() => composeAudienceParams(TYPE, bad)).toThrow(/cultureMapDeltas/)

    const unknownKey = {
      ...fixture(),
      cultureMapDeltas: { expressivness: { deltaMean: 0.1 } },
    } as unknown as RegionPreset
    expect(() => composeAudienceParams(TYPE, unknownKey)).toThrow(/未知のキー/)
  })

  it('生の RegionPresetDeltas を渡す経路では Culture Map 層は使われない', () => {
    // 差分そのものを組み立てて渡すのは実験・テスト用の経路であり、
    // 出所の異なる 2 層を持ち込む先ではない（cultureMapDeltas は未知キーとして弾かれる）
    const raw = { expressiveness: { deltaMean: 0.2 }, cultureMapDeltas: {} }
    expect(() => composeAudienceParams(TYPE, raw as never)).toThrow(/未知のキー/)
  })
})

describe('Culture Map 差分層: 実在プリセットへの適用', () => {
  it.each(REGION_PRESETS.map((r) => [r.id, r] as const))(
    '%s: cultureMapDeltas を剥がしたときに変わる葉は、宣言した葉だけ',
    (_id, region) => {
      const declared = new Set(deltaPaths(region.cultureMapDeltas ?? {}))
      const changed = differingLeaves(
        composeAudienceParams(TYPE, region, 'ja'),
        composeAudienceParams(TYPE, stripCultureMap(region), 'ja'),
      )
      // clamp 飽和で「宣言したのに変わらない」はありうるが、
      // 「宣言していないのに変わる」は合成器のバグなので許さない
      expect(changed.filter((path) => !declared.has(path))).toEqual([])
    },
  )

  it.each(REGION_PRESETS.map((r) => [r.id, r] as const))(
    '%s: cultureMapDeltas は knowledgeProfile.subculture を持たない',
    (_id, region) => {
      // subculture は言語依存なので subcultureByLanguage の担当（DV39）。
      // ここに書いても composeAudienceParams は読まないため、黙って無効になる
      expect(region.cultureMapDeltas?.knowledgeProfile?.subculture).toBeUndefined()
    },
  )

  it.each(REGION_PRESETS.map((r) => [r.id, r] as const))(
    '%s: 永続化スキーマを通り、cultureMapDeltas が往復で保たれる',
    (_id, region) => {
      const parsed = regionPresetSchema.parse(JSON.parse(JSON.stringify(region)))
      expect(parsed).toEqual(JSON.parse(JSON.stringify(region)))
    },
  )

  it('スキーマは cultureMapDeltas 内の未知キーを弾く', () => {
    const first = REGION_PRESETS[0]
    if (!first) throw new Error('REGION_PRESETS が空')
    const bad = { ...first, cultureMapDeltas: { expressivness: { deltaMean: 0.1 } } }
    expect(regionPresetSchema.safeParse(bad).success).toBe(false)
  })

  /**
   * **Leading 軸（段階 4）は現行モデルでは結果を動かさない。**
   *
   * `conformity` が効く経路は社会項の 2 つだけで、どちらも会場の笑い量に比例する:
   *
   * ```
   * localTerm  = neighborMeanIntensity × conformity × localWeight
   * globalTerm = sat(recentLaughterLevel) × conformity × socialPermissionToLaugh × globalWeight × intimacy
   * ```
   *
   * ところが**イベントが評価される tick では会場が必ず無音**である。表出には
   * `reactionDelay`（既定 0.8 秒 + ジッタ）がかかるため笑いはイベントより後に始まり、
   * `durationBase` 1.5 秒で終わるため次のイベントまでに鳴り止む。実測では同梱 7 台本
   * すべてで、イベント開始 tick の `roomLaughterLevel` が **100% のケースで厳密に 0**。
   *
   * 結果として `localTerm = globalTerm = 0` となり、socialBoost は conformity に
   * 依存しない `trustTerm` だけになる。Culture Map の conformity 差分（±0.05〜0.15）は
   * 31,500 反応で**表出の反転 0 件**、`laughProbability` の平均差 3.7e-7 だった。
   *
   * これは Culture Map の問題ではなく**モデル側の性質**（伝播のタイミング設計）である。
   * ここを直すと conformity が生きるので、そのときはこのテストが落ちて気づける。
   */
  it('conformity 差分は現行モデルでは表出を動かさない（伝播タイミングの帰結）', () => {
    const declaring = REGION_PRESETS.filter((r) => r.cultureMapDeltas?.conformity !== undefined)
    expect(declaring.length, 'conformity を宣言している国').toBe(4)

    for (const region of declaring) {
      const withC = composeAudienceParams(TYPE, region, 'ja')
      const withoutC = composeAudienceParams(TYPE, stripConformity(region), 'ja')
      // 合成の段階では確かに違う値になっている（差分が届いていないわけではない）
      expect(withC.conformity.mean, `${region.id} の合成後 conformity`).not.toBeCloseTo(
        withoutC.conformity.mean,
        6,
      )
      // が、エンジンを通すと表出率は 1 ビットも変わらない
      expect(expressionRate(region), region.id).toBe(expressionRate(stripConformity(region)))
    }
  }, 120_000)

  it('スキーマは cultureMapDeltas 付きのプリセットを受け付ける', () => {
    const first = REGION_PRESETS[0]
    if (!first) throw new Error('REGION_PRESETS が空')
    const withCultureMap = { ...first, cultureMapDeltas: { conformity: { deltaMean: 0.1875 } } }
    expect(regionPresetSchema.safeParse(withCultureMap).success).toBe(true)
  })
})
