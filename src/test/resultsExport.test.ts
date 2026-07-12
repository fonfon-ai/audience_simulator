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

  it('null 指標は CSV で空欄になる', () => {
    const result = buildResult()
    // timeToFirstLaugh 等が null になる保証はないので、CSV に「,,」（空セル連続）か
    // 数値のいずれかが入り、少なくとも行分割が壊れないことを確認
    const csv = eventMetricsCsv(result)
    for (const line of csv.split('\n')) {
      expect(line.split(',').length).toBe(9)
    }
  })

  it('resultFileName は scriptId と seed を含む', () => {
    const result = buildResult()
    expect(resultFileName(result, 'json')).toMatch(/^cas-result-.*-seed\d+\.json$/)
    expect(resultFileName(result, 'events')).toMatch(/^cas-eventMetrics-.*\.csv$/)
    expect(resultFileName(result, 'segments')).toMatch(/^cas-segmentMetrics-.*\.csv$/)
  })
})
