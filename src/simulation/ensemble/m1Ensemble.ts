/**
 * M-1 アンサンブル（1.2.0、DV48）。
 *
 * 旧エンジン（8 段階、M-1 の長さ合わせの係数 `m1LengthCoefficients`）と群衆エンジン（`claude` の型、
 * `M1_CROWD_FIT`）の文ごとの予測を、**台本の中の順位**にしてから半々で平均する。
 *
 * - 旧エンジンの値：決まった 5 つの seed で回した `expressedLaughRate` の平均（M-1 の検証と同じ条件：
 *   一般の劇場客 × 日本、180 人、コンテスト予選の会場）。画面で選んだ観客・会場は使わない。
 * - 群衆エンジンの値：`crowdExpectedDetection`（実行をまたいだ期待値。乱数を使わない）。
 * - 順位：silence を除いた文の中での百分位（pandas の rank(pct=True) と同じ。同点は平均順位）。値は 0〜1 で、大きいほど「笑いやすい側」。
 *
 * 性質：
 * - **順位なので、笑いの量（何割の文で笑うか）は表さない。** 台本の中でどの文が笑いやすいかの並びだけ。
 * - 群衆エンジンの期待値は η について単調なので、回（準々決勝・3 回戦・1 回戦）の roomOffset と actSd は
 *   台本の中の順位を変えない。そのため回を選ぶ引数は持たない。
 * - 既定の係数・既定の挙動は変えない。この関数を呼んだときだけ動く。
 *
 * 1.3.0（DV49）：台本に台本チェックツールの LightGBM の確率（`ScriptEvent.lgbm`）が 8 割以上の文に付いていれば、
 * 群衆エンジン側を LightGBM の型（`lgbmLine.ts`）にする。M-1 の 77 演目（2026 決勝・敗者復活戦・THE MANZAI 2026、
 * 2 回目の使用）で、今のアンサンブル 0.745 → 0.753（+0.009 [+0.003, +0.014]）。
 *
 * 1.4.0（DV50）：確率も Claude の採点もない日本語の台本では、ブラウザの中で動く軽い LightGBM（`lightLgbm.ts`）で
 * その場で確率を出し、同じ型で計算する。
 *
 * 根拠（事後の確認）：M-1 の 1・3 回戦の開発用 307 演目で、演目の中の文の当たり（AUC）が
 * 旧エンジン 0.739・群衆エンジン 0.740 に対し、半々の順位平均 0.749（M-1 側
 * `outputs/m1_2026_cas_ensemble_20261226/`）。重みは調整していない。
 */
import { crowdExpectedDetection } from '../crowd/crowdModel'
import { crowdLines, percentileRanks } from '../crowd/features'
import { hasLgbmScores, LGBM_MIN_COVERAGE, lgbmExpectedDetection } from '../crowd/lgbmLine'
import { isJapaneseScript, lightLineProbabilities } from '../crowd/lightLgbm'
import { lightLgbmModel } from '../crowd/lightLgbmModel'
import { m1CrowdFitFor, m1LengthCoefficients } from '../models/coefficientsM1'
import type { Script } from '../models/types'
import { findAudienceTypePreset } from '../presets/audiencePresets'
import { findRegionPreset } from '../presets/regionPresets'
import { findVenuePreset } from '../presets/venuePresets'
import { runSimulation } from '../runSimulation'

/** M-1 の検証で旧エンジンを回した条件 */
export const M1_ENSEMBLE_SETTING = {
  seeds: [101, 202, 303, 404, 505] as readonly number[],
  audienceTypePresetId: 'aud_general_theater',
  audienceRegionPresetId: 'rgn_jp',
  audienceSize: 180,
  venuePresetId: 'ven_contest_prelim',
} as const

export interface M1EnsembleLine {
  eventId: string
  /** 旧エンジンの笑った割合（5 seed の平均） */
  legacyRate: number
  /** 群衆エンジンの検出の期待値 */
  crowdExpected: number
  /** 旧エンジンの台本内の百分位（0〜1） */
  legacyRank: number
  /** 群衆エンジンの台本内の百分位（0〜1） */
  crowdRank: number
  /** 2 つの百分位の平均（0〜1）。大きいほど笑いやすい側 */
  ensemble: number
}

/** 2 つの予測（文 id → 値）を、台本の中の百分位の平均にまとめる。ids の順に返す */
export function combineByRank(
  ids: readonly string[],
  legacy: ReadonlyMap<string, number>,
  crowd: ReadonlyMap<string, number>,
): M1EnsembleLine[] {
  const lv = ids.map((id) => legacy.get(id) ?? 0)
  const cv = ids.map((id) => crowd.get(id) ?? 0)
  const lr = percentileRanks(lv)
  const cr = percentileRanks(cv)
  return ids.map((eventId, i) => ({
    eventId,
    legacyRate: lv[i]!,
    crowdExpected: cv[i]!,
    legacyRank: lr[i]!,
    crowdRank: cr[i]!,
    ensemble: (lr[i]! + cr[i]!) / 2,
  }))
}

/** 旧エンジン（M-1 長さ合わせの係数）を決まった seed で回し、文ごとの笑った割合の平均を返す */
export function m1LegacyRates(script: Script, seeds: readonly number[] = M1_ENSEMBLE_SETTING.seeds): Map<string, number> {
  const aud = findAudienceTypePreset(M1_ENSEMBLE_SETTING.audienceTypePresetId)
  const rgn = findRegionPreset(M1_ENSEMBLE_SETTING.audienceRegionPresetId)
  const ven = findVenuePreset(M1_ENSEMBLE_SETTING.venuePresetId)
  if (aud === undefined || rgn === undefined || ven === undefined) {
    throw new Error('M-1 アンサンブルのプリセットが見つかりません')
  }
  if (seeds.length === 0) throw new Error('seed が 1 つもありません')
  const sum = new Map<string, number>()
  for (const seed of seeds) {
    const r = runSimulation({
      seed,
      script,
      audienceTypePreset: aud,
      audienceRegionPreset: rgn,
      audienceSize: M1_ENSEMBLE_SETTING.audienceSize,
      venuePreset: ven,
      coeff: m1LengthCoefficients,
    })
    for (const m of r.eventMetrics) {
      sum.set(m.eventId, (sum.get(m.eventId) ?? 0) + (m.expressedLaughRate ?? 0))
    }
  }
  return new Map([...sum].map(([id, s]) => [id, s / seeds.length]))
}

/** 群衆エンジン側に使う入力（1.3.0、DV49。`light` は 1.4.0、DV50） */
export type M1EnsembleCrowdSource = 'lgbm' | 'claude' | 'light'

/**
 * 群衆エンジン側の入力を選ぶ。台本チェックツールの LightGBM の確率（`ScriptEvent.lgbm`）が
 * 8 割以上の文にあれば `lgbm`（M-1 の 77 演目で今のアンサンブルより +0.009、DV49）、Claude の採点が 8 割以上の文にあれば `claude`、
 * どちらもない日本語の台本は `light`（ブラウザの中の軽い LightGBM、DV50）、それ以外は `claude`（1.2.0 のまま）。
 */
export function m1EnsembleCrowdSource(script: Script): M1EnsembleCrowdSource {
  if (hasLgbmScores(script)) return 'lgbm'
  const lines = crowdLines(script.events)
  const scored = lines.filter((e) => e.claude !== undefined).length
  if (lines.length > 0 && scored / lines.length >= LGBM_MIN_COVERAGE) return 'claude'
  return isJapaneseScript(script) ? 'light' : 'claude'
}

/**
 * アンサンブルが使う LightGBM の確率（文 id → 0〜1）。`lgbm` は台本に付いている値、`light` はその場で計算した値。
 * LightGBM を使わないときは undefined
 */
export function m1EnsembleLgbm(script: Script): Map<string, number> | undefined {
  const source = m1EnsembleCrowdSource(script)
  if (source === 'claude') return undefined
  if (source === 'light') return lightLineProbabilities(script, lightLgbmModel())
  return new Map(crowdLines(script.events).flatMap((e) => (e.lgbm === undefined ? [] : [[e.id, e.lgbm] as const])))
}

/** 軽い LightGBM の確率で、群衆エンジンの期待値を出す（値のない文は 1.3.0 と同じく中央値で埋まる） */
export function lightExpectedDetection(script: Script): Map<string, number> {
  const model = lightLgbmModel()
  const p = lightLineProbabilities(script, model)
  const events = script.events.map((e) => ({ ...e, lgbm: p.get(e.id) }))
  return lgbmExpectedDetection({ ...script, events }, model.eta)
}

/**
 * M-1 アンサンブルの文ごとの値（silence を除く、台本の時間順）。
 * 群衆エンジン側は `m1EnsembleCrowdSource` で選ぶ。`claude` のとき、Claude の採点（`ScriptEvent.claude`）が
 * ない文は群衆エンジンの中で中位（0.5）として扱われる。
 */
export function m1EnsembleScores(script: Script, seeds: readonly number[] = M1_ENSEMBLE_SETTING.seeds): M1EnsembleLine[] {
  const ids = crowdLines(script.events).map((e) => e.id)
  const legacy = m1LegacyRates(script, seeds)
  const source = m1EnsembleCrowdSource(script)
  const crowd =
    source === 'lgbm'
      ? lgbmExpectedDetection(script)
      : source === 'light'
        ? lightExpectedDetection(script)
        : crowdExpectedDetection(script, m1CrowdFitFor('qf', 'claude'))
  return combineByRank(ids, legacy, crowd)
}
