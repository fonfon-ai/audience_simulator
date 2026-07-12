import { describe, expect, it } from 'vitest'
import {
  eventMetricsCsv,
  resultFileName,
  resultJson,
  segmentMetricsCsv,
} from '../features/results/resultsExport'
import { buildPlaybackModelFromConfig } from '../simulation/playback'
import { makeDefaultConfig } from '../features/setup/defaultConfig'

function buildResult() {
  const config = makeDefaultConfig()
  config.audienceSpec.size = 30
  const res = buildPlaybackModelFromConfig(config)
  if (!res.ok || res.model === undefined) throw new Error('build failed')
  return res.model.result
}

describe('Results export', () => {
  it('resultJson は round-trip 可能な JSON', () => {
    const result = buildResult()
    const json = resultJson(result)
    const parsed = JSON.parse(json) as { schemaVersion: number; eventMetrics: unknown[] }
    expect(parsed.schemaVersion).toBe(1)
    expect(Array.isArray(parsed.eventMetrics)).toBe(true)
  })

  it('eventMetricsCsv はヘッダ + イベント数の行を持つ', () => {
    const result = buildResult()
    const csv = eventMetricsCsv(result)
    const lines = csv.split('\n')
    expect(lines[0]).toBe(
      'eventId,attentionRate,comprehensionRate,amusementRate,expressedLaughRate,averageLaughIntensity,socialContagionShare,confusionRate,offenseRate',
    )
    expect(lines.length).toBe(result.eventMetrics.length + 1)
    // 各データ行は 9 列
    expect((lines[1] ?? '').split(',').length).toBe(9)
  })

  it('segmentMetricsCsv はヘッダ + セグメント数の行を持つ', () => {
    const result = buildResult()
    const csv = segmentMetricsCsv(result)
    const lines = csv.split('\n')
    expect(lines[0]).toBe(
      'axis,segmentKey,n,comprehensionRate,expressedLaughRate,meanIntensity,disengagement',
    )
    expect(lines.length).toBe(result.segmentMetrics.length + 1)
  })

  it('null 指標は CSV で空欄になる（観客 0 人は全指標 null）', () => {
    const config = makeDefaultConfig()
    config.audienceSpec.size = 0 // 観客 0 人 → eventMetrics は全て null
    const res = buildPlaybackModelFromConfig(config)
    if (!res.ok || res.model === undefined) throw new Error('build failed')
    const csv = eventMetricsCsv(res.model.result)
    const dataRow = csv.split('\n')[1] ?? ''
    const cells = dataRow.split(',')
    expect(cells).toHaveLength(9)
    expect(cells[0]).not.toBe('') // eventId は入る
    // 8 指標セルはすべて空欄
    for (const c of cells.slice(1)) expect(c).toBe('')
  })

  it('resultFileName は scriptId と seed を含む', () => {
    const result = buildResult()
    expect(resultFileName(result, 'json')).toMatch(/^cas-result-.*-seed\d+\.json$/)
    expect(resultFileName(result, 'events')).toMatch(/^cas-eventMetrics-.*\.csv$/)
    expect(resultFileName(result, 'segments')).toMatch(/^cas-segmentMetrics-.*\.csv$/)
  })
})
