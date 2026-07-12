import { describe, expect, it } from 'vitest'
import { buildPlaybackModelFromConfig, frameAt } from '../simulation/playback'
import { makeDefaultConfig } from '../features/setup/defaultConfig'

/**
 * 300 人規模（会場上限）の再生モデルが構築でき、全 tick のフレーム再構成が破綻しないことを
 * 機械的に確認する（product_spec §6 規模上限・design_review R12/R13）。
 * 体感速度の実測値は別途スクリプトで測定し、完了報告に記載する。
 */
describe('300 人規模の再生（R12/R13）', () => {
  it('ven_large_hall で 300 人のモデルを構築し、全 tick のフレームを再構成できる', () => {
    const config = makeDefaultConfig()
    config.audienceSpec.size = 300
    config.venuePresetId = 'ven_large_hall' // capacity 300
    const res = buildPlaybackModelFromConfig(config)
    expect(res.ok).toBe(true)
    const model = res.model
    if (model === undefined) throw new Error('build failed')

    expect(model.agents).toHaveLength(300)
    // 全 tick で agentIntensity 長 300・整合が保たれる
    let peak = 0
    for (let tick = 0; tick <= model.totalTicks; tick++) {
      const frame = frameAt(model, tick)
      expect(frame.agentIntensity).toHaveLength(300)
      peak = Math.max(peak, frame.room.laughterLevel)
    }
    expect(peak).toBeGreaterThan(0)
  })
})
