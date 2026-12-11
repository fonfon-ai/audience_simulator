/**
 * 1.0.0 の群衆エンジン（docs/deviations.md DV46）のテスト。
 * - 特徴：ツッコミ語・繰り返し・長さ・台本内の分位（pandas と同じ同順位の扱い）・天丼の代わり
 * - 3 つの入力の型で特徴の数が係数の数と一致し、M-1 係数セットがスキーマを通る
 * - 群衆の判定：笑わない人の不変条件、笑いやすい人ほど先に笑う
 * - エンジン：crowd 係数があるときの検出の割合が、期待値 crowdExpectedDetection に近い
 * - crowd 係数が無いときは従来の 8 段階のまま（結果が crowd の有無で変わる＝フックが効いている）
 * - Claude の採点の書き込み
 */
import { describe, expect, it } from 'vitest'
import { modelCoefficientsSchema } from '../schemas/coefficients'
import { validateScript } from '../schemas/validate'
import { applyClaudeScores, claudeScoreUserText } from '../simulation/crowd/claudeScoring'
import {
  applyCrowdDecision,
  crowdExpectedDetection,
  expit,
  inverseStandardNormal,
} from '../simulation/crowd/crowdModel'
import {
  CROWD_FEATURE_NAMES,
  CROWD_INPUT_MODES,
  crowdFeatures,
  hasRedup,
  lineChars,
  percentileRanks,
  tsukkomiCount,
} from '../simulation/crowd/features'
import { defaultCoefficients } from '../simulation/models/coefficients'
import { M1_CROWD_FIT, m1CrowdCoefficients, m1QfCoefficients } from '../simulation/models/coefficientsM1'
import type { AudienceReaction, Script, ScriptEvent } from '../simulation/models/types'
import { findAudienceTypePreset } from '../simulation/presets/audiencePresets'
import { SCRIPT_PRESET_RUSUBAN } from '../simulation/presets/scriptPresets'
import { findVenuePreset } from '../simulation/presets/venuePresets'
import { runSimulation } from '../simulation/runSimulation'

const base = SCRIPT_PRESET_RUSUBAN.script

function line(id: string, startTime: number, text: string, extra: Partial<ScriptEvent> = {}): ScriptEvent {
  const template = base.events.find((e) => e.performerId !== null)
  if (template === undefined) throw new Error('template missing')
  return { ...template, id, startTime, duration: 2, text, eventType: 'premise', targetEventIds: undefined, ...extra }
}

describe('features', () => {
  it('counts tsukkomi words, repeats and characters like the Python rules', () => {
    expect(tsukkomiCount('なんでやねん いやいや違うやろ')).toBe(3)
    expect(tsukkomiCount('こんにちは')).toBe(0)
    expect(hasRedup('ドンドンいこう')).toBe(true)
    expect(hasRedup('こんにちは')).toBe(false)
    expect(lineChars('こんにちは、 世界！')).toBe(7)
    expect(lineChars('ラーメン')).toBe(4)
  })

  it('ranks like pandas rank(pct=True) and gives 0.5 to missing values', () => {
    expect(percentileRanks([3, 1, 3, undefined])).toEqual([5 / 6, 1 / 3, 5 / 6, 0.5])
  })

  it('makes one value per feature name in every mode, and marks a far repeat as a callback', () => {
    const events = [
      line('a', 0, 'ラーメン屋に行きたい'),
      line('b', 5, 'なんでやねん', { eventType: 'tsukkomi' }),
      line('c', 30, 'ラーメン屋やないか', { eventType: 'joke' }),
    ]
    for (const mode of CROWD_INPUT_MODES) {
      const rows = crowdFeatures(events, mode, 60)
      expect(rows).toHaveLength(3)
      for (const r of rows) expect(r.x).toHaveLength(CROWD_FEATURE_NAMES[mode].length)
    }
    const text = crowdFeatures(events, 'text', 60)
    const cb = CROWD_FEATURE_NAMES.text.indexOf('cb')
    const nextTsk = CROWD_FEATURE_NAMES.text.indexOf('nextTsk')
    expect(text.map((r) => r.x[cb])).toEqual([0, 0, 1])
    expect(text[0]?.x[nextTsk]).toBe(1)
    const marks = crowdFeatures(events, 'marks', 60)
    expect(marks.map((r) => [r.x[0], r.x[1]])).toEqual([[0, 0], [0, 1], [1, 0]])
  })
})

describe('coefficients', () => {
  it('keeps the default set without a crowd engine', () => {
    expect(defaultCoefficients.crowd).toBeUndefined()
  })

  it('validates the M-1 crowd sets for all three modes', () => {
    for (const mode of CROWD_INPUT_MODES) {
      const c = m1CrowdCoefficients(mode)
      expect(modelCoefficientsSchema.safeParse(c).success).toBe(true)
      expect(c.crowd?.inputMode).toBe(mode)
      expect(M1_CROWD_FIT.modes[mode].weights).toHaveLength(CROWD_FEATURE_NAMES[mode].length)
    }
  })

  it('rejects a detect fraction outside (0, 1)', () => {
    const bad = { ...m1CrowdCoefficients('text'), crowd: { ...M1_CROWD_FIT, detectFraction: 1 } }
    expect(modelCoefficientsSchema.safeParse(bad).success).toBe(false)
  })
})

describe('crowd decision', () => {
  const reaction: AudienceReaction = {
    agentId: 'a', eventId: 'e', understood: true, comprehensionConfidence: 1, appraisal: 1, amusement: 0.5,
    offense: 0, surprise: 0, empathy: 0, laughProbability: 0.9, laughed: true, laughIntensity: 0.8,
    laughDuration: 2, reactionDelay: 0.3, socialContagionContribution: 0.2, primaryReason: 'x', secondaryReasons: [],
  }

  it('laughs only when the person threshold quantile is below the share', () => {
    const yes = applyCrowdDecision(reaction, 0.3, 0.1, 3)
    expect(yes.laughed).toBe(true)
    expect(yes.noLaughReason).toBeUndefined()
    const no = applyCrowdDecision(reaction, 0.3, 0.5, 3)
    expect(no.laughed).toBe(false)
    expect(no.laughIntensity).toBe(0)
    expect(no.laughDuration).toBe(0)
    expect(no.noLaughReason).toBe('understoodNotAmused')
  })

  it('inverts the standard normal accurately', () => {
    expect(inverseStandardNormal(0.5)).toBeCloseTo(0, 9)
    expect(inverseStandardNormal(0.975)).toBeCloseTo(1.959964, 5)
    expect(inverseStandardNormal(0.01)).toBeCloseTo(-2.326348, 5)
  })
})

describe('engine with the crowd set', () => {
  const aud = findAudienceTypePreset('aud_general_theater')
  const ven = findVenuePreset('ven_contest_prelim')
  if (aud === undefined || ven === undefined) throw new Error('preset missing')
  const coeff = m1CrowdCoefficients('marks')

  it('matches the expected detection rate over many runs', () => {
    const expected = crowdExpectedDetection(base, coeff.crowd!)
    const runs = 80
    const hits = new Map<string, number>()
    for (let seed = 1; seed <= runs; seed++) {
      const r = runSimulation({
        seed, script: base, audienceTypePreset: aud, audienceRegionPreset: null, audienceSize: 60,
        venuePreset: ven, coeff,
      })
      for (const m of r.eventMetrics) {
        const detected = (m.expressedLaughRate ?? 0) >= coeff.crowd!.detectFraction - 1e-9 ? 1 : 0
        hits.set(m.eventId, (hits.get(m.eventId) ?? 0) + detected / runs)
      }
    }
    const ids = [...expected.keys()]
    const meanExpected = ids.reduce((s, id) => s + expected.get(id)!, 0) / ids.length
    const meanSim = ids.reduce((s, id) => s + (hits.get(id) ?? 0), 0) / ids.length
    expect(Math.abs(meanSim - meanExpected)).toBeLessThan(0.06)
  }, 60_000)

  it('changes the result versus the 8-stage engine (the hook is active)', () => {
    const args = { seed: 7, script: base, audienceTypePreset: aud, audienceRegionPreset: null, audienceSize: 60, venuePreset: ven }
    const crowd = runSimulation({ ...args, coeff })
    const legacy = runSimulation({ ...args, coeff: m1QfCoefficients })
    const rate = (r: typeof crowd) => r.eventMetrics.map((m) => m.expressedLaughRate)
    expect(rate(crowd)).not.toEqual(rate(legacy))
  })

  it('is reproducible for the same seed', () => {
    const args = { seed: 11, script: base, audienceTypePreset: aud, audienceRegionPreset: null, audienceSize: 60, venuePreset: ven, coeff }
    expect(runSimulation(args).eventMetrics).toEqual(runSimulation(args).eventMetrics)
  })

  it('gives higher expected detection to a higher Claude score, other things equal', () => {
    const s: Script = {
      ...base,
      events: base.events.map((e, k) => ({ ...e, claude: { role: 'boke' as const, laugh: k % 10 } })),
    }
    const exp = crowdExpectedDetection(s, m1CrowdCoefficients('claude').crowd!)
    const lo = s.events.find((e) => e.claude?.laugh === 0)
    const hi = s.events.find((e) => e.claude?.laugh === 9)
    if (lo && hi && lo.text === hi.text) expect(exp.get(hi.id)!).toBeGreaterThan(exp.get(lo.id)!)
    expect(expit(0)).toBe(0.5)
  })
})

describe('Claude scoring', () => {
  it('numbers lines from 1 and writes scores back, listing missing lines', () => {
    const s: Script = { ...base, events: [line('a', 0, 'こんにちは'), line('b', 3, 'なんでやねん')] }
    expect(claudeScoreUserText(s)).toBe('漫才の文字起こし（2文）:\n[1] こんにちは\n[2] なんでやねん')
    const { script, missing } = applyClaudeScores(s, {
      sentences: [{ i: 2, role: 'tsukkomi', laugh: 12, incongruity: 0, tsukkomi: 5, callback: false, wordplay: false }],
    })
    expect(missing).toEqual([1])
    expect(script.events[0]?.claude).toBeUndefined()
    expect(script.events[1]?.claude).toEqual({ role: 'tsukkomi', laugh: 10 })
    expect(validateScript(script).ok).toBe(true)
  })

  it('rejects a response without sentences', () => {
    expect(() => applyClaudeScores(base, { foo: 1 })).toThrow()
  })
})
