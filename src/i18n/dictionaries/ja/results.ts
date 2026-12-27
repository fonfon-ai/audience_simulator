/**
 * Results 画面の辞書（docs/ui_design.md §3）。
 * 指標 ⓘ の 4 項目（意味・計算方法・前提・注意）は `eventMetrics` / `scriptMetrics` /
 * `segmentMetrics` に MetricInfo としてまとめる（旧 resultsFormat.ts の内容をここへ統合）。
 * ここでは locale でラップしない生の MetricInfo を持ち、`{ ja: MetricInfo }` へのラップは
 * 消費側（src/features/results/resultsFormat.ts）で行う（en.ts を足すときも同じ形にできる）。
 *
 * `eventMetrics`/`scriptMetrics` は `satisfies Record<keyof ...>` でモデル型
 * （EventMetrics/ScriptMetrics）とのキー網羅性をコンパイル時に強制する（P2-2 レビュー指摘:
 * これが無いと辞書からキーを消してもコンパイルエラーにならず、実行時に MetricInfoTip が
 * 未定義参照でクラッシュしうる）。
 */
import type { EventMetrics, ScriptMetrics } from '../../../simulation/models/types'
export interface MetricInfo {
  meaning: string
  method: string
  assumption: string
  caution: string
}

const RATE_ASSUMPTION = '分母は観客総数。分母 0（観客 0 人等）は 0 と区別して null（—）。'
const FRACTION_NOTE = '「笑いが起きている」= 観客の約 10% 以上が同時に笑っている状態（表出者比率ベース。DV17）。'

export const results = {
  metricInfoLabels: {
    meaning: '意味',
    method: '計算方法',
    assumption: '前提',
    caution: '注意',
  },
  screen: {
    heading: 'Results',
    configError: '設定にエラーがあるため結果を計算できません。Setup 画面で修正してください。',
    buildError: (error: string | undefined): string => `結果を計算できませんでした: ${error ?? ''}`,
    computing: '結果を計算しています。',
    exportHeading: 'エクスポート',
    laughterHeading: '笑い量の時系列（中だるみ網掛け）',
    scriptMetricsHeading: '台本構成指標',
    eventMetricsHeading: 'イベント別反応（行クリックで理由内訳を絞り込み）',
    comprehensionExpressionHeading: '理解率と表出笑い率の差',
    segmentHeading: '観客層別の比較',
    reasonHeading: '笑わなかった理由の内訳',
    /** eventType『text』形式のイベントラベル（text は呼び出し側で slice 済みを渡す） */
    eventLabel: (eventType: string, text: string): string => `${eventType}『${text || '無言'}』`,
  },
  runHeader: {
    scriptLabel: '台本',
    audienceLabel: '観客',
    audienceValue: (name: string, region: string, size: number): string =>
      `${name} × ${region} / ${size} 人`,
    venueLabel: '会場',
    coeffHashLabel: '係数ハッシュ',
    consistencyNote: 'この結果は現在の設定で計算されています（seed 固定で再現可能）。',
  },
  /** エンジンが result.warnings に積む実行時警告（画面表示対象。RunHeader が描画する） */
  runWarnings: {
    emptyAudience: '観客0人のため集計は空です',
  },
  eventMetricsTable: {
    expectedColumnHeader: '笑いの見込み',
    expectedColumnInfo:
      '群衆モデルで、この文に部屋の笑いが起きる確率（何度も回したときの平均）。1 回の実行の笑いの割合とは別の値です。',
    eventColumnHeader: 'イベント',
    crowdNotMeaningfulNote:
      '群衆モデルでは、笑うかどうかを群衆の判定で決めるので、注意・つられ・混乱・不快は意味を持ちません（「—」）。下の「笑わなかった理由の内訳」も、笑わなかった人はみな「理解したが笑わない」になります。',
    flagTitle: '混乱／不快が高いイベント',
    flagAriaLabel: '要注意',
  },
  m1Ensemble: {
    heading: 'M-1 アンサンブル（文の笑いやすさの順位）',
    intro:
      '旧エンジン（M-1 の長さ合わせの係数、5 回の平均）と群衆エンジン（型は下に表示）の文ごとの予測を、台本の中の順位にして半々で平均します。',
    caution:
      '順位なので、何割の文で笑いが起きるかは表しません。観客・会場は M-1 の検証と同じ条件（一般の劇場客 × 日本、180 人、コンテスト予選の会場）で固定し、この画面の設定は使いません。',
    coverage: (scored: number, lines: number): string => `Claude の採点がある文：${scored} / ${lines}`,
    noClaude: 'Claude の採点がないため、群衆エンジン側は文の長さと時間だけで並びます。',
    sourceLgbm:
      '群衆エンジン側：台本チェックツールの LightGBM の確率で計算します。M-1 関連の 77 演目では、演目の中の当たり（AUC）は 0.753 で、Claude の型のアンサンブル（0.745）より上でした。LightGBM の型だけ（0.749）との差は確かめられていません（77 演目は 2 回目の使用）。',
    sourceLight:
      '群衆エンジン側：このページの中で動く軽い LightGBM で計算します（M-1 2026 の 404 演目で学習、日本語の台本だけ）。学習に使った演目での交差検証では、演目の中の当たり（AUC）は 0.725 で、文の長さだけ（0.657）より上、台本チェックツールの LightGBM（0.750）より下でした。新しい演目では確かめていません。書き起こしで学習したので、書かれた台本では当たりが変わる可能性があります。',
    sourceClaude:
      '群衆エンジン側：Claude の採点の型で計算します（M-1 関連の 77 演目では 0.745 で、群衆エンジンだけの 0.746 と変わりませんでした）。台本チェックツールの LightGBM の確率が 8 割以上の文に付いていれば、そちらを使います。',
    lgbmCoverage: (scored: number, lines: number): string => `LightGBM の確率がある文：${scored} / ${lines}`,
    run: '計算する',
    running: '計算しています…',
    stale: '台本が変わりました。もう一度計算してください。',
    showAll: (n: number): string => `全部の文を表示（${n} 文）`,
    showTop: (n: number): string => `上位 ${n} 文だけ表示`,
    colRank: '順位',
    colTime: '時刻',
    colLine: '文',
    colEnsemble: 'アンサンブル',
    colLegacy: '旧エンジン',
    colCrowd: '群衆エンジン',
    colLgbm: 'LightGBM',
    ensembleInfo: '2 つの予測の、台本の中の百分位（0〜100）の平均。大きいほど笑いやすい側。',
    legacyInfo: '旧エンジンの笑った割合（5 回の平均）と、その台本内の百分位。',
    crowdInfo: '群衆エンジンの笑いの見込み（期待値）と、その台本内の百分位。',
    lgbmInfo: 'LightGBM が出した、その文の後に笑い声が検出される確率。面白さの点数ではありません。',
    error: (message: string): string => `計算できませんでした: ${message}`,
  },
  scriptMetricsCards: {
    /** 最長ドライスパンの「長さ（開始〜終了）」表記。約物が言語依存のため辞書側に置く */
    drySpellRange: (duration: string, start: string, end: string): string => `${duration}（${start}〜${end}）`,
  },
  scriptMetricLabels: {
    timeToFirstLaugh: 'つかみ（初笑い）',
    laughDensity: '笑い密度',
    maximumLaughPeak: '最大ピーク',
    sustainedLaughterDuration: '最長持続',
    longestDrySpell: '最長の中だるみ',
    setupEfficiency: 'フリの効率',
    callbackLift: 'callback 効果',
    escalationStrength: '畳みかけ勾配',
    pacingVariation: 'テンポの揺らぎ',
    endingLift: '尻上がり度',
  },
  segmentComparison: {
    noAudienceHint: '観客 0 人のため観客層別データはありません。',
    axisGroupAriaLabel: 'セグメント軸',
    segmentColumnHeader: 'セグメント（n）',
    comprehensionColumnHeader: '理解',
    expressionColumnHeader: '表出',
    intensityColumnHeader: '平均強度',
    refBadgeText: '参考値',
    refBadgeTitle: '標本数が少なく参考値です',
    rowLabel: (segmentKey: string, n: number): string => `${segmentKey}（n=${n}）`,
  },
  segmentAxisLabels: {
    ageBand: '年齢帯',
    gender: '性別',
    comedyExposure: 'お笑い経験',
    humorPreference: '嗜好',
    genrePreference: 'ジャンル選好',
    performerFamiliarity: '演者馴染み',
  },
  noLaughReason: {
    scopeSelected: (eventLabel: string): string => `選択イベント「${eventLabel}」の内訳`,
    scopeAll: '公演全体の内訳',
    nonExpressedSuffix: (total: number): string => `（非表出 ${total} 件）`,
    emptyHint: '笑わなかった反応がありません。',
    stackAriaLabel: '笑わなかった理由の内訳（積み上げ）',
    segmentTitle: (label: string, count: number): string => `${label}: ${count} 件`,
    legendLine: (label: string, count: number, percent: number): string =>
      `${label}: ${count} 件（${percent}%）`,
    reasons: {
      notAttending: { label: '注意逸れ', hint: 'そもそも注意が舞台に向いていなかった。' },
      notPerceived: { label: '聞き取れず', hint: '発話が聞き取れない／見えない状態だった。' },
      notUnderstood: { label: '理解できず', hint: '内容を理解できなかった（理解の 4 区別の 1 つ）。' },
      understoodNotAmused: { label: '理解したが不発', hint: '理解はしたが面白いと感じなかった（4 区別）。' },
      offended: { label: '不快', hint: '不快が面白さを上回った。' },
      suppressed: { label: '抑制', hint: '面白いが声・表情に出さなかった（4 区別）。' },
      fatigued: { label: '疲労・飽和', hint: '疲労・飽和で反応が鈍った。' },
    },
  },
  comprehensionExpressionChart: {
    ariaLabel: 'イベント別の理解率と表出笑い率の比較',
    comprehensionLegend: '理解率',
    expressionLegend: '表出笑い率',
    barTitle: (eventLabel: string, comprehensionPct: number, expressionPct: number): string =>
      `${eventLabel}: 理解 ${comprehensionPct}% / 表出 ${expressionPct}%`,
  },
  laughterChart: {
    ariaLabel: '会場の笑い量の時系列（中だるみ区間を網掛け表示）',
  },
  eventMetrics: {
    attentionRate: {
      label: '注意',
      info: {
        meaning: 'そのイベントで舞台に注意が向いていた観客の割合。',
        method: 'attention が閾値以上の観客数 ÷ 観客総数。',
        assumption: RATE_ASSUMPTION,
        caution: '低いと以降の理解・表出が伸びない前提条件になる。',
      } satisfies MetricInfo,
    },
    comprehensionRate: {
      label: '理解',
      info: {
        meaning: 'ネタを理解できた観客の割合。',
        method: 'understood=true の観客数 ÷ 観客総数。',
        assumption: RATE_ASSUMPTION,
        caution: '低い行は「理解低下」区間。理解しても笑うとは限らない（表出と別指標）。',
      } satisfies MetricInfo,
    },
    amusementRate: {
      label: 'おかしみ',
      info: {
        meaning: '内的な「おかしい」と感じた観客の割合（社会影響を受ける前）。',
        method: 'amusement ≥ θ（既定 0.35）の観客数 ÷ 観客総数。',
        assumption: RATE_ASSUMPTION + ' θ は恣意的較正値。',
        caution: '内的評価であり、声・表情に出すか（表出）は抑制・社会項で変わる。',
      } satisfies MetricInfo,
    },
    expressedLaughRate: {
      label: '表出',
      info: {
        meaning: '実際に声・表情に出して笑った観客の割合。',
        method: 'laughed=true の観客数 ÷ 観客総数。',
        assumption: RATE_ASSUMPTION,
        caution: 'おかしみと表出の差が「理解したが声に出さない（抑制）」を示す。',
      } satisfies MetricInfo,
    },
    averageLaughIntensity: {
      label: '平均強度',
      info: {
        meaning: '表出した観客の平均的な笑いの強さ（0〜1）。',
        method: '表出者の laughIntensity の平均。',
        assumption: '分母は**表出者数**（観客総数ではない）。表出 0 人なら null。',
        caution: '少人数が強く笑うと高くなる。表出率と併せて読む。',
      } satisfies MetricInfo,
    },
    socialContagionShare: {
      label: 'つられ',
      info: {
        meaning: '表出者のうち「つられ笑い寄り」（社会項の寄与が大きい）の割合。',
        method: '表出者のうち socialContagionContribution > 0.5 の割合。',
        assumption: '分母は表出者数。会場の笑いが個人の表出を後押しした度合いのモデル値。',
        caution: '高いほど自発でなく場の空気で笑っている解釈。境界 0.5 は較正値。',
      } satisfies MetricInfo,
    },
    confusionRate: {
      label: '混乱',
      info: {
        meaning: '理解できなかった観客の割合。',
        method: 'notUnderstood の観客数 ÷ 観客総数（= 1 − 理解率 に相当）。',
        assumption: RATE_ASSUMPTION,
        caution: '高い行はハイライト。文化・知識依存の高いネタで上がりやすい。',
      } satisfies MetricInfo,
    },
    offenseRate: {
      label: '不快',
      info: {
        meaning: '不快感が面白さを上回った観客の割合。',
        method: 'offended（offense > amusement 等）の観客数 ÷ 観客総数。',
        assumption: RATE_ASSUMPTION + ' 不快の感じ方はプリセットの仮定。',
        caution: '高い行はハイライト。攻撃性・気まずさの高いネタで上がる。',
      } satisfies MetricInfo,
    },
  } satisfies Record<keyof Omit<EventMetrics, 'eventId' | 'eventLaughed'>, { label: string; info: MetricInfo }>,
  scriptMetrics: {
    timeToFirstLaugh: {
      meaning: 'つかみの速さ。最初に会場が笑った時刻。',
      method: 'laughersFraction（笑っている観客の割合）が初めて閾値（既定 10%）を超えた時刻。',
      assumption: FRACTION_NOTE,
      caution: '一度も超えなければ null。短いほど早くウケた。',
    } satisfies MetricInfo,
    laughDensity: {
      meaning: '公演中どれだけの時間、会場が笑っていたか（笑いの密度）。',
      method: 'laughersFraction が閾値超えだった tick 数 ÷ 全 tick 数（= 時間比率）。',
      assumption: FRACTION_NOTE + ' 対象は台本尺 [0, durationSeconds]。',
      caution: '短いバースト型の笑いでは小さめに出る。標準で 0.02〜0.05 程度。',
    } satisfies MetricInfo,
    maximumLaughPeak: {
      meaning: '一番ウケた瞬間（最も多くの観客が同時に笑った割合とその時刻）。',
      method: 'laughersFraction の最大値と、その時刻。',
      assumption: FRACTION_NOTE,
      caution: '値は「同時に笑った観客の割合」。閾値には依存しない生の最大値。',
    } satisfies MetricInfo,
    sustainedLaughterDuration: {
      meaning: '畳みかけの持続。笑いが最も長く続いた時間。',
      method: 'laughersFraction が閾値超えのまま連続した最長時間（秒）。',
      assumption: FRACTION_NOTE,
      caution: '一発の大きさでなく「続いたか」を見る。',
    } satisfies MetricInfo,
    longestDrySpell: {
      meaning: '最長の中だるみ。会場が最も長く笑っていなかった区間。',
      method: 'laughersFraction が閾値未満のまま連続した最長区間（台本尺内、秒と区間）。',
      assumption: FRACTION_NOTE + ' 対象は台本尺内（公演後の余韻は除外）。',
      caution: '長い中だるみは構成上の弱点候補。冒頭のつかみ前も含まれる。',
    } satisfies MetricInfo,
    setupEfficiency: {
      meaning: 'フリ（setup 系）の効率。振りの時間あたりにどれだけ笑いを生んだか。',
      method: 'Σ(joke 系イベントの amusement) ÷ Σ(setup 系イベントの duration)。',
      assumption:
        'joke 系 = joke/tsukkomi/callback/reveal/escalation/actOut、setup 系 = setup/premise/exposition。時間的前後は問わない。',
      caution: '大きいほど短い振りで多くの笑いを生んだ解釈。setup が無いと null。',
    } satisfies MetricInfo,
    callbackLift: {
      meaning: 'callback（伏線回収）がどれだけ笑いを底上げしたかの推定。',
      method:
        '反実仮想比較。同一 seed で「callback あり」と「callback 無し」を再評価した amusement の差の平均（A13）。',
      assumption: '参照が無い場合との差分を決定的に計算した推定値。Stage4〜6 の純関数再評価（DV14）。',
      caution: '実測でなくモデル上の推定。callback イベントが無ければ null。',
    } satisfies MetricInfo,
    escalationStrength: {
      meaning: '畳みかけ（escalation）の効き。連鎖内で笑いが増していったか。',
      method: 'escalation イベント列での laughIntensity 平均の勾配（末尾−先頭 ÷ 区間数）。',
      assumption: 'escalation イベントが 2 つ以上必要。',
      caution: '正で盛り上がり、負で失速。台本に escalation が無ければ null。',
    } satisfies MetricInfo,
    pacingVariation: {
      meaning: 'テンポの揺らぎ。笑い量の時系列がどれだけ上下したか。',
      method: 'laughersFraction 曲線の標準偏差。',
      assumption: '笑い量カーブのばらつきのみを見る（イベント間隔そのものは使わない）。',
      caution: '大きいほど山谷が激しい。平坦だと小さい。',
    } satisfies MetricInfo,
    cognitiveLoadCurve: {
      meaning: '観客の平均的な処理負荷の時系列（グラフ用）。',
      method: '各 tick の全観客 comprehensionLoad の平均。',
      assumption: '個人の内部状態の平均。',
      caution: '高いほど理解に負荷。表示用の補助データ。',
    } satisfies MetricInfo,
    audienceFatigueCurve: {
      meaning: '観客の平均的な疲労の時系列（グラフ用）。',
      method: '各 tick の全観客 fatigue の平均。',
      assumption: '個人の内部状態の平均。',
      caution: '終盤に上がりやすい。表示用の補助データ。',
    } satisfies MetricInfo,
    endingLift: {
      meaning: '尻上がり度。終盤に向けて盛り上がったか。',
      method: '終盤 20%（時刻 ≥ 0.8×尺）の laughersFraction 平均 ÷ 全体平均。',
      assumption: FRACTION_NOTE + ' 対象は台本尺内。',
      caution: '>1 で尻上がり、<1 で失速。全体平均 0 なら null。',
    } satisfies MetricInfo,
  } satisfies Record<keyof ScriptMetrics, MetricInfo>,
  segmentMetrics: {
    comprehension: {
      meaning: 'そのセグメントで理解できた観客の割合。',
      method: 'セグメント内 understood=true ÷ セグメント人数 n。',
      assumption: '分母はセグメント人数 n。',
      caution: 'n が小さいと不安定（n<5 は「参考値」）。',
    } satisfies MetricInfo,
    expression: {
      meaning: 'そのセグメントで表出して笑った観客の割合。',
      method: 'セグメント内 laughed=true ÷ セグメント人数 n。',
      assumption: '分母はセグメント人数 n。',
      caution: 'n が小さいと不安定（n<5 は「参考値」）。',
    } satisfies MetricInfo,
    intensity: {
      meaning: 'そのセグメントの平均的な笑いの強さ。',
      method: 'セグメント内表出者の平均強度。',
      assumption: '属性ごとの差はプリセット上の仮定であり実在集団の性質ではない。',
      caution: 'n が小さいと不安定（n<5 は「参考値」）。',
    } satisfies MetricInfo,
  },
}
