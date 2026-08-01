/**
 * Monte Carlo 画面の辞書（docs/ui_design.md §4）。
 * MC 固有の 4 項目ⓘ（meanExpressedLaughRate）は `metrics.meanExpressed` に持つ
 * （台本構成 10 指標は results 辞書の scriptMetrics を流用。旧 monteCarloFormat.ts の内容を統合）。
 */
import type { MetricInfo } from './results'

export const monteCarlo = {
  screen: {
    heading: 'Monte Carlo',
    summaryLinePrefix: (
      title: string,
      audienceName: string,
      regionName: string,
      size: number,
      venueName: string,
    ): string => `台本「${title}」/ ${audienceName} × ${regionName} ${size} 人 / ${venueName} / 係数 `,
    introPre: '1 つの結果ではなく、seed を変えた多数の実行の',
    introStrong: '分布（ばらつき）',
    introPost: 'として指標を提示します。 条件 A/B は同一 seed 列のペア差分と不確実性の幅で比較します。',
    configError: '設定にエラーがあるため実行できません。Setup 画面で修正してください。',
    resolveError: (error: string): string => `実行条件を解決できませんでした: ${error}`,
    modeGroupAriaLabel: 'Monte Carlo モード',
    modeSingleLabel: '分布（単一条件）',
    modeAbLabel: 'A/B 比較',
    runsLabel: (min: number, max: number): string => `実行回数（${min}〜${max}）`,
    runsAriaLabel: '実行回数',
    randomBaseSeedAriaLabel: 'ランダムな base seed を生成',
    runsHint: (min: number, max: number): string =>
      `実行回数は ${min}〜${max} に制限されます（範囲外は自動で丸めます。assumptions A4）。 各 run の seed は deriveRunSeed(base seed, i) で導出します（A9）。`,
    runSingleButton: (n: number): string => `分布を実行（${n} run）`,
    progressAriaLabel: (completed: number, total: number): string => `実行の進捗（${completed} / ${total} run）`,
    progressText: (completed: number, total: number): string => `実行中 ${completed} / ${total} run`,
    abort: '中断',
    abHeading: '条件 A/B 比較',
    abSteps: [
      '「現在の条件を A として固定」で A をスナップショットします。',
      'Setup 画面で条件を変更して B を定義します（B は常に現在の設定）。',
      '「A と B を比較」で同一 seed 列を両条件に使い N 回ずつ実行します。',
    ],
    tagAFixed: 'A（固定）',
    tagBCurrent: 'B（現在の設定）',
    notFrozen: '未固定',
    freezeAButton: '現在の条件を A として固定',
    clearAButton: 'A を解除',
    abDiffers: 'A と B は異なる条件です。比較できます。',
    abSame: '現在 A と B は同一条件です。Setup で条件を変更して B を定義してください（このまま比較すると差分は 0 になります）。',
    runCompareButton: (n: number): string => `A と B を比較（${n} run）`,
    needFreezeAHint: '先に現在の条件を A として固定してください。',
    comparisonStaleBanner:
      '現在の条件（B）と異なる比較結果です。表示中の差分は実行時の A/B・seed・実行回数によるものです。B を変更したら再実行してください。',
    singleStaleBanner: '現在の条件と異なる結果です。表示中の結果は実行時の設定・seed・実行回数によるものです。再実行してください。',
    abortedNote: (runs: number, requestedRuns: number): string =>
      `中断しました（${runs} / ${requestedRuns} run で停止。表示は完了分の集計）。`,
    aLabel: 'A: ',
    bLabelSep: ' ／ B: ',
    baseSeedSep: ' ／ base seed ',
    pairRunsSuffix: (n: number): string => ` ／ ${n} run（ペア）`,
    runsSuffix: (n: number): string => ` ／ ${n} run`,
    distHeading: '分布として集計した結果',
    histogramMetricLabel: 'ヒストグラムの指標',
    runListHeading: '個別 run 一覧（seed クリックで Setup へ転送）',
  },
  statsTable: {
    caption: '指標ごとの分布統計',
    metricColumn: '指標',
    meanColumn: '平均',
    medianColumn: '中央値',
  },
  histogram: {
    noSamplesHint: (label: string): string => `${label}: 有効な標本がありません（全 run で null / —）。`,
    caption: (label: string, n: number, nullSuffix: string): string => `${label} の分布（有効 ${n} 標本${nullSuffix}）`,
    nullExcludedSuffix: (nullCount: number): string => `、null ${nullCount} 件を除外`,
    ariaLabel: (label: string, min: string, max: string, maxCount: number): string =>
      `${label} のヒストグラム。範囲 ${min} 〜 ${max}、最頻ビンの度数 ${maxCount}。`,
    binTitle: (lo: string, hi: string, count: number): string => `${lo}〜${hi}: ${count} run`,
  },
  runList: {
    caption: '個別 run 一覧（seed クリックで Setup へ転送）',
    transferSeedAriaLabel: (seed: number): string => `seed ${seed} を Setup に転送して単発再現`,
  },
  comparison: {
    notePre: '差分は ',
    noteStrong: '同一 seed 列でペアリングした差（paired difference）',
    notePost: 'です。A と B で同じ乱数列を使うため、 差のばらつきは独立に実行した差より小さくなります（分散減少法）。',
    caption: '条件 A/B のペア差分比較',
    metricColumn: '指標',
    aMeanColumn: 'A 平均',
    bMeanColumn: 'B 平均',
    diffColumn: '差分 (B−A)',
    diffSdColumn: '差の SD',
    diffRangeColumn: '差の p10–p90',
  },
  mcMetricLabels: {
    meanExpressedLaughRate: '平均表出笑い率',
    laughDensity: '笑い密度',
    timeToFirstLaugh: 'つかみ時刻',
    maximumLaughPeak: '最大ピーク',
    sustainedLaughterDuration: '最長持続',
    longestDrySpell: '最長中だるみ',
    setupEfficiency: 'フリ効率',
    callbackLift: 'callback 寄与',
    escalationStrength: '畳みかけ強度',
    pacingVariation: 'テンポ揺らぎ',
    endingLift: '尻上がり度',
  },
  meanExpressedInfo: {
    meaning: '公演全体で平均どれくらいの観客が表出して笑ったか（イベント平均の表出率）。',
    method: '各イベントの表出率（laughed=true ÷ 観客総数）を全イベントで平均。',
    assumption: '分母は観客総数。観客 0 人や全イベント欠損なら null（—）。',
    caution: '会場の瞬間ピークではなく公演を通した平均的な表出水準。分布として散らばりも見る。',
  } satisfies MetricInfo,
  abCaveat: '差分は不確実性の幅（ペア差分の SD と p10–p90）とあわせて解釈してください。統計的検定は行っていません。',
  errors: {
    unknownAudiencePreset: (id: string): string => `未知の観客プリセット: ${id}`,
    unknownVenuePreset: (id: string): string => `未知の会場プリセット: ${id}`,
  },
}
