/**
 * 1.3.0 の LightGBM の型（docs/deviations.md DV49）のテスト。
 * - η = b0 + w1·logit(p) + w2·warm(t)、p は 1e-4〜1−1e-4 に切る
 * - `lgbm` のない文は、その台本の logit の中央値で埋める
 * - 8 割以上の文に `lgbm` があればアンサンブルは LightGBM 版、なければ Claude 版（採点もなければ軽い LightGBM、DV50）
 * - スキーマは `lgbm` を 0〜1 で受け付ける
 */
import { describe, expect, it } from 'vitest'
import { scriptSchema } from '../schemas/script'
import { crowdExpectedDetection, expit, logit } from '../simulation/crowd/crowdModel'
import { crowdLines, percentileRanks, warm } from '../simulation/crowd/features'
import {
  hasLgbmScores,
  lgbmCoverage,
  lgbmExpectedDetection,
  lgbmLinearPredictors,
  M1_LGBM_CROWD_FIT,
} from '../simulation/crowd/lgbmLine'
import { combineByRank, m1EnsembleCrowdSource, m1EnsembleScores, m1LegacyRates } from '../simulation/ensemble/m1Ensemble'
import { m1CrowdFitFor } from '../simulation/models/coefficientsM1'
import type { Script } from '../simulation/models/types'
import { SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'

function withLgbm(skip: (k: number) => boolean = () => false): Script {
  const s: Script = structuredClone(SCRIPT_PRESET_RUSUBAN.script)
  s.events.forEach((e, k) => {
    e.claude = { role: k % 3 === 0 ? 'boke' : 'other', laugh: (k * 7) % 11 }
    if (!skip(k)) e.lgbm = ((k * 37) % 100) / 100
  })
  return s
}

describe('LightGBM の型（1.3.0、DV49）', () => {
  it('η は b0 + w1·logit(p) + w2·warm(t) で、p は 1e-4〜1−1e-4 に切る', () => {
    const s = withLgbm()
    const c = M1_LGBM_CROWD_FIT
    const eta = lgbmLinearPredictors(s)
    for (const e of crowdLines(s.events)) {
      const p = Math.min(1 - 1e-4, Math.max(1e-4, e.lgbm!))
      expect(eta.get(e.id)).toBeCloseTo(c.intercept + c.wLogit * logit(p) + c.wWarm * warm(e.startTime, c.tauSeconds), 12)
    }
  })

  it('lgbm のない文は、その台本の logit の中央値で埋める', () => {
    const s = withLgbm((k) => k === 2)
    const lines = crowdLines(s.events)
    const lps = lines.filter((e) => e.lgbm !== undefined).map((e) => logit(Math.min(1 - 1e-4, Math.max(1e-4, e.lgbm!))))
    lps.sort((a, b) => a - b)
    const n = lps.length
    const med = n % 2 === 1 ? lps[(n - 1) / 2]! : (lps[n / 2 - 1]! + lps[n / 2]!) / 2
    const target = s.events[2]!
    const c = M1_LGBM_CROWD_FIT
    expect(lgbmLinearPredictors(s).get(target.id)).toBeCloseTo(
      c.intercept + c.wLogit * med + c.wWarm * warm(target.startTime, c.tauSeconds),
      12,
    )
  })

  it('期待値は η について単調で 0〜1、u の積分は actSd を使う', () => {
    const s = withLgbm()
    const eta = lgbmLinearPredictors(s)
    const ex = lgbmExpectedDetection(s)
    const ids = [...eta.keys()].sort((a, b) => eta.get(a)! - eta.get(b)!)
    for (let i = 1; i < ids.length; i++) expect(ex.get(ids[i]!)!).toBeGreaterThanOrEqual(ex.get(ids[i - 1]!)!)
    for (const v of ex.values()) {
      expect(v).toBeGreaterThan(0)
      expect(v).toBeLessThan(1)
    }
    const flat = lgbmExpectedDetection(s, { ...M1_LGBM_CROWD_FIT, actSd: 0 })
    for (const [id, e] of eta) expect(flat.get(id)).toBeCloseTo(expit(e), 12)
  })

  it('8 割以上の文に lgbm があればアンサンブルは LightGBM 版、なければ Claude 版', () => {
    const full = withLgbm()
    const lines = crowdLines(full.events).length
    expect(lgbmCoverage(full)).toEqual({ scored: lines, lines })
    expect(hasLgbmScores(full)).toBe(true)
    expect(m1EnsembleCrowdSource(full)).toBe('lgbm')
    const half = withLgbm((k) => k % 2 === 0)
    expect(hasLgbmScores(half)).toBe(false)
    expect(m1EnsembleCrowdSource(half)).toBe('claude')
    const none: Script = structuredClone(SCRIPT_PRESET_RUSUBAN.script)
    expect(m1EnsembleCrowdSource(none)).toBe('light')
  })

  it('LightGBM 版のアンサンブルは、旧エンジンと LightGBM の型の期待値の順位の平均', () => {
    const s = withLgbm()
    const ids = crowdLines(s.events).map((e) => e.id)
    const expected = combineByRank(ids, m1LegacyRates(s, [101]), lgbmExpectedDetection(s))
    expect(m1EnsembleScores(s, [101])).toEqual(expected)
    // Claude 版とは群衆側の値が違う
    const claude = crowdExpectedDetection(s, m1CrowdFitFor('qf', 'claude'))
    expect(ids.some((id) => expected.find((r) => r.eventId === id)!.crowdExpected !== claude.get(id))).toBe(true)
    expect(percentileRanks(ids.map((id) => lgbmExpectedDetection(s).get(id)))).toEqual(expected.map((r) => r.crowdRank))
  })

  it('スキーマは lgbm を 0〜1 で受け付け、範囲外は弾く', () => {
    const s = withLgbm()
    expect(scriptSchema.safeParse(s).success).toBe(true)
    const bad = structuredClone(s)
    bad.events[0]!.lgbm = 1.5
    expect(scriptSchema.safeParse(bad).success).toBe(false)
  })
})
