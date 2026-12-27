/**
 * M-1 準々決勝で合わせた係数セット（modelVersion 0.9.0、docs/deviations.md DV42）。
 *
 * **既定係数（defaultCoefficients）は変えない。** M-1 の機械判定の笑い（YAMNet）だけで
 * 合わせた値なので、ほかの台本・国別の傾向の検証（DV29 / DV35 / DV38〜DV41）を崩さないよう、
 * 別のセットとして持つ。使うときは runSimulation の `coeff` にこのオブジェクトを渡す。
 *
 * 合わせ方（手順は係数を合わせる前に固定）:
 * - データ: M-1 2026 準々決勝 67 演目（6,254 文）。1 イベント = 機械の文区切り 1 文。
 *   正解 = その文のどれかの語に笑いが付いたか（YAMNet）。
 * - 設定: aud_general_theater + rgn_jp、180 人、ven_contest_prelim、seed 101/202。
 * - 目的: 演目の中で笑いのある文を上に並べる力（ネタ内の文 AUC、笑いのある文の数で重み）。
 * - 格子の座標探索（段階A: しきい・長さ・温まり、段階B: 笑いのあとの笑い、段階C: 段階Aを再度）。
 * - `venue.permissionFloorShare` = 1 は合わせずに固定（始まりからの下がりを止める）。
 *
 * 結果（seed 5 つ）: 準々決勝 0.634（0.8.0 は 0.474）、
 * テストの 1・3 回戦 dev 307 演目で 0.653（0.8.0 は 0.475、文の字数だけは 0.642）。
 *
 * 注意:
 * - 最初の格子では `expr.bias` = 2.0、`amu.elaborationWeight` = 0.8、`expr.warmupRate` = 6 が
 *   格子の端だった。格子を広げて確かめると（bias 1/1.5、作り込み項 1.2〜3.2、温まりの速さ 9〜20）、
 *   3 つとも外へ動かすと準々決勝の AUC は下がり、この値が山の上だった（M-1 側
 *   `outputs/m1_2026_cas_recal_wide_20261129/REPORT.md`）。
 * - `comp.loadWeight` = 0（理解の負荷が効かない）は、「長い文は分かりにくい」という
 *   仮説が M-1 の機械判定の笑いには合わなかったことを表す。観客の心理の正しさを
 *   示すものではない。
 * - 笑いのあとの笑いの係数（readiness 系）は、格子のどの値も既定より良くならず、既定のまま。
 */
import type { CrowdCoefficients } from '../crowd/crowdModel'
import type { CrowdInputMode } from '../crowd/features'
import { defaultCoefficients, type ModelCoefficients } from './coefficients'

/** 合わせた値（"group.key" → 値）。テストと再現用 */
export const M1_QF_FIT = {
  'amu.coreGain': 1.0,
  'expr.bias': 2.0,
  'amu.elaborationWeight': 0.8,
  'comp.loadWeight': 0.0,
  'expr.warmupGain': 1.0,
  'expr.warmupRate': 6.0,
  'state.readinessBoost': 0.4,
  'expr.wReadiness': 1.0,
  'state.readinessHalfLife': 3.0,
  'venue.permissionFloorShare': 1.0,
} as const

const D = defaultCoefficients

/** M-1 準々決勝で合わせた係数セット（modelVersion は既定と同じ。係数ハッシュで区別される） */
export const m1QfCoefficients: ModelCoefficients = {
  ...D,
  comp: { ...D.comp, loadWeight: M1_QF_FIT['comp.loadWeight'] },
  amu: {
    ...D.amu,
    coreGain: M1_QF_FIT['amu.coreGain'],
    elaborationWeight: M1_QF_FIT['amu.elaborationWeight'],
  },
  expr: {
    ...D.expr,
    bias: M1_QF_FIT['expr.bias'],
    wReadiness: M1_QF_FIT['expr.wReadiness'],
    warmupGain: M1_QF_FIT['expr.warmupGain'],
    warmupRate: M1_QF_FIT['expr.warmupRate'],
  },
  state: {
    ...D.state,
    readinessBoost: M1_QF_FIT['state.readinessBoost'],
    readinessHalfLife: M1_QF_FIT['state.readinessHalfLife'],
  },
  venue: { ...D.venue, permissionFloorShare: M1_QF_FIT['venue.permissionFloorShare'] },
}

/**
 * 文の種類を入れた M-1 の係数セット（modelVersion 0.10.0、docs/deviations.md DV43）。
 *
 * 入力の前提: 各文の種類（eventType）を Claude の採点の役割から付ける
 * （boke → joke、tsukkomi → tsukkomi、setup → setup、そのほか → premise）。
 * 意外さ・不調和も Claude の laugh / incongruity 点数（演目内の順位）から作る。
 * 種類の付いていない台本に使うと、`amu.nonPunchGain` は効かない。
 *
 * 合わせ方は 0.9.0 と同じ（準々決勝 67 演目、seed 101/202、ネタ内の文 AUC、座標探索 2 周）。
 * 手順は係数を合わせる前に固定（M-1 側 `outputs/m1_2026_cas_role_20261211/PROTOCOL.md`）。
 * `expr.warmupRate` = 12 は格子の端（広げずに止めた）。readiness 系と
 * `venue.permissionFloorShare` は 0.9.0 のまま固定。
 */
export const M1_ROLE_FIT = {
  ...M1_QF_FIT,
  'amu.nonPunchGain': 0.5,
  'amu.elaborationWeight': 1.2,
  'expr.warmupRate': 12.0,
} as const

/** 文の種類を入れた M-1 の係数セット（0.10.0） */
export const m1RoleCoefficients: ModelCoefficients = {
  ...m1QfCoefficients,
  amu: {
    ...m1QfCoefficients.amu,
    nonPunchGain: M1_ROLE_FIT['amu.nonPunchGain'],
    elaborationWeight: M1_ROLE_FIT['amu.elaborationWeight'],
  },
  expr: { ...m1QfCoefficients.expr, warmupRate: M1_ROLE_FIT['expr.warmupRate'] },
}

/**
 * 長い文の理解の取りこぼしを止めた M-1 の係数セット（modelVersion 0.11.0、docs/deviations.md DV44）。
 *
 * 入力の前提は `m1RoleCoefficients` と同じ（種類と強さを Claude の採点から付ける）。
 * `comp.comprehensibilityWeight` = 0 で、入力の理解しやすさ（M-1 の入力では長い文ほど低い）が
 * 理解の段階で効かなくなる。0.10.0 では、これがおかしみのゲートを通して
 * 「長いボケほど笑わない」という M-1 と逆の向きを生んでいた。
 *
 * 合わせ方は 0.10.0 と同じ（準々決勝 67 演目、seed 101/202、ネタ内の文 AUC、座標探索 2 周）。
 * 手順は係数を合わせる前に固定（M-1 側 `outputs/m1_2026_cas_len_20261212/PROTOCOL.md`）。
 * 笑いの量を実データに合わせる段階（`expr.bias` = 4）は、準々決勝の AUC が 0.025 下がったため、
 * 手順どおり採らなかった。平均の笑った割合は実データより高いまま。
 *
 * 注意: `amu.elaborationWeight` 0.8・`expr.warmupRate` 6・`expr.warmupGain` 0.5・`amu.coreGain` 1 は
 * 格子の端（2 周目でもまだ動いていた）。格子は手順どおり広げていない。
 */
export const M1_LENGTH_FIT = {
  ...M1_ROLE_FIT,
  'comp.comprehensibilityWeight': 0.0,
  'amu.nonPunchGain': 0.3,
  'amu.elaborationWeight': 0.8,
  'expr.warmupGain': 0.5,
  'expr.warmupRate': 6.0,
} as const

/** 長い文の理解の取りこぼしを止めた M-1 の係数セット（0.11.0） */
export const m1LengthCoefficients: ModelCoefficients = {
  ...m1RoleCoefficients,
  comp: { ...m1RoleCoefficients.comp, comprehensibilityWeight: M1_LENGTH_FIT['comp.comprehensibilityWeight'] },
  amu: {
    ...m1RoleCoefficients.amu,
    nonPunchGain: M1_LENGTH_FIT['amu.nonPunchGain'],
    elaborationWeight: M1_LENGTH_FIT['amu.elaborationWeight'],
  },
  expr: {
    ...m1RoleCoefficients.expr,
    warmupGain: M1_LENGTH_FIT['expr.warmupGain'],
    warmupRate: M1_LENGTH_FIT['expr.warmupRate'],
  },
}

/**
 * 文ごとに「笑いが起きたか」を判定する線を足した M-1 の係数セット（modelVersion 0.12.0、docs/deviations.md DV45）。
 *
 * シミュレーションの動きは `m1LengthCoefficients`（0.11.0）と同じ。足したのは判定の線だけ。
 * 文の「笑った人の割合」が `metric.eventLaughThreshold` = 0.46 を超えたら、その文で笑いが起きたとみなす。
 * これで、笑いのあった文の割合が実データの量（準々決勝 10.9%）に近づく。
 *
 * 線の決め方（M-1 側 `outputs/m1_2026_cas_amount_20261212/PROTOCOL.md`、合わせる前に固定）:
 * - 準々決勝 67 演目で、0.11.0 の文ごとの笑った人の割合の分位点を、
 *   笑いのあった文の実際の割合（10.9%）に合わせた。
 * - 手順では 5 seed の平均に対して決め、0.45 だった。準々決勝の 5 分割交差検証では、
 *   線は 0.43〜0.48、測る組の量 10.3%（実際 10.9%）。ボケ・ツッコミの長さごとの割合の形も合う。
 * - CAS は 1 回ずつ実行するので、1 回の実行の割合に対して決め直した（0.12.0 を入れたあとの確認、
 *   M-1 側 `outputs/m1_2026_cas_laughline_20261212`）。1 回の実行は割合がばらつくので、0.45 では
 *   準々決勝で 12.7% になった。0.46（観客 180 人なら 83 人以上）で 11.1%（seed ごとに 10.2〜13.2%）。
 * - 前振り・挨拶ほかの文は線に届かず 0%（実際 6.0% / 3.6%）。
 * - 笑いのあとの笑いは 3.4 倍で、実際（2.1 倍）より強く固まる。
 * - 1・3 回戦では 12.6% で、実際（7.6%）より多い。量の線は会場で変わる。
 *
 * 注意: 観客の人数が少ないと割合の刻みが粗くなり、笑いのあった文の割合がずれやすい（合わせたのは 180 人）。
 */
export const M1_LAUGH_LINE = 0.46

/** 文ごとの笑いの判定線を足した M-1 の係数セット（0.12.0） */
export const m1LaughLineCoefficients: ModelCoefficients = {
  ...m1LengthCoefficients,
  metric: { ...m1LengthCoefficients.metric, eventLaughThreshold: M1_LAUGH_LINE },
}

/**
 * 群衆エンジンの M-1 係数（modelVersion 1.0.0、docs/deviations.md DV46）。
 *
 * 3 つの入力の型の係数を全部持ち、`inputMode` で選ぶ。
 * - `text`   … 台本の文字だけ（API も印も無いとき）
 * - `marks`  … 台本＋eventType（joke / callback / reveal / escalation / actOut をボケ、tsukkomi をツッコミとみなす）
 * - `claude` … 台本＋`ScriptEvent.claude`（scripts/scoreWithClaude.ts で付ける）
 *
 * 推定（1.1.0、DV47）：準々決勝 67 演目の全文（rule 文）で、重みと actSd を一緒に最尤推定した
 * （演目ごとの差 u ~ N(0, actSd²) を積分した周辺尤度、ガウス・エルミート 30 点）。特徴は
 * src/simulation/crowd/features.ts が書き出したもの。時間は文字数から推定（6.51 字/秒）。tauSeconds = 60 は固定。
 * 1.0.0 は重みを u なしのロジスティック回帰で推定し、あとから actSd = 0.6 を足していたため、効きが薄まっていた
 * （温まりの重みが半分ほどになり、最初の笑いが早すぎた）。
 * spread（κ = 1）と detectFraction（d = 0.1）は部屋単位のデータでは決まらない仮置きの値。
 * 回ごとの量と演目の差は `M1_CROWD_ROUNDS`（1・3 回戦で推定）。ここの値は準々決勝のもの。
 * 手順：M-1 側 `outputs/m1_2026_cas_round_sd_20261214/`（1.0.0 の手順は `outputs/m1_2026_cas_crowd_20261212/PROTOCOL.md`）。
 */
export const M1_CROWD_FIT: CrowdCoefficients = {
  inputMode: 'claude',
  modes: {
    text: { intercept: -5.931803368665564, weights: [-0.5841031731802919, 0.8631549869170863, 0.05060267903754536, 0.47813504808973933, 0.7678145438973677, -0.1617120010297794, 0.29313580568067055, 2.208080559517503, -0.8839230941351794], actSd: 0.8523958965045504 },
    marks: { intercept: -5.533869386283871, weights: [0.06971585462956355, 0.7305460788493909, 0.5298706617584463, 0.24344011622247708, 0.1806764703968062, 1.6609631294759521, 0.08459868850476278, 0.5037344210409442], actSd: 0.8577530505248531 },
    claude: { intercept: -5.936335374642356, weights: [0.1832081347387387, 2.9410741636501374, -1.3792662335942059, 0.40379872275560236, 0.22342495121429798, 1.4449721143696377], actSd: 0.8014854558539226 },
  },
  tauSeconds: 60.0,
  roomOffset: 0.0,
  spread: 1.0,
  detectFraction: 0.1,
}

/** M-1 の回。準々決勝（qf）・3 回戦（r3）・1 回戦（r1） */
export type M1Round = 'qf' | 'r3' | 'r1'
export const M1_ROUNDS: readonly M1Round[] = ['qf', 'r3', 'r1']

/**
 * 旧エンジン（m1LengthCoefficients）の、回ごとの笑いの判定線（1.2.0、DV48。もとは未 push のブランチ
 * calibrate/m1-laugh-line の 2ab39b1）。
 *
 * 会場が違うと、笑いのあった文の割合が違う（1 回戦 6.7%、3 回戦 8.3%、準々決勝 10.9%）。
 * 準々決勝で決めた 0.46 のままだと、1・3 回戦では 12.2% と多すぎた。
 * そこで回ごとに、その回の全演目の 1 回ずつの実行（観客 180 人、seed 101〜505）で、
 * 線を超える文の割合が実際に一番近くなる線を決めた（M-1 側 `outputs/m1_2026_cas_venue_line_20261213`）。
 * - 1 回戦 0.48：6.7%（実際 6.7%）
 * - 3 回戦 0.475：7.7%（実際 8.3%）
 * - 準々決勝 0.46：11.1%（実際 10.9%）
 * 線は観客 180 人で決めた。人数が違うと割合の刻みが変わる。1・3 回戦を見て決めた事後の値。
 */
export const M1_LAUGH_LINE_BY_ROUND: Record<M1Round, number> = { qf: M1_LAUGH_LINE, r3: 0.475, r1: 0.48 }

/** 旧エンジンの M-1 係数（m1LengthCoefficients）に、その回の判定線を入れたもの */
export function m1LaughLineCoefficientsFor(round: M1Round): ModelCoefficients {
  return {
    ...m1LengthCoefficients,
    metric: { ...m1LengthCoefficients.metric, eventLaughThreshold: M1_LAUGH_LINE_BY_ROUND[round] },
  }
}

/**
 * 回ごとの量（型ごとの roomOffset、ロジット）と演目の差（actSd）（1.1.0、DV47）。
 * 重みは `M1_CROWD_FIT` に固定し、1・3 回戦それぞれで roomOffset と actSd を最尤推定した。
 * 1・3 回戦は準々決勝より笑いが少なく（7.6% 対 10.9%）、演目ごとの出来のばらつきが大きい。
 * この値は 1・3 回戦（開発用データ、8 回目の使用）を見て決めた事後の値。
 */
export const M1_CROWD_ROUNDS: Record<M1Round, Record<CrowdInputMode, { roomOffset: number; actSd: number }>> = {
  qf: {
    text: { roomOffset: 0, actSd: M1_CROWD_FIT.modes.text.actSd },
    marks: { roomOffset: 0, actSd: M1_CROWD_FIT.modes.marks.actSd },
    claude: { roomOffset: 0, actSd: M1_CROWD_FIT.modes.claude.actSd },
  },
  r3: {
    text: { roomOffset: -0.37381915127856746, actSd: 0.966141049212094 },
    marks: { roomOffset: -0.3975925513976217, actSd: 0.9697261351929859 },
    claude: { roomOffset: -0.3856495255391419, actSd: 0.9163592386510425 },
  },
  r1: {
    text: { roomOffset: -0.3985798302658072, actSd: 1.0455766873758499 },
    marks: { roomOffset: -0.502909029463362, actSd: 1.0313843944138008 },
    claude: { roomOffset: -0.5329257669044697, actSd: 1.0064866311222542 },
  },
}

/** その回の量と演目の差を 3 つの型すべてに入れた群衆係数（全体の roomOffset は既定 0 のまま） */
export function m1CrowdFitFor(round: M1Round, inputMode: CrowdInputMode = 'claude'): CrowdCoefficients {
  const r = M1_CROWD_ROUNDS[round]
  return {
    ...M1_CROWD_FIT,
    inputMode,
    modes: {
      text: { ...M1_CROWD_FIT.modes.text, ...r.text },
      marks: { ...M1_CROWD_FIT.modes.marks, ...r.marks },
      claude: { ...M1_CROWD_FIT.modes.claude, ...r.claude },
    },
  }
}

/** 群衆エンジンの M-1 係数セット（1.1.0）。入力の型と回を選んで使う（回の既定は準々決勝） */
export function m1CrowdCoefficients(inputMode: CrowdInputMode = 'claude', round: M1Round = 'qf'): ModelCoefficients {
  return { ...m1QfCoefficients, crowd: m1CrowdFitFor(round, inputMode) }
}
