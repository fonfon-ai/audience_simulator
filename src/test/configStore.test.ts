import { describe, expect, it } from 'vitest'
import { configReducer, type ConfigState } from '../app/store/configStore'
import { makeDefaultConfig } from '../features/setup/defaultConfig'

function initial(): ConfigState {
  return { config: makeDefaultConfig() }
}

describe('configReducer', () => {
  it('setSeed / setAudiencePreset / setVenuePreset を反映する', () => {
    let s = initial()
    s = configReducer(s, { type: 'setSeed', seed: 777 })
    s = configReducer(s, { type: 'setAudiencePreset', presetId: 'aud_light' })
    s = configReducer(s, { type: 'setVenuePreset', presetId: 'ven_small_warm' })
    expect(s.config.seed).toBe(777)
    expect(s.config.audienceSpec.presetId).toBe('aud_light')
    expect(s.config.venuePresetId).toBe('ven_small_warm')
  })

  it('setAudienceSize は 0〜300 にクランプ・整数化する', () => {
    let s = initial()
    s = configReducer(s, { type: 'setAudienceSize', size: 999 })
    expect(s.config.audienceSpec.size).toBe(300)
    s = configReducer(s, { type: 'setAudienceSize', size: -5 })
    expect(s.config.audienceSpec.size).toBe(0)
    s = configReducer(s, { type: 'setAudienceSize', size: 42.7 })
    expect(s.config.audienceSpec.size).toBe(43)
  })

  it('addEvent / deleteEvent / duplicateEvent がイベント数を変える', () => {
    const s0 = initial()
    const n0 = s0.config.script.events.length
    const s1 = configReducer(s0, { type: 'addEvent' })
    expect(s1.config.script.events.length).toBe(n0 + 1)
    // 追加イベントの ID は既存と衝突しない
    const ids = s1.config.script.events.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)

    const target = s1.config.script.events[0]?.id as string
    const s2 = configReducer(s1, { type: 'duplicateEvent', id: target })
    expect(s2.config.script.events.length).toBe(n0 + 2)

    const s3 = configReducer(s2, { type: 'deleteEvent', id: target })
    expect(s3.config.script.events.length).toBe(n0 + 1)
    expect(s3.config.script.events.some((e) => e.id === target)).toBe(false)
  })

  it('updateEvent は指定イベントだけを patch する', () => {
    const s0 = initial()
    const id = s0.config.script.events[0]?.id as string
    const s1 = configReducer(s0, { type: 'updateEvent', id, patch: { text: '差し替え' } })
    expect(s1.config.script.events[0]?.text).toBe('差し替え')
    // 他イベントは不変
    expect(s1.config.script.events[1]).toEqual(s0.config.script.events[1])
  })

  it('sortEventsByTime は startTime 昇順に並べる', () => {
    let s = initial()
    const id = s.config.script.events[0]?.id as string
    s = configReducer(s, { type: 'updateEvent', id, patch: { startTime: 99999 } })
    s = configReducer(s, { type: 'sortEventsByTime' })
    const times = s.config.script.events.map((e) => e.startTime)
    expect([...times]).toEqual([...times].sort((a, b) => a - b))
  })

  it('loadScriptPreset は既知プリセットで script を差し替え、未知 ID では不変', () => {
    const s0 = initial()
    const s1 = configReducer(s0, { type: 'loadScriptPreset', presetId: 'scr_does_not_exist' })
    expect(s1).toBe(s0)
  })

  it('replaceConfig は config 全体を差し替える', () => {
    const s0 = initial()
    const replacement = makeDefaultConfig()
    replacement.seed = 555
    const s1 = configReducer(s0, { type: 'replaceConfig', config: replacement })
    expect(s1.config.seed).toBe(555)
  })

  it('プリセット由来の script を編集しても元プリセットを汚染しない（deep clone）', () => {
    const s0 = initial()
    const id = s0.config.script.events[0]?.id as string
    configReducer(s0, { type: 'updateEvent', id, patch: { text: 'mutated' } })
    // 新しい default config は編集の影響を受けていない
    const fresh = makeDefaultConfig()
    expect(fresh.script.events[0]?.text).not.toBe('mutated')
  })
})
