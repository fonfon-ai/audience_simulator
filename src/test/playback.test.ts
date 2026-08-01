import { describe, expect, it } from 'vitest'
import {
  buildPlaybackModelFromConfig,
  classifyReaction,
  currentEventAt,
  frameAt,
  type PlaybackModel,
} from '../simulation/playback'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import type { AudienceReaction, ScriptEvent } from '../simulation/models/types'

function buildModel(size = 30): PlaybackModel {
  const config = makeDefaultConfig()
  config.audienceSpec.size = size
  const res = buildPlaybackModelFromConfig(config)
  if (!res.ok || res.model === undefined) throw new Error(res.error ?? 'build failed')
  return res.model
}

function reaction(overrides: Partial<AudienceReaction>): AudienceReaction {
  return {
    agentId: 'agt_0',
    eventId: 'evt_0',
    understood: true,
    comprehensionConfidence: 0.8,
    appraisal: 0.5,
    amusement: 0.5,
    offense: 0,
    surprise: 0.3,
    empathy: 0.3,
    laughProbability: 0.5,
    laughed: false,
    laughIntensity: 0,
    laughDuration: 0,
    reactionDelay: 0,
    socialContagionContribution: 0,
    primaryReason: 'x',
    secondaryReasons: [],
    ...overrides,
  }
}

describe('buildPlaybackModelFromConfig', () => {
  it('既定 config から再生モデルを構築する（agents / events / timeline を持つ）', () => {
    const model = buildModel(30)
    expect(model.agents).toHaveLength(30)
    expect(model.audienceSize).toBe(30)
    expect(model.events.length).toBeGreaterThan(0)
    expect(model.timeline.length).toBeGreaterThan(0)
    expect(model.totalTicks).toBe(Math.round(model.durationSeconds / model.tickSeconds))
    // 各 agent に座席がある
    for (const a of model.agents) {
      expect(Number.isInteger(a.seat.row)).toBe(true)
      expect(Number.isInteger(a.seat.col)).toBe(true)
    }
  })

  it('未知プリセットは ok:false でエラーを返す（例外を投げない）', () => {
    const config = makeDefaultConfig()
    config.audienceSpec.typePresetId = 'aud_does_not_exist'
    const res = buildPlaybackModelFromConfig(config)
    expect(res.ok).toBe(false)
    expect(res.error).toContain('観客タイプ')
  })

  it('決定的（同一 config で reactions / schedules 数が一致）', () => {
    const a = buildModel(25)
    const b = buildModel(25)
    expect(a.reactions.length).toBe(b.reactions.length)
    expect(a.schedules.length).toBe(b.schedules.length)
  })
})

describe('frameAt: 再構成が timeline と一致する（golden 整合）', () => {
  it('各 tick で再構成した per-agent 笑いの集計が timeline.roomLaughterLevel と一致', () => {
    const model = buildModel(40)
    // 再生範囲 [0, totalTicks] を検証（frameAt は totalTicks に clamp する）
    for (let tick = 0; tick <= model.totalTicks; tick++) {
      const frame = frameAt(model, tick)
      const sum = frame.agentIntensity.reduce((s, v) => s + v, 0)
      const reconstructed = model.audienceSize > 0 ? Math.min(1, sum / model.audienceSize) : 0
      expect(reconstructed).toBeCloseTo(frame.room.laughterLevel, 9)
    }
  })

  it('観客 0 人でもモデル構築・フレーム再構成が破綻しない（A10 デモ用）', () => {
    const model = buildModel(0)
    expect(model.agents).toHaveLength(0)
    const frame = frameAt(model, 0)
    expect(frame.agentIntensity).toHaveLength(0)
    expect(frame.room.laughterLevel).toBe(0)
  })

  it('少なくとも 1 tick で笑いが発生する（RUSUBAN サンプル）', () => {
    const model = buildModel(40)
    let peak = 0
    for (let tick = 0; tick < model.timeline.length; tick++) {
      peak = Math.max(peak, frameAt(model, tick).room.laughterLevel)
    }
    expect(peak).toBeGreaterThan(0)
  })

  it('tick が範囲外なら totalTicks / 0 にクランプされる', () => {
    const model = buildModel(10)
    expect(frameAt(model, -5).tick).toBe(0)
    expect(frameAt(model, model.totalTicks + 999).tick).toBe(model.totalTicks)
  })

  it('agentIntensity の長さは audienceSize と一致', () => {
    const model = buildModel(17)
    expect(frameAt(model, 0).agentIntensity).toHaveLength(17)
  })
})

describe('classifyReaction: 4 区別', () => {
  it('自発笑い / つられ笑いを社会項寄与で分ける（厳密 > 0.5）', () => {
    expect(classifyReaction(reaction({ laughed: true, socialContagionContribution: 0.1 }))).toBe(
      'spontaneousLaugh',
    )
    expect(classifyReaction(reaction({ laughed: true, socialContagionContribution: 0.8 }))).toBe(
      'contagionLaugh',
    )
    // 境界: ちょうど 0.5 は spontaneous（§4 と eventMetrics.socialContagionShare の > 0.5 に一致）
    expect(classifyReaction(reaction({ laughed: true, socialContagionContribution: 0.5 }))).toBe(
      'spontaneousLaugh',
    )
    expect(
      classifyReaction(reaction({ laughed: true, socialContagionContribution: 0.5001 })),
    ).toBe('contagionLaugh')
  })

  it('noLaughReason を 4 区別へマッピングする', () => {
    expect(classifyReaction(reaction({ laughed: false, noLaughReason: 'notUnderstood' }))).toBe(
      'notUnderstood',
    )
    expect(
      classifyReaction(reaction({ laughed: false, noLaughReason: 'understoodNotAmused' })),
    ).toBe('understoodNotAmused')
    expect(classifyReaction(reaction({ laughed: false, noLaughReason: 'suppressed' }))).toBe(
      'suppressed',
    )
    expect(classifyReaction(reaction({ laughed: false, noLaughReason: 'offended' }))).toBe('offended')
  })
})

describe('currentEventAt', () => {
  it('time 以下で最後に開始したイベントを返す', () => {
    const events = [
      { id: 'a', startTime: 0 } as ScriptEvent,
      { id: 'b', startTime: 10 } as ScriptEvent,
      { id: 'c', startTime: 20 } as ScriptEvent,
    ]
    expect(currentEventAt(events, 0)?.id).toBe('a')
    expect(currentEventAt(events, 15)?.id).toBe('b')
    expect(currentEventAt(events, 999)?.id).toBe('c')
  })

  it('どのイベントも始まっていなければ null', () => {
    const events = [{ id: 'a', startTime: 5 } as ScriptEvent]
    expect(currentEventAt(events, 0)).toBeNull()
  })
})
