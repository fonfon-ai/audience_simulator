/**
 * Monte Carlo 画面の指標定義（表示順・書式・ⓘ辞書）（docs/ui_design.md §4 / §0）。
 * 台本構成 10 指標の 4 項目ⓘは Results 画面の SCRIPT_METRIC_INFO を流用し、MC 固有の
 * meanExpressedLaughRate だけ辞書を足す。「成功率」という語は用いない（分布として提示）。
 *
 * ラベルは言語依存のためここには持たず、消費側が `t.monteCarlo.mcMetricLabels[key]` で引く
 * （P2-3。`info` は `{ ja, en }` で保持し MetricInfoTip が locale で選ぶ）。
 * A/B 常設文言（abCaveat）も同様に消費側が `t.monteCarlo.abCaveat` を使う。
 */
import type { McMetricKey } from '../../simulation/monteCarlo'
import {
  num,
  pct,
  pct1,
  sec,
  SCRIPT_METRIC_INFO,
  localizeMetricInfo,
  type LocalizedMetricInfo,
} from '../results/resultsFormat'

export interface McMetricDef {
  key: McMetricKey
  /** 値の整形（% / 秒 / 実数）。統計表・run 一覧の見やすさ優先。 */
  format: (value: number | null | undefined) => string
  /**
   * A/B ペア差分列（差分 / SD / p10-p90）向けの高粒度整形。率系は小数 1 桁 %、
   * それ以外は format と同じ（既に小数 3 桁 / 0.1s 精度）。分散減少で拾う小さな差を潰さない。
   */
  formatDiff: (value: number | null | undefined) => string
  info: LocalizedMetricInfo
}

const num3 = (v: number | null | undefined): string => num(v, 3)

const MEAN_EXPRESSED_INFO: LocalizedMetricInfo = localizeMetricInfo((dict) => dict.monteCarlo.meanExpressedInfo)

/** MC で集計・表示する 11 指標の定義（表示順） */
export const MC_METRICS: McMetricDef[] = [
  { key: 'meanExpressedLaughRate', format: pct, formatDiff: pct1, info: MEAN_EXPRESSED_INFO },
  { key: 'laughDensity', format: num3, formatDiff: num3, info: SCRIPT_METRIC_INFO.laughDensity },
  { key: 'timeToFirstLaugh', format: sec, formatDiff: sec, info: SCRIPT_METRIC_INFO.timeToFirstLaugh },
  { key: 'maximumLaughPeak', format: pct, formatDiff: pct1, info: SCRIPT_METRIC_INFO.maximumLaughPeak },
  {
    key: 'sustainedLaughterDuration',
    format: sec,
    formatDiff: sec,
    info: SCRIPT_METRIC_INFO.sustainedLaughterDuration,
  },
  { key: 'longestDrySpell', format: sec, formatDiff: sec, info: SCRIPT_METRIC_INFO.longestDrySpell },
  { key: 'setupEfficiency', format: num3, formatDiff: num3, info: SCRIPT_METRIC_INFO.setupEfficiency },
  { key: 'callbackLift', format: num3, formatDiff: num3, info: SCRIPT_METRIC_INFO.callbackLift },
  { key: 'escalationStrength', format: num3, formatDiff: num3, info: SCRIPT_METRIC_INFO.escalationStrength },
  { key: 'pacingVariation', format: num3, formatDiff: num3, info: SCRIPT_METRIC_INFO.pacingVariation },
  { key: 'endingLift', format: num3, formatDiff: num3, info: SCRIPT_METRIC_INFO.endingLift },
]

function indexMetrics(): Record<McMetricKey, McMetricDef> {
  const out = {} as Record<McMetricKey, McMetricDef>
  for (const m of MC_METRICS) out[m.key] = m
  return out
}

export const MC_METRIC_BY_KEY: Record<McMetricKey, McMetricDef> = indexMetrics()
