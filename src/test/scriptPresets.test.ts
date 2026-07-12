import { describe, expect, it } from 'vitest'
import { findScriptPreset, SCRIPT_PRESETS } from '../simulation/presets/scriptPresets'
import { validateScript } from '../schemas'
import { buildPlaybackModelFromConfig, frameAt } from '../simulation/playback'
import { makeDefaultConfig } from '../features/setup/defaultConfig'

describe('同梱サンプル台本プリセット', () => {
  it('すべての SCRIPT_PRESETS が整合性ルールを含むスキーマ検証を通る', () => {
    for (const preset of SCRIPT_PRESETS) {
      const result = validateScript(preset.script)
      if (!result.ok) {
        throw new Error(`${preset.id} が検証失敗: ${JSON.stringify(result.errors)}`)
      }
      expect(result.ok).toBe(true)
    }
  })

  it('id はすべてユニーク（scrp_ / scr_ プレフィックス）', () => {
    const presetIds = SCRIPT_PRESETS.map((p) => p.id)
    const scriptIds = SCRIPT_PRESETS.map((p) => p.script.id)
    expect(new Set(presetIds).size).toBe(presetIds.length)
    expect(new Set(scriptIds).size).toBe(scriptIds.length)
  })

  it.each([
    ['scrp_nekojita', '漫才「猫舌」'],
    ['scrp_waiter', 'コント「新人ウェイター」'],
  ])('%s (%s) が存在し、シミュレーションで笑いが発生する', (id) => {
    const preset = findScriptPreset(id)
    expect(preset).toBeDefined()
    if (preset === undefined) return

    const config = makeDefaultConfig()
    config.script = structuredClone(preset.script)
    config.audienceSpec.size = 30
    const res = buildPlaybackModelFromConfig(config)
    expect(res.ok).toBe(true)
    const model = res.model
    if (model === undefined) return

    let peak = 0
    for (let tick = 0; tick <= model.totalTicks; tick++) {
      peak = Math.max(peak, frameAt(model, tick).room.laughterLevel)
    }
    expect(peak).toBeGreaterThan(0)
  })

  it('3 本以上（漫才 / コント）が同梱されている（ui_design §1）', () => {
    expect(SCRIPT_PRESETS.length).toBeGreaterThanOrEqual(3)
    const formats = new Set(SCRIPT_PRESETS.map((p) => p.script.format))
    expect(formats.has('manzai')).toBe(true)
    expect(formats.has('conte')).toBe(true)
  })
})
