import { describe, expect, it } from 'vitest'
import { configReducer, type ConfigState } from '../app/store/configStore'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { validateSimulationConfig } from '../schemas'
import { audienceModelOf, claudeScoreCoverage, withAudienceModel } from '../simulation/crowd/audienceModel'
import { M1_CROWD_FIT } from '../simulation/models/coefficientsM1'
import { resolveCoefficients } from '../simulation/playback'

function initial(): ConfigState {
  return { config: makeDefaultConfig() }
}

describe('観客モデルの選択（1.0.0、DV46）', () => {
  it('既定は従来モデルで、上書きは無い', () => {
    const s = initial()
    expect(audienceModelOf(s.config.coefficientsOverride)).toBe('legacy')
    expect(s.config.coefficientsOverride).toBeUndefined()
  })

  it('群衆モデルを選ぶと coefficientsOverride.crowd に入り、検証を通り、係数に反映される', () => {
    for (const choice of ['text', 'marks', 'claude'] as const) {
      const s = configReducer(initial(), { type: 'setAudienceModel', choice })
      expect(audienceModelOf(s.config.coefficientsOverride)).toBe(choice)
      expect(validateSimulationConfig(s.config).ok).toBe(true)
      const crowd = resolveCoefficients(s.config).crowd
      expect(crowd?.inputMode).toBe(choice)
      expect(crowd?.modes[choice].intercept).toBe(M1_CROWD_FIT.modes[choice].intercept)
    }
  })

  it('従来モデルに戻すと上書きが消える', () => {
    let s = configReducer(initial(), { type: 'setAudienceModel', choice: 'claude' })
    s = configReducer(s, { type: 'setAudienceModel', choice: 'legacy' })
    expect(s.config.coefficientsOverride).toBeUndefined()
    expect(resolveCoefficients(s.config).crowd).toBeUndefined()
  })

  it('型を切り替えても、手で変えた群衆の値と他の上書きは保つ', () => {
    const base = { crowd: { ...M1_CROWD_FIT, roomOffset: -0.7, inputMode: 'text' as const } }
    const next = withAudienceModel(base, 'marks')
    expect(next?.crowd?.inputMode).toBe('marks')
    expect(next?.crowd?.roomOffset).toBe(-0.7)
    expect(withAudienceModel(base, 'legacy')).toBeUndefined()
  })

  it('Claude の採点の付いた文を数える（silence を除く）', () => {
    const script = structuredClone(initial().config.script)
    const lines = script.events.filter((e) => e.eventType !== 'silence')
    const first = lines[0]
    if (first !== undefined) first.claude = { role: 'boke', laugh: 6 }
    expect(claudeScoreCoverage(script)).toEqual({ scored: lines.length > 0 ? 1 : 0, lines: lines.length })
  })
})
