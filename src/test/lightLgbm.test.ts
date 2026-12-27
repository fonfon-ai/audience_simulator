/**
 * ブラウザだけで動く軽い LightGBM（1.4.0、docs/deviations.md DV50）のテスト。
 * M-1 の書き起こしは使わない（Python との一致は M-1 側 scripts/m1_cas_light_lgbm_parity.mjs で、404 演目の全文で確認）。
 */
import { describe, expect, it } from 'vitest'
import { crowdLines, percentileRanks } from '../simulation/crowd/features'
import {
  isJapaneseScript,
  lightFeatures,
  lightLineProbabilities,
  lightSentenceProbabilities,
  lightSentences,
  murmur3,
} from '../simulation/crowd/lightLgbm'
import { lightLgbmModel } from '../simulation/crowd/lightLgbmModel'
import {
  lightExpectedDetection,
  m1EnsembleCrowdSource,
  m1EnsembleLgbm,
  m1EnsembleScores,
} from '../simulation/ensemble/m1Ensemble'
import type { Script } from '../simulation/models/types'
import { SCRIPT_PRESET_NAVI } from '../simulation/presets/scriptPresets'

const navi: Script = SCRIPT_PRESET_NAVI.script
const model = lightLgbmModel()

function english(): Script {
  const s = structuredClone(navi)
  s.events.forEach((e, k) => {
    e.text = `This is line ${k}.`
  })
  return s
}

describe('軽い LightGBM（1.4.0、DV50）', () => {
  it('ハッシュは scikit-learn の murmurhash3_32（seed 0）と同じ', () => {
    // 期待値は sklearn.utils.murmurhash3_32 で出したもの
    expect(['', 'a', 'なん', 'なんで', '漫才😀'].map(murmur3)).toEqual([
      0, 1009084850, -1293826901, -1184224033, -2146984701,
    ])
  })

  it('行を句点で文に切り、記号を除く。記号だけなら文はない', () => {
    expect(lightSentences('二度寝を経由地にすな！　起こせや！')).toEqual(['二度寝を経由地にすな', '起こせや'])
    expect(lightSentences('「この先、渋滞です。……あなたの人生も」')).toEqual(['この先渋滞です', 'あなたの人生も'])
    expect(lightSentences('……！')).toEqual([])
  })

  it('特徴は長さを code point で数え、前後の文がないところは NaN', () => {
    const f = lightFeatures(['なんでやねん', '😀です'], model)
    const at = (j: number, name: string): number => f[j]![model.features.indexOf(name)]!
    expect([at(0, 'chars'), at(1, 'chars')]).toEqual([6, 3])
    expect([at(0, 'tsuk'), at(0, 'kansai'), at(0, 'opener'), at(1, 'polite')]).toEqual([1, 1, 1, 1])
    expect([at(0, 'fin_ん'), at(1, 'fin_ん')]).toEqual([1, 0])
    expect([at(0, 'pos'), at(0, 'to_end'), at(1, 'from_start')]).toEqual([6 / 9, 3, 6])
    expect(at(0, 'prev_chars')).toBeNaN()
    expect(at(1, 'next_chars')).toBeNaN()
    expect(at(0, 'next_chars')).toBe(3)
  })

  it('モデルは 404 演目の学習で、日本語の文字を含まない（特徴の名前の文末の助詞を除く）', () => {
    expect(model.train.acts).toBe(404)
    expect(model.trees.map((t) => t.length)).toEqual([400, 400, 400])
    const { features, ...rest } = model
    expect(JSON.stringify(rest)).toMatch(/^[\x20-\x7e]*$/)
    expect(features.length).toBe(35)
  })

  it('行に文が複数あれば 1 − Π(1 − p) でまとめ、値は 0〜1', () => {
    const lines = crowdLines(navi.events)
    const cut = lines.map((e) => lightSentences(e.text))
    const p = lightSentenceProbabilities(cut.flat(), model)
    const byLine = lightLineProbabilities(navi, model)
    let k = 0
    lines.forEach((e, j) => {
      const q = cut[j]!.reduce((a) => a * (1 - p[k++]!), 1)
      expect(byLine.get(e.id)).toBeCloseTo(1 - q, 12)
      expect(byLine.get(e.id)).toBeGreaterThan(0)
      expect(byLine.get(e.id)).toBeLessThan(1)
    })
  })

  it('確率も採点もない日本語の台本で使い、英語・採点つきの台本では使わない', () => {
    expect(m1EnsembleCrowdSource(navi)).toBe('light')
    expect(m1EnsembleLgbm(navi)!.size).toBe(crowdLines(navi.events).length)
    expect(isJapaneseScript(english())).toBe(false)
    expect(m1EnsembleCrowdSource(english())).toBe('claude')
    expect(m1EnsembleLgbm(english())).toBeUndefined()
    const scored = structuredClone(navi)
    scored.events.forEach((e) => {
      e.claude = { role: 'boke', laugh: 5 }
    })
    expect(m1EnsembleCrowdSource(scored)).toBe('claude')
  })

  it('アンサンブルの群衆エンジン側は、軽い LightGBM の期待値の順位', () => {
    const ex = lightExpectedDetection(navi)
    const out = m1EnsembleScores(navi, [101])
    expect(out.map((r) => r.crowdExpected)).toEqual(out.map((r) => ex.get(r.eventId)))
    expect(out.map((r) => r.crowdRank)).toEqual(percentileRanks(out.map((r) => ex.get(r.eventId))))
  })
})
