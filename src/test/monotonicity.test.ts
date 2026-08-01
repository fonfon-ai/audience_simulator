/**
 * モデル挙動の傾向テスト（docs/validation_plan.md §3）。
 * 係数の絶対値ではなく**方向**を固定する。多 seed 平均（32 固定 seed）で比較し、
 * フレーク防止のため seed 列は 0..31 に固定する（結果は完全に決定的）。
 */
import { describe, expect, it } from 'vitest'
import { generateAudience, seatColumns } from '../simulation/generate/generateAudience'
import { defaultCoefficients } from '../simulation/models/coefficients'
import type { AudienceAgent, AudiencePreset, VenueTraits } from '../simulation/models/types'
import { evaluateReaction } from '../simulation/pipeline/evaluateReaction'
import { createRng, RNG_STREAMS } from '../simulation/rng/rng'
import { findAudienceTypePreset } from '../simulation/presets/audiencePresets'
import { makeEvent, makeVenueState } from './helpers/pipelineFixtures'

const SEEDS = Array.from({ length: 32 }, (_, i) => i)
const AGENT_COUNT = 50

const VENUE_TRAITS: VenueTraits = {
  capacity: 100,
  intimacy: 0.5,
  baselineWarmth: 0.5,
  contextLabel: 'test',
}
const ROW_COUNT = Math.ceil(VENUE_TRAITS.capacity / seatColumns(VENUE_TRAITS.capacity))

function generalPreset(): AudiencePreset {
  const preset = findAudienceTypePreset('aud_general_theater')
  if (preset === undefined) throw new Error('aud_general_theater が見つかりません')
  return preset
}

function makeAgents(preset: AudiencePreset): AudienceAgent[] {
  return generateAudience({
    seed: 12345,
    preset,
    size: AGENT_COUNT,
    performers: [{ id: 'prf_a', name: 'テスト演者', basePopularity: 0.5 }],
    venue: VENUE_TRAITS,
  })
}

/** 32 固定 seed × 全 agent で反応を評価し、集計値の平均を返す */
function averageRate(
  agents: AudienceAgent[],
  event: ReturnType<typeof makeEvent>,
  metric: (reactions: ReturnType<typeof evaluateReaction>[]) => number,
): number {
  const venue = makeVenueState()
  let total = 0
  for (const seed of SEEDS) {
    const reactions = agents.map((agent) =>
      evaluateReaction(
        {
          agent,
          event,
          format: 'manzai',
          venue,
          rowCount: ROW_COUNT,
          social: { intimacy: 0.5, neighborMeanIntensity: 0 },
          coeff: defaultCoefficients,
        },
        createRng(seed, RNG_STREAMS.agent(agent.id)),
      ),
    )
    total += metric(reactions)
  }
  return total / SEEDS.length
}

describe('単調性: comprehensibility → comprehensionRate（S5 完了条件）', () => {
  it('comprehensibility を上げると comprehensionRate が単調非減少', () => {
    const agents = makeAgents(generalPreset())
    const rates = [0.1, 0.5, 0.9].map((comprehensibility) =>
      averageRate(
        agents,
        makeEvent({}, { comprehensibility }),
        (reactions) => reactions.filter((r) => r.understood).length / reactions.length,
      ),
    )
    const [low, mid, high] = rates
    if (low === undefined || mid === undefined || high === undefined) throw new Error('unreachable')
    expect(mid).toBeGreaterThanOrEqual(low)
    expect(high).toBeGreaterThanOrEqual(mid)
    // 全体としては明確に増加していること（自明な水平線での偶然通過を防ぐ）
    expect(high).toBeGreaterThan(low + 0.1)
  })
})

describe('単調性: inhibition → expressedLaughRate / suppressed（S5 完了条件）', () => {
  /** inhibition の平均だけを変えた一様プリセット（sd=0 相当の直接比較のため general から派生） */
  function presetWithInhibition(mean: number): AudiencePreset {
    const base = generalPreset()
    return {
      ...base,
      id: `aud_test_inhibition_${String(mean)}`,
      paramDistributions: {
        ...base.paramDistributions,
        inhibition: { mean, sd: 0 },
      },
    }
  }

  // 表出が起こりやすい強めのネタで比較する
  const strongJoke = makeEvent(
    {},
    { incongruity: 0.9, surprise: 0.8, comprehensibility: 1, relatability: 0.6 },
    { emotionalIntensity: 0.8, pauseAfter: 0.8 },
  )

  it('inhibition を上げると expressedLaughRate が単調非増加', () => {
    const rates = [0.1, 0.5, 0.9].map((mean) =>
      averageRate(
        makeAgents(presetWithInhibition(mean)),
        strongJoke,
        (reactions) => reactions.filter((r) => r.laughed).length / reactions.length,
      ),
    )
    const [low, mid, high] = rates
    if (low === undefined || mid === undefined || high === undefined) throw new Error('unreachable')
    expect(mid).toBeLessThanOrEqual(low)
    expect(high).toBeLessThanOrEqual(mid)
    expect(high).toBeLessThan(low - 0.05)
  })

  it('inhibition を上げると suppressed 比率が単調非減少', () => {
    const rates = [0.1, 0.5, 0.9].map((mean) =>
      averageRate(
        makeAgents(presetWithInhibition(mean)),
        strongJoke,
        (reactions) => reactions.filter((r) => r.noLaughReason === 'suppressed').length / reactions.length,
      ),
    )
    const [low, mid, high] = rates
    if (low === undefined || mid === undefined || high === undefined) throw new Error('unreachable')
    expect(mid).toBeGreaterThanOrEqual(low)
    expect(high).toBeGreaterThanOrEqual(mid)
    expect(high).toBeGreaterThan(low)
  })
})
