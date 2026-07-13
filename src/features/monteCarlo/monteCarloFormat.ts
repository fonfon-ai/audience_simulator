/**
 * Monte Carlo 画面の指標ラベル・書式・ⓘ辞書（docs/ui_design.md §4 / §0）。
 * 台本構成 10 指標の 4 項目ⓘは Results 画面の SCRIPT_METRIC_INFO を流用し、MC 固有の
 * meanExpressedLaughRate だけ辞書を足す。「成功率」という語は用いない（分布として提示）。
 */
import type { McMetricKey } from '../../simulation/monteCarlo'
import { num, pct, pct1, sec, SCRIPT_METRIC_INFO, type MetricInfo } from '../results/resultsFormat'

export interface McMetricDef {
  key: McMetricKey
  label: string
  /** 値の整形（% / 秒 / 実数）。統計表・run 一覧の見やすさ優先。 */
  format: (value: number | null | undefined) => string
  /**
   * A/B ペア差分列（差分 / SD / p10-p90）向けの高粒度整形。率系は小数 1 桁 %、
   * それ以外は format と同じ（既に小数 3 桁 / 0.1s 精度）。分散減少で拾う小さな差を潰さない。
   */
  formatDiff: (value: number | null | undefined) => string
  info: MetricInfo
}

const num3 = (v: number | null | undefined): string => num(v, 3)

const MEAN_EXPRESSED_INFO: MetricInfo = {
  meaning: '公演全体で平均どれくらいの観客が表出して笑ったか（イベント平均の表出率）。',
  method: '各イベントの表出率（laughed=true ÷ 観客総数）を全イベントで平均。',
  assumption: '分母は観客総数。観客 0 人や全イベント欠損なら null（—）。',
  caution: '会場の瞬間ピークではなく公演を通した平均的な表出水準。分布として散らばりも見る。',
}

/** MC で集計・表示する 11 指標の定義（表示順。分布・A/B の共通ラベル源） */
export const MC_METRICS: McMetricDef[] = [
  { key: 'meanExpressedLaughRate', label: '平均表出笑い率', format: pct, formatDiff: pct1, info: MEAN_EXPRESSED_INFO },
  { key: 'laughDensity', label: '笑い密度', format: num3, formatDiff: num3, info: SCRIPT_METRIC_INFO.laughDensity },
  { key: 'timeToFirstLaugh', label: 'つかみ時刻', format: sec, formatDiff: sec, info: SCRIPT_METRIC_INFO.timeToFirstLaugh },
  { key: 'maximumLaughPeak', label: '最大ピーク', format: pct, formatDiff: pct1, info: SCRIPT_METRIC_INFO.maximumLaughPeak },
  {
    key: 'sustainedLaughterDuration',
    label: '最長持続',
    format: sec,
    formatDiff: sec,
    info: SCRIPT_METRIC_INFO.sustainedLaughterDuration,
  },
  { key: 'longestDrySpell', label: '最長中だるみ', format: sec, formatDiff: sec, info: SCRIPT_METRIC_INFO.longestDrySpell },
  { key: 'setupEfficiency', label: 'フリ効率', format: num3, formatDiff: num3, info: SCRIPT_METRIC_INFO.setupEfficiency },
  { key: 'callbackLift', label: 'callback 寄与', format: num3, formatDiff: num3, info: SCRIPT_METRIC_INFO.callbackLift },
  {
    key: 'escalationStrength',
    label: '畳みかけ強度',
    format: num3,
    formatDiff: num3,
    info: SCRIPT_METRIC_INFO.escalationStrength,
  },
  {
    key: 'pacingVariation',
    label: 'テンポ揺らぎ',
    format: num3,
    formatDiff: num3,
    info: SCRIPT_METRIC_INFO.pacingVariation,
  },
  { key: 'endingLift', label: '尻上がり度', format: num3, formatDiff: num3, info: SCRIPT_METRIC_INFO.endingLift },
]

function indexMetrics(): Record<McMetricKey, McMetricDef> {
  const out = {} as Record<McMetricKey, McMetricDef>
  for (const m of MC_METRICS) out[m.key] = m
  return out
}

export const MC_METRIC_BY_KEY: Record<McMetricKey, McMetricDef> = indexMetrics()

/** A/B 比較の常設文言（ui_design §4。統計的検定を行わないことと不確実性併記の明示） */
export const AB_CAVEAT =
  '差分は不確実性の幅（ペア差分の SD と p10–p90）とあわせて解釈してください。統計的検定は行っていません。'
