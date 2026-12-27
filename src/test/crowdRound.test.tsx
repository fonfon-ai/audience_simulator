import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ConfigProvider, configReducer, type ConfigState } from '../app/store/configStore'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { RunConditionsPanel } from '../features/setup/RunConditionsPanel'
import { LocaleProvider } from '../i18n/locale'
import { modelCoefficientsSchema } from '../schemas/coefficients'
import { validateSimulationConfig } from '../schemas'
import { crowdRoundOf, withAudienceModel, withCrowdRound } from '../simulation/crowd/audienceModel'
import { crowdExpectedDetection, crowdLinearPredictors } from '../simulation/crowd/crowdModel'
import { CROWD_INPUT_MODES } from '../simulation/crowd/features'
import {
  M1_CROWD_FIT,
  M1_CROWD_ROUNDS,
  M1_ROUNDS,
  m1CrowdCoefficients,
  m1CrowdFitFor,
} from '../simulation/models/coefficientsM1'
import { MODEL_VERSION } from '../simulation/models/coefficients'
import { resolveCoefficients } from '../simulation/playback'

function initial(): ConfigState {
  return { config: makeDefaultConfig() }
}

describe('群衆モデルの回ごとの量と演目の差（1.1.0、DV47）', () => {
  it('modelVersion は 1.1.0 以降（1.2.0 で M-1 アンサンブル、1.3.0 で LightGBM の型、1.4.0 で軽い LightGBM を追加）', () => {
    expect(MODEL_VERSION).toBe('cas-model-1.4.0')
  })

  it('3 つの回 × 3 つの型の係数が検証を通り、回の値が入る', () => {
    for (const round of M1_ROUNDS) {
      for (const mode of CROWD_INPUT_MODES) {
        const c = m1CrowdCoefficients(mode, round)
        expect(modelCoefficientsSchema.safeParse(c).success).toBe(true)
        expect(c.crowd?.modes[mode].actSd).toBe(M1_CROWD_ROUNDS[round][mode].actSd)
        expect(c.crowd?.modes[mode].roomOffset ?? 0).toBe(M1_CROWD_ROUNDS[round][mode].roomOffset)
        expect(c.crowd?.modes[mode].weights).toEqual(M1_CROWD_FIT.modes[mode].weights)
      }
    }
  })

  it('1・3 回戦は準々決勝より量が少なく、演目の差が大きい', () => {
    for (const mode of CROWD_INPUT_MODES) {
      const qf = M1_CROWD_ROUNDS.qf[mode]
      for (const round of ['r3', 'r1'] as const) {
        expect(M1_CROWD_ROUNDS[round][mode].roomOffset).toBeLessThan(qf.roomOffset)
        expect(M1_CROWD_ROUNDS[round][mode].actSd).toBeGreaterThan(qf.actSd)
      }
    }
  })

  it('型ごとの roomOffset は η にそのまま足され、期待値を下げる', () => {
    const script = initial().config.script
    const qf = m1CrowdFitFor('qf', 'claude')
    const r1 = m1CrowdFitFor('r1', 'claude')
    const etaQf = crowdLinearPredictors(script, qf)
    const etaR1 = crowdLinearPredictors(script, r1)
    for (const [id, eta] of etaQf) {
      expect(etaR1.get(id)).toBeCloseTo(eta + M1_CROWD_ROUNDS.r1.claude.roomOffset, 12)
    }
    const meanOf = (m: Map<string, number>): number => [...m.values()].reduce((s, v) => s + v, 0) / m.size
    expect(meanOf(crowdExpectedDetection(script, r1))).toBeLessThan(meanOf(crowdExpectedDetection(script, qf)))
  })

  it('roomOffset の無い古い群衆係数（1.0.0 の形）もそのまま読める', () => {
    expect('roomOffset' in M1_CROWD_FIT.modes.text).toBe(false)
    expect(modelCoefficientsSchema.safeParse({ ...m1CrowdCoefficients('text'), crowd: M1_CROWD_FIT }).success).toBe(true)
  })

  it('画面の状態：群衆モデルを選ぶと準々決勝、回を選ぶとその値、手で変えると custom', () => {
    let s = configReducer(initial(), { type: 'setAudienceModel', choice: 'marks' })
    expect(crowdRoundOf(s.config.coefficientsOverride)).toBe('qf')
    s = configReducer(s, { type: 'setCrowdRound', round: 'r1' })
    expect(crowdRoundOf(s.config.coefficientsOverride)).toBe('r1')
    expect(validateSimulationConfig(s.config).ok).toBe(true)
    const crowd = resolveCoefficients(s.config).crowd
    expect(crowd?.inputMode).toBe('marks')
    expect(crowd?.modes.marks.actSd).toBe(M1_CROWD_ROUNDS.r1.marks.actSd)
    // 型を切り替えても回の値は保つ
    s = configReducer(s, { type: 'setAudienceModel', choice: 'text' })
    expect(crowdRoundOf(s.config.coefficientsOverride)).toBe('r1')
    // 手で変えたら custom
    const edited = s.config.coefficientsOverride
    const crowdEdited = edited?.crowd
    if (crowdEdited === undefined) throw new Error('crowd missing')
    const hand = { ...edited, crowd: { ...crowdEdited, modes: { ...crowdEdited.modes, text: { ...crowdEdited.modes.text, actSd: 0.5 } } } }
    expect(crowdRoundOf(hand)).toBe('custom')
    // 従来モデルでは回は無く、回の操作は何も変えない
    expect(crowdRoundOf(undefined)).toBeUndefined()
    expect(withCrowdRound(undefined, 'r3')).toBeUndefined()
    const legacy = configReducer(initial(), { type: 'setCrowdRound', round: 'r3' })
    expect(legacy.config.coefficientsOverride).toBeUndefined()
  })

  it('画面：群衆モデルのときだけ「会場の回」を選べる', () => {
    render(
      <LocaleProvider initialLocale="ja" persist={false}>
        <ConfigProvider initialConfig={makeDefaultConfig('ja')}>
          <RunConditionsPanel />
        </ConfigProvider>
      </LocaleProvider>,
    )
    expect(screen.queryByRole('combobox', { name: '会場の回（M-1）' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: '観客モデル' }), { target: { value: 'claude' } })
    const round = screen.getByRole('combobox', { name: '会場の回（M-1）' })
    expect(within(round).getAllByRole('option')).toHaveLength(3)
    expect((round as HTMLSelectElement).value).toBe('qf')
    fireEvent.change(round, { target: { value: 'r1' } })
    expect((round as HTMLSelectElement).value).toBe('r1')
    expect(screen.getByText(/実際の笑いの割合 6.7%/)).toBeInTheDocument()
  })

  it('withAudienceModel の既定は準々決勝の値', () => {
    expect(crowdRoundOf(withAudienceModel(undefined, 'claude'))).toBe('qf')
  })
})
