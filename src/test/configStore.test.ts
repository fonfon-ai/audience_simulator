import { describe, expect, it } from 'vitest'
import { configReducer, type ConfigState } from '../app/store/configStore'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { SCRIPT_PRESET_RUSUBAN, SCRIPT_PRESETS } from '../simulation/presets/scriptPresets'
import { validateSimulationConfig } from '../schemas'

function initial(): ConfigState {
  return { config: makeDefaultConfig() }
}

describe('configReducer', () => {
  it('setSeed / setAudienceTypePreset / setVenuePreset を反映する', () => {
    let s = initial()
    s = configReducer(s, { type: 'setSeed', seed: 777 })
    s = configReducer(s, { type: 'setAudienceTypePreset', presetId: 'aud_light' })
    s = configReducer(s, { type: 'setVenuePreset', presetId: 'ven_small_warm' })
    expect(s.config.seed).toBe(777)
    expect(s.config.audienceSpec.typePresetId).toBe('aud_light')
    expect(s.config.venuePresetId).toBe('ven_small_warm')
  })

  it('setTitle / setFormat / setDurationSeconds を反映し、durationSeconds は下限クランプ', () => {
    let s = initial()
    s = configReducer(s, { type: 'setTitle', title: '新タイトル' })
    s = configReducer(s, { type: 'setFormat', format: 'rakugo' })
    s = configReducer(s, { type: 'setDurationSeconds', durationSeconds: 200 })
    expect(s.config.script.title).toBe('新タイトル')
    expect(s.config.script.format).toBe('rakugo')
    expect(s.config.script.durationSeconds).toBe(200)
    // 負値は 0 にクランプ
    s = configReducer(s, { type: 'setDurationSeconds', durationSeconds: -10 })
    expect(s.config.script.durationSeconds).toBe(0)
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

  it('addEvent は満尺の台本でも durationSeconds を自動延長し、検証を通す（S9レビュー #1）', () => {
    const s0 = initial()
    // 既定 RUSUBAN は末尾イベントが durationSeconds を使い切っている
    const before = s0.config.script.durationSeconds
    const s1 = configReducer(s0, { type: 'addEvent' })
    const last = s1.config.script.events.at(-1)
    expect(last).toBeDefined()
    if (last !== undefined) {
      expect(s1.config.script.durationSeconds).toBeGreaterThanOrEqual(last.startTime + last.duration)
    }
    expect(s1.config.script.durationSeconds).toBeGreaterThanOrEqual(before)
    // 追加直後も設定全体が検証を通る（整合性ルール 3 違反で実行不可にならない）
    expect(validateSimulationConfig(s1.config).ok).toBe(true)
  })

  it('duplicateEvent は新 ID を採番し、元の直後に startTime をずらして挿入する（S9レビュー #14）', () => {
    const s0 = initial()
    const src = s0.config.script.events[0]
    if (src === undefined) throw new Error('前提: イベントが 1 件以上ある')
    const s1 = configReducer(s0, { type: 'duplicateEvent', id: src.id })
    const ids = s1.config.script.events.map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length) // ID 一意（衝突しない）
    const idx = s1.config.script.events.findIndex((e) => e.id === src.id)
    const copy = s1.config.script.events[idx + 1]
    expect(copy).toBeDefined()
    if (copy !== undefined) {
      expect(copy.id).not.toBe(src.id)
      expect(copy.startTime).toBe(src.startTime + src.duration)
      expect(copy.text).toBe(src.text)
    }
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

  it('loadScriptPreset は既知プリセットで script を差し替え（deep clone）、未知 ID では不変', () => {
    const s0 = initial()
    // 既知プリセット読込: title を汚してもプリセット内容へ置き換わる
    const dirtied = configReducer(s0, { type: 'setTitle', title: '汚し' })
    const knownId = SCRIPT_PRESETS[0]?.id
    if (knownId === undefined) throw new Error('前提: 台本プリセットが 1 件以上ある')
    const loaded = configReducer(dirtied, { type: 'loadScriptPreset', presetId: knownId })
    expect(loaded.config.script.id).toBe(SCRIPT_PRESET_RUSUBAN.script.id)
    expect(loaded.config.script.title).toBe(SCRIPT_PRESET_RUSUBAN.script.title)
    expect(loaded.config.script).toEqual(SCRIPT_PRESET_RUSUBAN.script)
    // deep clone: プリセット本体とは別インスタンス（参照共有していない）
    expect(loaded.config.script).not.toBe(SCRIPT_PRESET_RUSUBAN.script)
    expect(loaded.config.script.events).not.toBe(SCRIPT_PRESET_RUSUBAN.script.events)

    // 未知 ID は不変（同一参照）
    const unchanged = configReducer(s0, { type: 'loadScriptPreset', presetId: 'scr_does_not_exist' })
    expect(unchanged).toBe(s0)
  })

  it('replaceConfig は config 全体を差し替える', () => {
    const s0 = initial()
    const replacement = makeDefaultConfig()
    replacement.seed = 555
    const s1 = configReducer(s0, { type: 'replaceConfig', config: replacement })
    expect(s1.config.seed).toBe(555)
  })

  it('makeDefaultConfig は毎回プリセットから独立した deep clone を返す（S9レビュー #3/#10）', () => {
    // clone を外して共有参照に退化させると、この in-place mutation が
    // 共有プリセット・後続の makeDefaultConfig に波及して失敗する（= 実効的なガード）。
    const a = makeDefaultConfig()
    const first = a.script.events[0]
    if (first === undefined) throw new Error('前提: イベントが 1 件以上ある')
    first.text = 'MUTATED_IN_PLACE'
    first.featureVector.incongruity = 0.999

    // 後から作る default config は上の in-place mutation の影響を受けない
    const b = makeDefaultConfig()
    expect(b.script.events[0]?.text).not.toBe('MUTATED_IN_PLACE')
    expect(b.script.events[0]?.featureVector.incongruity).not.toBe(0.999)
    // 共有プリセット本体も不変
    expect(SCRIPT_PRESET_RUSUBAN.script.events[0]?.text).not.toBe('MUTATED_IN_PLACE')
    // 各 config は別インスタンス
    expect(a.script).not.toBe(b.script)
    expect(a.script).not.toBe(SCRIPT_PRESET_RUSUBAN.script)
  })
})
