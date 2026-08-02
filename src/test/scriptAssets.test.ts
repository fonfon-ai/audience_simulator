/**
 * 入稿台本 JSON の来歴検証（P2-4、docs/deviations.md DV28）。
 *
 * 台本は「オーナーが作成・検証したものをそのまま同梱する」方針（A23）なので、
 * 同梱ファイルが入稿時点からバイト単位で変わっていないことを CI で強制する。
 * 整形ツール・一括置換・改行変換で台本が意図せず書き換わった場合にここで落ちる。
 *
 * ハッシュを更新してよいのは、(a) オーナーが差し替え版を提供したとき、または
 * (b) オーナーが承認した上でリポジトリ内の値を編集し、その内容を deviations.md に
 * 記録したとき（DV35 の culturalDependency 見直しがこれ）に限る。
 * 入稿時点のハッシュは SCRIPT_ASSET_SHA256_AS_SUBMITTED に凍結してあり、
 * 「入稿版から何が変わったか」はそちらを起点に追える。
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SCRIPT_ASSET_SHA256 } from '../simulation/presets/scriptAssets'
import { SCRIPT_PRESETS } from '../simulation/presets/scriptPresets'
import { validateScript } from '../schemas'

const ASSET_DIR = 'src/simulation/presets/scripts'

describe('入稿台本 JSON の来歴（sha256）', () => {
  it.each(Object.entries(SCRIPT_ASSET_SHA256))(
    '%s が入稿時点のハッシュと一致する',
    (fileName, expectedHash) => {
      const bytes = readFileSync(`${ASSET_DIR}/${fileName}`)
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(expectedHash)
    },
  )

  it('記録されたハッシュの件数が同梱 JSON の件数と一致する（記録漏れ検出）', () => {
    // JSON 由来のプリセットを増やしたらハッシュも足す、を強制する
    const jsonBackedPresetIds = [
      'scrp_self_checkout',
      'scrp_helpful_waiter',
      'scrp_kinniku_tsu',
      'scrp_muscle_mussel',
    ]
    expect(Object.keys(SCRIPT_ASSET_SHA256)).toHaveLength(jsonBackedPresetIds.length)
    for (const id of jsonBackedPresetIds) {
      expect(SCRIPT_PRESETS.some((preset) => preset.id === id), id).toBe(true)
    }
  })

  it('同梱 JSON をそのまま読んでもスキーマ検証を通る（loadScript を経由しない生データ）', () => {
    for (const fileName of Object.keys(SCRIPT_ASSET_SHA256)) {
      const raw: unknown = JSON.parse(readFileSync(`${ASSET_DIR}/${fileName}`, 'utf-8'))
      const result = validateScript(raw)
      if (!result.ok) throw new Error(`${fileName}: ${JSON.stringify(result.errors)}`)
      expect(result.warnings, `${fileName} の警告`).toEqual([])
    }
  })
})

describe('DV28: durationSeconds と実コンテンツ長の整合', () => {
  it('全プリセットで durationSeconds が最終イベント終了時刻を下回らない（整合性ルール 3）', () => {
    for (const preset of SCRIPT_PRESETS) {
      const lastEnd = Math.max(...preset.script.events.map((e) => e.startTime + e.duration))
      expect(preset.script.durationSeconds, preset.id).toBeGreaterThanOrEqual(lastEnd)
    }
  })

  it('末尾 20% の窓にイベントが入る（endingLift が測定可能であること。DV28 解消の回帰防止）', () => {
    for (const preset of SCRIPT_PRESETS) {
      const { durationSeconds, events } = preset.script
      const windowStart = 0.8 * durationSeconds
      const inWindow = events.filter((e) => e.startTime + e.duration > windowStart)
      expect(inWindow.length, `${preset.id} の末尾 20%（t>${windowStart.toFixed(1)}）のイベント数`).toBeGreaterThan(0)
    }
  })

  it('宣言尺の余白が 10% 以内（空白の末尾が指標を歪めない。DV28）', () => {
    for (const preset of SCRIPT_PRESETS) {
      const { durationSeconds, events } = preset.script
      const lastEnd = Math.max(...events.map((e) => e.startTime + e.duration))
      const slackRatio = (durationSeconds - lastEnd) / durationSeconds
      expect(slackRatio, `${preset.id} の余白比率`).toBeLessThanOrEqual(0.1)
    }
  })
})
