/**
 * 表出係数の校正基準（docs/deviations.md DV29 段階 0）。
 *
 * S7 調査で、`expr.gain` / `expr.bias` の設定により
 * **表出の 57% が台本の内容と無関係**（amusement がほぼゼロでも一定確率で笑う「床」）
 * であることが判明した。本ファイルはその校正の**合否判定を先に固定**するもので、
 * 係数を動かす前に「何をもって校正できたとするか」を機械的に検証可能な形にしておく。
 *
 * ## 判定基準
 *
 * | 基準 | 目標 | 根拠 |
 * | --- | --- | --- |
 * | `silence` イベントの表出率 | ≤ 6% | 「（間）」は構造上おかしみを生まない。そこでの表出率が床の end-to-end 実測値になる |
 * | 最もウケた場面の表出率 | ≥ 22% | 床を削った反動で「死んだ客席」にならないことの担保 |
 * | 自前 amusement への帰属率 | ≥ 75% | 表出が台本の面白さで説明できること。本件の主目的 |
 * | `laughDensity` | 0.02〜0.06 | DV17 が非退化域として校正した帯 |
 * | `timeToFirstLaugh` が null の run | 0 件 | 「一度も笑いが起きなかった」判定が出ないこと |
 *
 * 床を任意の百分率で決め打ちせず、**コーパスに実在する `silence` イベント**を
 * アンカーにしているのが要点。観察可能な量に落とすことで恣意性を下げている。
 */
import { describe, expect, it } from 'vitest'
import { runSimulation } from '../simulation/runSimulation'
import { defaultCoefficients, type ModelCoefficients } from '../simulation/models/coefficients'
import { findAudienceTypePreset } from '../simulation/presets/audiencePresets'
import { findVenuePreset } from '../simulation/presets/venuePresets'
import { SCRIPT_PRESETS } from '../simulation/presets/scriptPresets'
import type { VenuePreset } from '../simulation/models/types'

function requireVenue(id: string): VenuePreset {
  const venue = findVenuePreset(id)
  if (!venue) throw new Error(`venue missing: ${id}`)
  return venue
}
function requireType(id: string) {
  const preset = findAudienceTypePreset(id)
  if (!preset) throw new Error(`preset missing: ${id}`)
  return preset
}

/** 計測プロトコル（DV17 / DV35 / DV38 と同じ「標準シナリオ」に合わせる） */
const VENUE = requireVenue('ven_large_hall')
const TYPE = requireType('aud_general_theater')
const SEEDS = [1, 2, 3]
const SIZE = 60

const mean = (xs: number[]) => (xs.length === 0 ? 0 : xs.reduce((s, x) => s + x, 0) / xs.length)

export interface CalibrationMeasurement {
  /** silence イベントの表出率（＝床の end-to-end 実測値） */
  silenceExpressionRate: number
  /** その run で最も amusement が高かったイベントの表出率 */
  peakEventExpressionRate: number
  /** 表出のうち自前 amusement に帰属する割合 */
  amusementAttribution: number
  laughDensity: number
  /** timeToFirstLaugh が null になった run の数 */
  noFirstLaughRuns: number
  overallExpressionRate: number
}

/**
 * 全 7 台本 × 3 seed × 60 人で校正指標を測る。
 *
 * `amusementAttribution` は「実際の表出期待数」と「全員の自前 amusement を 0 にした
 * ときの表出期待数」の差を取る反実仮想。sigmoid の logit を `gain × amusement` だけ
 * ずらして計算する。**打ち切られた反応（notAttending / notPerceived / notUnderstood）は
 * `laughProbability` が 0 で記録される**ため除外しないと分母が歪む（S7 調査で判明）。
 */
/** DV29 の校正のあとに足した台本 */
const LATER_PRESET_IDS = new Set(['scrp_jinsei_navi', 'scrp_yusha_tenshoku'])

export function measureCalibration(coeff: ModelCoefficients): CalibrationMeasurement {
  const logit = (p: number) => Math.log(p / (1 - p))
  const sigmoid = (z: number) => 1 / (1 + Math.exp(-z))
  const CENSORED = new Set(['notAttending', 'notPerceived', 'notUnderstood'])

  const silenceRates: number[] = []
  const peakRates: number[] = []
  const densities: number[] = []
  const overall: number[] = []
  let noFirstLaughRuns = 0
  let expectedActual = 0
  let expectedWithoutOwnAmusement = 0

  // DV29 の校正は、そのときの同梱台本で測った。あとから足した台本（「人生ナビ」「勇者の転職」）は含めず、
  // 記録した基準の数値（docs/deviations.md DV29）と比べられるようにする。
  for (const preset of SCRIPT_PRESETS.filter((p) => !LATER_PRESET_IDS.has(p.id))) {
    const script = preset.script
    for (const seed of SEEDS) {
      const result = runSimulation({
        seed,
        script,
        audienceTypePreset: TYPE,
        audienceRegionPreset: null,
        audienceSize: SIZE,
        venuePreset: VENUE,
        coeff,
      })
      overall.push(result.reactions.filter((r) => r.laughed).length / result.reactions.length)
      densities.push(result.scriptMetrics.laughDensity ?? 0)
      if (result.scriptMetrics.timeToFirstLaugh === null) noFirstLaughRuns += 1

      for (const metric of result.eventMetrics) {
        const event = script.events.find((e) => e.id === metric.eventId)
        if (event?.eventType === 'silence') silenceRates.push(metric.expressedLaughRate ?? 0)
      }

      // 最も amusement 平均が高いイベント = その run で一番ウケた場面
      const amusementByEvent = new Map<string, number[]>()
      for (const reaction of result.reactions) {
        const bucket = amusementByEvent.get(reaction.eventId) ?? []
        bucket.push(reaction.amusement)
        amusementByEvent.set(reaction.eventId, bucket)
      }
      let peakEventId = ''
      let peakAmusement = -1
      for (const [id, values] of amusementByEvent) {
        const m = mean(values)
        if (m > peakAmusement) {
          peakAmusement = m
          peakEventId = id
        }
      }
      peakRates.push(
        result.eventMetrics.find((m) => m.eventId === peakEventId)?.expressedLaughRate ?? 0,
      )

      for (const reaction of result.reactions) {
        if (!reaction.understood) continue
        if (reaction.noLaughReason !== undefined && CENSORED.has(reaction.noLaughReason)) continue
        if (reaction.laughProbability <= 0 || reaction.laughProbability >= 1) continue
        expectedActual += reaction.laughProbability
        expectedWithoutOwnAmusement += sigmoid(
          logit(reaction.laughProbability) - coeff.expr.gain * reaction.amusement,
        )
      }
    }
  }

  return {
    silenceExpressionRate: mean(silenceRates),
    peakEventExpressionRate: mean(peakRates),
    amusementAttribution:
      expectedActual === 0 ? 0 : (expectedActual - expectedWithoutOwnAmusement) / expectedActual,
    laughDensity: mean(densities),
    noFirstLaughRuns,
    overallExpressionRate: mean(overall),
  }
}

/** 判定基準（DV29） */
export const CALIBRATION_TARGETS = {
  maxSilenceExpressionRate: 0.06,
  minPeakEventExpressionRate: 0.22,
  minAmusementAttribution: 0.75,
  laughDensityRange: [0.02, 0.06] as const,
}

/**
 * 満たしていない基準を列挙する。1 つ目で止めず**全部**返すのは、校正中に
 * 「どれがどれだけ足りないか」を一度に見たいため（1 つずつ潰すと係数を
 * 何度も往復することになる）。
 */
export function calibrationViolations(m: CalibrationMeasurement): string[] {
  const t = CALIBRATION_TARGETS
  const fmt = (x: number) => (x * 100).toFixed(1) + '%'
  const violations: string[] = []
  if (m.silenceExpressionRate > t.maxSilenceExpressionRate) {
    violations.push(
      `silence の表出率（床）: ${fmt(m.silenceExpressionRate)} > 目標 ${fmt(t.maxSilenceExpressionRate)}`,
    )
  }
  if (m.peakEventExpressionRate < t.minPeakEventExpressionRate) {
    violations.push(
      `最ウケ場面の表出率: ${fmt(m.peakEventExpressionRate)} < 目標 ${fmt(t.minPeakEventExpressionRate)}`,
    )
  }
  if (m.amusementAttribution < t.minAmusementAttribution) {
    violations.push(
      `自前 amusement への帰属率: ${fmt(m.amusementAttribution)} < 目標 ${fmt(t.minAmusementAttribution)}`,
    )
  }
  if (m.laughDensity < t.laughDensityRange[0] || m.laughDensity > t.laughDensityRange[1]) {
    violations.push(
      `laughDensity: ${m.laughDensity.toFixed(4)} が目標帯 ${t.laughDensityRange[0]}〜${t.laughDensityRange[1]} の外`,
    )
  }
  if (m.noFirstLaughRuns > 0) {
    violations.push(`timeToFirstLaugh が null の run: ${m.noFirstLaughRuns} 件 > 0`)
  }
  return violations
}

describe('DV29: 表出係数の校正基準', () => {
  /**
   * 校正前（modelVersion 0.6.0 以前）の係数。
   *
   * **この組は基準を満たさない**ことを表明することで、判定基準に検出力があること
   * （＝どんな係数でも通ってしまう恒真な基準ではないこと）を示す負のコントロール。
   *
   * **DV29 が触る係数はすべてここで明示的に固定する。** `defaultCoefficients` から
   * 一部だけ上書きする書き方だと、校正で動かした他の係数を新しい値のまま継承してしまい、
   * 「before」の再現にならない（実際、素質項の再スケールを入れた時点で
   * 下の凍結値と合わなくなった）。
   */
  const LEGACY_COEFFICIENTS: ModelCoefficients = {
    ...defaultCoefficients,
    expr: {
      ...defaultCoefficients.expr,
      gain: 3.0,
      bias: 1.4,
      wReadiness: 0.3,
      wExpress: 0.4,
      wInhib: 0.8,
    },
    soc: { ...defaultCoefficients.soc, contagionCeiling: 0.35 },
    metric: {
      ...defaultCoefficients.metric,
      amusedThreshold: 0.35,
      laughThresholdFraction: 0.1,
    },
  }

  it('負のコントロール: 校正前の係数（gain 3.0 / bias 1.4）は基準を満たさない', () => {
    const m = measureCalibration(LEGACY_COEFFICIENTS)

    // 校正前の実測値。DV29 の「before」としてここに凍結する
    // （係数を動かしても LEGACY_COEFFICIENTS は固定なので、この値は今後も変わらない）
    expect(m.silenceExpressionRate, '校正前の silence 表出率').toBeCloseTo(0.15, 2)
    expect(m.peakEventExpressionRate, '校正前の最ウケ場面').toBeCloseTo(0.256, 2)
    expect(m.amusementAttribution, '校正前の帰属率').toBeCloseTo(0.359, 2)
    expect(m.overallExpressionRate, '校正前の全体表出率').toBeCloseTo(0.192, 2)

    // 床が高すぎる: 「間」で観客の 15% が笑っている
    expect(m.silenceExpressionRate).toBeGreaterThan(
      CALIBRATION_TARGETS.maxSilenceExpressionRate,
    )
    // 表出の大半が台本の内容と無関係（S7 調査の「57% が内容と無関係」に対応）
    expect(m.amusementAttribution).toBeLessThan(CALIBRATION_TARGETS.minAmusementAttribution)

    // 不自然さの端的な指標: 「間」の表出率が最ウケ場面の何割か。
    // 何も起きていない場面で、一番ウケた場面の半分以上が笑っている状態。
    expect(m.silenceExpressionRate / m.peakEventExpressionRate).toBeGreaterThan(0.5)
  }, 120_000)

  it('既定係数が校正基準を満たす', () => {
    expect(calibrationViolations(measureCalibration(defaultCoefficients))).toEqual([])
  }, 120_000)

  it('負のコントロール: 校正前の係数では基準違反が列挙される', () => {
    // 上のテストが「たまたま通る基準」ではないことを示す。
    // 校正後もこの表明は green のまま残る（LEGACY_COEFFICIENTS は固定のため）。
    const violations = calibrationViolations(measureCalibration(LEGACY_COEFFICIENTS))
    expect(violations.length).toBeGreaterThan(0)
    expect(violations.some((v) => v.startsWith('silence の表出率'))).toBe(true)
    expect(violations.some((v) => v.startsWith('自前 amusement への帰属率'))).toBe(true)
  }, 120_000)
})
