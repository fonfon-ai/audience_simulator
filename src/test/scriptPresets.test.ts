import { describe, expect, it } from 'vitest'
import { findScriptPreset, SCRIPT_PRESETS } from '../simulation/presets/scriptPresets'
import { validateScript } from '../schemas'
import { buildPlaybackModelFromConfig, frameAt } from '../simulation/playback'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import {
  defaultScriptPresetForLocale,
  scriptPresetLanguage,
  scriptPresetsForLocale,
} from '../features/setup/scriptPresetLocale'
import { LOCALES } from '../i18n/dictionaries'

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

  it('preset id / script id はそれぞれユニーク', () => {
    const presetIds = SCRIPT_PRESETS.map((p) => p.id)
    const scriptIds = SCRIPT_PRESETS.map((p) => p.script.id)
    expect(new Set(presetIds).size).toBe(presetIds.length)
    expect(new Set(scriptIds).size).toBe(scriptIds.length)
  })

  it('preset id は scrp_ プレフィックス（script id の規約は DV30 参照）', () => {
    for (const preset of SCRIPT_PRESETS) {
      expect(preset.id, preset.id).toMatch(/^scrp_/)
    }
  })

  it.each([
    ['scrp_nekojita', '漫才「猫舌」'],
    ['scrp_waiter', 'コント「新人ウェイター」'],
    ['scrp_kinniku_tsu', '漫才「筋肉痛」'],
    ['scrp_self_checkout', 'Stand-up “Self-Checkout”'],
    ['scrp_helpful_waiter', 'Sketch “The Very Helpful Waiter”'],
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

  it('ja は 3 本以上・en は 2 本以上（ui_design §1 を言語別に評価。en の 2/3 は DV30）', () => {
    // ja: 漫才 3 + コント 1 / en: スタンダップ 1 + コント 1（3 本目は未入稿。DV30）
    expect(scriptPresetsForLocale('ja').length).toBeGreaterThanOrEqual(3)
    expect(scriptPresetsForLocale('en').length).toBeGreaterThanOrEqual(2)
    for (const locale of LOCALES) {
      const formats = new Set(scriptPresetsForLocale(locale).map((p) => p.script.format))
      expect(formats.size).toBeGreaterThanOrEqual(2)
    }
  })

  it.each([
    ['ja', 'ja'],
    ['ja-JP', 'ja'],
    ['ja-JP-u-ca-japanese', 'ja'],
    ['ja_JP', 'ja'],
    ['JA', 'ja'],
    ['en', 'en'],
    ['en-US', 'en'],
    ['en_GB', 'en'],
    ['', 'ja'],
    [undefined, 'ja'],
  ])('scriptPresetLanguage(language=%s) === %s（サブタグ・大文字・未指定の扱い）', (tag, expected) => {
    const first = SCRIPT_PRESETS[0]
    expect(first).toBeDefined()
    if (first === undefined) return
    const script = structuredClone(first.script)
    script.metadata = tag === undefined ? {} : { language: tag }
    expect(scriptPresetLanguage({ id: 'x', name: 'x', script })).toBe(expected)
  })

  it('全プリセットの metadata.language が明示されている（未指定の暗黙 ja に頼らない）', () => {
    for (const preset of SCRIPT_PRESETS) {
      expect(preset.script.metadata?.language, preset.id).toBeDefined()
    }
  })

  it('台本の言語は LOCALES のいずれかで、言語ごとの一覧が全体を分割する（漏れ・重複なし）', () => {
    const byLocale = LOCALES.flatMap((locale) => [...scriptPresetsForLocale(locale)])
    expect(byLocale.length).toBe(SCRIPT_PRESETS.length)
    expect(new Set(byLocale.map((p) => p.id)).size).toBe(SCRIPT_PRESETS.length)
  })

  it('ja / en の一覧に相手言語の台本が混入しない（A23）', () => {
    expect(scriptPresetsForLocale('ja').map((p) => p.id)).toEqual([
      'scrp_jinsei_navi',
      'scrp_yusha_tenshoku',
      'scrp_rusuban_no_pro',
      'scrp_nekojita',
      'scrp_waiter',
      'scrp_kinniku_tsu',
    ])
    expect(scriptPresetsForLocale('en').map((p) => p.id)).toEqual([
      'scrp_self_checkout',
      'scrp_helpful_waiter',
      'scrp_muscle_mussel',
    ])
    for (const preset of scriptPresetsForLocale('en')) {
      expect(scriptPresetLanguage(preset)).toBe('en')
    }
  })

  it('makeDefaultConfig は表示言語に対応する台本を既定にする（DV27）', () => {
    for (const locale of LOCALES) {
      const config = makeDefaultConfig(locale)
      const expected = defaultScriptPresetForLocale(locale)
      expect(config.script.id).toBe(expected.script.id)
      expect(scriptPresetLanguage({ id: '', name: '', script: config.script })).toBe(locale)
    }
    // en の既定が日本語台本にならないこと（DV27 の中身そのもの）
    expect(makeDefaultConfig('en').script.id).not.toBe(makeDefaultConfig('ja').script.id)
  })

  it('makeDefaultConfig(locale) もプリセットから独立した deep clone を返す', () => {
    const a = makeDefaultConfig('en')
    const b = makeDefaultConfig('en')
    expect(a.script).not.toBe(b.script)
    const firstA = a.script.events[0]
    const firstB = b.script.events[0]
    expect(firstA).toBeDefined()
    if (firstA === undefined || firstB === undefined) return
    firstA.text = 'mutated'
    expect(firstB.text).not.toBe('mutated')
  })

  it('入稿 JSON 由来の台本も targetEventIds がすべて自身より前のイベントを指す', () => {
    for (const preset of SCRIPT_PRESETS) {
      const order = new Map(preset.script.events.map((event, i) => [event.id, i]))
      preset.script.events.forEach((event, i) => {
        for (const target of event.targetEventIds ?? []) {
          const targetIndex = order.get(target)
          expect(targetIndex, `${preset.id}/${event.id} -> ${target}`).toBeDefined()
          if (targetIndex !== undefined) expect(targetIndex).toBeLessThan(i)
        }
      })
    }
  })

  it.each(['scrp_self_checkout', 'scrp_helpful_waiter', 'scrp_kinniku_tsu'])(
    '%s は callback 構造を持ち、callbackLift が実際に算出される（null にならない）',
    (id) => {
      const preset = findScriptPreset(id)
      expect(preset, id).toBeDefined()
      if (preset === undefined) return

      const callbacks = preset.script.events.filter((event) => event.eventType === 'callback')
      expect(callbacks.length, `${id} に callback イベントがある`).toBeGreaterThan(0)
      for (const callback of callbacks) {
        expect(callback.targetEventIds?.length ?? 0, `${id}/${callback.id} が回収元を持つ`).toBeGreaterThan(0)
      }

      // 構造があるだけでなく、指標として値が出ることまで確かめる（DV14: 反実仮想の再評価）
      const config = makeDefaultConfig()
      config.script = structuredClone(preset.script)
      config.audienceSpec.size = 30
      const res = buildPlaybackModelFromConfig(config)
      expect(res.ok).toBe(true)
      expect(res.model?.result.scriptMetrics.callbackLift, `${id} の callbackLift`).not.toBeNull()
    },
  )
})
