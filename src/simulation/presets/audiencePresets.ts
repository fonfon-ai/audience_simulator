/**
 * 観客プリセット 13 種（既存 8 種 + 国・地域別 5 種。implementation_plan.md S4、docs/domain_model.md §6）。
 *
 * **すべての分布値（mean / sd / カテゴリ重み）は恣意的な初期値であり、
 * 実証的根拠はない**（docs/simulation_model.md 冒頭・design_review.md R9 と
 * 同じ扱い）。属性ごとの反応差はこれらプリセットの仮定の帰結であって、
 * 実在集団の性質の記述ではない（docs/product_spec.md §7 倫理注意）。
 *
 * - performerFamiliarity は単一分布で持ち、生成時に演者ごとサンプルする（A19）
 * - 正規分布は clamp(0,1) 近似のため、端寄り分布では歪みが生じる（A21）。
 *   これを緩和するため mean が端に寄る項目は sd を小さめに取る
 *
 * 各プリセットの name/description は互換性のため残しているが、UI 表示は
 * P2-5 以降 src/i18n/dictionaries/{ja,en}/presets.ts を正とする
 * （src/features/setup/presetDisplay.ts 経由。A23 の適用範囲見直し）。
 */
import type { AudiencePreset, AudiencePresetParams, NumericDistribution } from '../models/types'

/** NumericDistribution の略記 */
function d(mean: number, sd: number): NumericDistribution {
  return { mean, sd }
}

/**
 * 基準となる分布（「一般劇場客」相当）。各プリセットはここから差分を上書きする。
 * 毎回新しいオブジェクトを返す（プリセット間の参照共有を避ける）。
 */
function baseParams(): AudiencePresetParams {
  return {
    ageBand: { '10s': 0.05, '20s': 0.2, '30s': 0.25, '40s': 0.25, '50s': 0.15, '60s+': 0.1 },
    gender: { female: 0.5, male: 0.45, unspecified: 0.05 },
    comedyExposure: d(0.5, 0.15),
    performerFamiliarity: d(0.4, 0.2),
    genrePreferences: {
      manzai: d(0.65, 0.15),
      conte: d(0.6, 0.15),
      pin: d(0.5, 0.15),
      rakugo: d(0.4, 0.2),
      other: d(0.45, 0.15),
    },
    humorPreferences: {
      incongruity: d(0.6, 0.15),
      wordplay: d(0.5, 0.15),
      relatability: d(0.6, 0.15),
      absurdity: d(0.4, 0.2),
      aggression: d(0.35, 0.2),
      embarrassment: d(0.4, 0.15),
      physicality: d(0.55, 0.15),
      novelty: d(0.5, 0.15),
    },
    knowledgeProfile: {
      general: d(0.6, 0.15),
      subculture: d(0.4, 0.2),
      wordSense: d(0.5, 0.15),
    },
    comprehensionSpeed: d(0.55, 0.15),
    noveltySeeking: d(0.5, 0.15),
    empathy: d(0.55, 0.15),
    conformity: d(0.5, 0.15),
    expressiveness: d(0.5, 0.2),
    inhibition: d(0.45, 0.2),
    offenseSensitivity: d(0.45, 0.2),
    fatigueSensitivity: d(0.4, 0.15),
    attentionStability: d(0.6, 0.15),
  }
}

/** 若年のお笑いヘビーユーザー層。恣意的初期値 */
const youngHeavy: AudiencePreset = {
  id: 'aud_young_heavy',
  name: '若年ヘビーユーザー',
  description:
    'お笑い視聴経験が豊富な10〜20代中心。理解が速く新奇性を好むが、先が読めるぶん驚きにくい層の仮定。',
  paramDistributions: {
    ...baseParams(),
    ageBand: { '10s': 0.25, '20s': 0.5, '30s': 0.2, '40s': 0.05, '50s': 0, '60s+': 0 },
    comedyExposure: d(0.85, 0.1),
    knowledgeProfile: { general: d(0.55, 0.15), subculture: d(0.75, 0.12), wordSense: d(0.6, 0.15) },
    comprehensionSpeed: d(0.75, 0.1),
    noveltySeeking: d(0.75, 0.12),
    humorPreferences: {
      ...baseParams().humorPreferences,
      incongruity: d(0.7, 0.12),
      absurdity: d(0.6, 0.15),
      novelty: d(0.7, 0.12),
    },
    fatigueSensitivity: d(0.3, 0.12),
  },
}

/** 一般的な劇場客。基準分布そのまま。恣意的初期値 */
const generalTheater: AudiencePreset = {
  id: 'aud_general_theater',
  name: '一般劇場客',
  description: '年齢・嗜好が広く分布する標準的な劇場客の仮定。他プリセットの比較基準。',
  paramDistributions: baseParams(),
}

/** 演者のファン中心。恣意的初期値 */
const performerFans: AudiencePreset = {
  id: 'aud_performer_fans',
  name: '演者ファン',
  description:
    '出演者をよく知るファン中心。事前期待と同調・表出が高く、笑いが起きやすい場になる仮定（A19: familiarity の mean 高で表現）。',
  paramDistributions: {
    ...baseParams(),
    performerFamiliarity: d(0.9, 0.05),
    conformity: d(0.6, 0.15),
    expressiveness: d(0.65, 0.15),
    inhibition: d(0.3, 0.15),
    genrePreferences: {
      manzai: d(0.7, 0.12),
      conte: d(0.7, 0.12),
      pin: d(0.6, 0.15),
      rakugo: d(0.45, 0.2),
      other: d(0.55, 0.15),
    },
  },
}

/** お笑いをあまり見ないライト層。恣意的初期値 */
const light: AudiencePreset = {
  id: 'aud_light',
  name: 'ライト層',
  description:
    'お笑い視聴経験が浅い層。分かりやすさと見た目の面白さに反応しやすく、文脈依存のネタは通じにくい仮定。',
  paramDistributions: {
    ...baseParams(),
    comedyExposure: d(0.25, 0.12),
    performerFamiliarity: d(0.2, 0.15),
    comprehensionSpeed: d(0.45, 0.15),
    knowledgeProfile: { general: d(0.55, 0.15), subculture: d(0.25, 0.15), wordSense: d(0.4, 0.15) },
    humorPreferences: {
      ...baseParams().humorPreferences,
      physicality: d(0.7, 0.12),
      relatability: d(0.65, 0.15),
      absurdity: d(0.3, 0.15),
      wordplay: d(0.4, 0.15),
    },
  },
}

/** 言葉遊び・言語感覚に強く反応する層。恣意的初期値 */
const wordplayLovers: AudiencePreset = {
  id: 'aud_wordplay_lovers',
  name: '言葉遊び好き',
  description: '言語系のネタ（wordplay）への嗜好と言語感覚（wordSense）が高い層の仮定。',
  paramDistributions: {
    ...baseParams(),
    humorPreferences: {
      ...baseParams().humorPreferences,
      wordplay: d(0.9, 0.06),
      incongruity: d(0.65, 0.15),
      physicality: d(0.4, 0.15),
    },
    knowledgeProfile: { general: d(0.65, 0.12), subculture: d(0.45, 0.15), wordSense: d(0.85, 0.08) },
    comprehensionSpeed: d(0.65, 0.12),
  },
}

/** あるある・共感系に強く反応する層。恣意的初期値 */
const relatabilityLovers: AudiencePreset = {
  id: 'aud_relatability_lovers',
  name: '共感ネタ好き',
  description: 'あるある度（relatability）と共感性（empathy）が高く、攻撃的な笑いを好まない層の仮定。',
  paramDistributions: {
    ...baseParams(),
    humorPreferences: {
      ...baseParams().humorPreferences,
      relatability: d(0.9, 0.06),
      aggression: d(0.2, 0.12),
      embarrassment: d(0.35, 0.15),
    },
    empathy: d(0.8, 0.1),
    offenseSensitivity: d(0.6, 0.15),
  },
}

/** 不条理・シュール系に強く反応する層。恣意的初期値 */
const absurdityLovers: AudiencePreset = {
  id: 'aud_absurdity_lovers',
  name: '不条理好き',
  description: '不条理度（absurdity）と新奇性への嗜好が高い層。文脈知識も比較的深い仮定。',
  paramDistributions: {
    ...baseParams(),
    humorPreferences: {
      ...baseParams().humorPreferences,
      absurdity: d(0.9, 0.06),
      incongruity: d(0.75, 0.1),
      relatability: d(0.35, 0.15),
      novelty: d(0.7, 0.12),
    },
    noveltySeeking: d(0.8, 0.1),
    knowledgeProfile: { general: d(0.6, 0.15), subculture: d(0.7, 0.12), wordSense: d(0.55, 0.15) },
  },
}

/** 平日夜・仕事帰りの疲労した客層。恣意的初期値 */
const tiredWeeknight: AudiencePreset = {
  id: 'aud_tired_weeknight',
  name: '疲労した平日夜',
  description:
    '仕事帰り中心で疲労への感受性が高く、注意が落ちやすい層。表出もやや控えめになる仮定。',
  paramDistributions: {
    ...baseParams(),
    ageBand: { '10s': 0, '20s': 0.3, '30s': 0.35, '40s': 0.25, '50s': 0.1, '60s+': 0 },
    fatigueSensitivity: d(0.75, 0.1),
    attentionStability: d(0.45, 0.15),
    expressiveness: d(0.4, 0.15),
  },
}

// ---------------------------------------------------------------------------
// 国・地域別の観客プリセット（国別対応タスク5〜6。docs/deviations.md DV34）
// ---------------------------------------------------------------------------
//
// **これらは「その国の観客はこうだ」という実証的主張ではない**（product_spec.md §7 倫理注意）。
// 既存プリセットと同じく恣意的初期値であり、実在集団の性質の記述ではない。
// 目的は「同じ台本を異なる観客仮定で回すと反応がどう変わるか」を観察できるようにすること。
//
// 表現に使えるのは既存 AudiencePresetParams の枠内のみ（型・パイプラインは変更しない）。
// 文化差に効く主な軸:
//   - knowledgeProfile.subculture … featureVector.culturalDependency と対で理解率に効く
//   - knowledgeProfile.wordSense  … 言語感覚（ただし理解の式には入らない。§ DV34 の制約参照）
//   - humorPreferences.*          … 何を面白いと感じるか（理解ではなく評価に効く）
//   - expressiveness / inhibition … 笑いを外に出すか
//   - offenseSensitivity          … 攻撃性・気まずさへの耐性

/**
 * 日本の観客（母語話者）。国別プリセットの比較基準になる。
 *
 * `aud_general_theater`（既定・golden テストの基準）とは別に用意した。あちらは
 * 「文化を特定しない標準的な劇場客」として据え置き、こちらを「日本語の言葉遊びを
 * 共有している観客」として subculture を高く置く。
 */
const jpGeneral: AudiencePreset = {
  id: 'aud_jp_general',
  name: '日本の一般観客（母語話者）',
  description:
    '日本語の言葉遊び・文脈を共有している観客の仮定。国別プリセットとの比較基準。恣意的初期値。',
  paramDistributions: {
    ...baseParams(),
    knowledgeProfile: { general: d(0.62, 0.15), subculture: d(0.85, 0.1), wordSense: d(0.7, 0.13) },
    genrePreferences: {
      manzai: d(0.75, 0.12),
      conte: d(0.65, 0.15),
      pin: d(0.5, 0.15),
      rakugo: d(0.5, 0.18),
      other: d(0.45, 0.15),
    },
  },
}

/** アメリカの観客（試作）。observational/relatability 志向・表出が大きい仮定 */
const usGeneral: AudiencePreset = {
  id: 'aud_us_general',
  name: 'アメリカの一般観客',
  description:
    'observational（あるある）と皮肉・自虐を好み、笑いを声に出しやすい仮定。日本ローカルの文脈知識は薄い（subculture 低）。恣意的初期値。',
  paramDistributions: {
    ...baseParams(),
    // 日本の文脈知識は薄い（culturalDependency の高い台本で理解率が落ちる側に置く）
    knowledgeProfile: { general: d(0.6, 0.15), subculture: d(0.2, 0.12), wordSense: d(0.45, 0.15) },
    humorPreferences: {
      ...baseParams().humorPreferences,
      relatability: d(0.75, 0.12),
      aggression: d(0.55, 0.18),
      embarrassment: d(0.55, 0.15),
      absurdity: d(0.5, 0.18),
      wordplay: d(0.4, 0.15),
    },
    // 声に出して笑う文化という仮定（抑制が低い）
    expressiveness: d(0.7, 0.15),
    inhibition: d(0.3, 0.15),
    offenseSensitivity: d(0.35, 0.18),
    genrePreferences: {
      manzai: d(0.4, 0.18),
      conte: d(0.6, 0.15),
      pin: d(0.75, 0.12), // スタンダップが主流という仮定
      rakugo: d(0.25, 0.15),
      other: d(0.5, 0.15),
    },
  },
}

/** イギリスの観客（試作）。皮肉・不条理寄り、表出は控えめな仮定 */
const gbGeneral: AudiencePreset = {
  id: 'aud_gb_general',
  name: 'イギリスの一般観客',
  description:
    '皮肉・不条理・自虐を好み、声に出すより含み笑い寄りという仮定。日本ローカルの文脈知識は薄い。恣意的初期値。',
  paramDistributions: {
    ...baseParams(),
    knowledgeProfile: { general: d(0.62, 0.15), subculture: d(0.2, 0.12), wordSense: d(0.6, 0.15) },
    humorPreferences: {
      ...baseParams().humorPreferences,
      absurdity: d(0.7, 0.15),
      wordplay: d(0.6, 0.15),
      aggression: d(0.5, 0.18),
      embarrassment: d(0.65, 0.15),
      relatability: d(0.55, 0.15),
    },
    // 大声で笑うより抑えるという仮定（US と対照的に置く）
    expressiveness: d(0.4, 0.15),
    inhibition: d(0.55, 0.15),
    offenseSensitivity: d(0.4, 0.18),
    genrePreferences: {
      manzai: d(0.35, 0.18),
      conte: d(0.7, 0.13),
      pin: d(0.7, 0.13),
      rakugo: d(0.3, 0.15),
      other: d(0.5, 0.15),
    },
  },
}

/** 中国の観客（試作）。掛け合い（相声）に馴染みがある一方、日本ローカル文脈は薄い仮定 */
const cnGeneral: AudiencePreset = {
  id: 'aud_cn_general',
  name: '中国の一般観客',
  description:
    '相声（掛け合い漫才に近い形式）に馴染みがあり言葉遊びへの嗜好が高い一方、攻撃的・気まずい笑いは好まれにくい仮定。日本ローカルの文脈知識は薄い。恣意的初期値。',
  paramDistributions: {
    ...baseParams(),
    knowledgeProfile: { general: d(0.6, 0.15), subculture: d(0.22, 0.12), wordSense: d(0.65, 0.15) },
    humorPreferences: {
      ...baseParams().humorPreferences,
      wordplay: d(0.7, 0.13),
      relatability: d(0.65, 0.15),
      aggression: d(0.25, 0.15),
      embarrassment: d(0.3, 0.15),
      absurdity: d(0.4, 0.18),
    },
    expressiveness: d(0.55, 0.15),
    inhibition: d(0.45, 0.15),
    offenseSensitivity: d(0.6, 0.15),
    genrePreferences: {
      manzai: d(0.7, 0.13), // 相声＝掛け合い形式への馴染み
      conte: d(0.55, 0.15),
      pin: d(0.45, 0.15),
      rakugo: d(0.4, 0.18),
      other: d(0.5, 0.15),
    },
  },
}

/** インドの観客（試作）。身体性・にぎやかさへの反応が大きい仮定 */
const inGeneral: AudiencePreset = {
  id: 'aud_in_general',
  name: 'インドの一般観客',
  description:
    '身体的・大げさな演技への反応が大きく、表出も大きい仮定。家族向けの規範から下ネタ・気まずさは好まれにくい。日本ローカルの文脈知識は薄い。恣意的初期値。',
  paramDistributions: {
    ...baseParams(),
    knowledgeProfile: { general: d(0.58, 0.15), subculture: d(0.18, 0.12), wordSense: d(0.5, 0.15) },
    humorPreferences: {
      ...baseParams().humorPreferences,
      physicality: d(0.8, 0.12),
      relatability: d(0.7, 0.13),
      embarrassment: d(0.25, 0.15),
      aggression: d(0.35, 0.18),
      absurdity: d(0.55, 0.18),
    },
    expressiveness: d(0.75, 0.13),
    inhibition: d(0.25, 0.15),
    offenseSensitivity: d(0.6, 0.15),
    genrePreferences: {
      manzai: d(0.5, 0.18),
      conte: d(0.7, 0.13),
      pin: d(0.5, 0.15),
      rakugo: d(0.3, 0.15),
      other: d(0.55, 0.15),
    },
  },
}

/**
 * 観客タイプのプリセット 8 種（docs/product_spec.md F1、docs/deviations.md DV38）。
 *
 * 2 軸化により、これが「観客タイプ」軸の選択肢になる。国・言語圏は
 * `src/simulation/presets/regionPresets.ts` の差分プリセットが担当し、
 * `composeAudienceParams(type, region)` で合成してから観客を生成する。
 */
export const AUDIENCE_TYPE_PRESETS: readonly AudiencePreset[] = [
  youngHeavy,
  generalTheater,
  performerFans,
  light,
  wordplayLovers,
  relatabilityLovers,
  absurdityLovers,
  tiredWeeknight,
]

/** id から観客タイプのプリセットを引く */
export function findAudienceTypePreset(id: string): AudiencePreset | undefined {
  return AUDIENCE_TYPE_PRESETS.find((preset) => preset.id === id)
}

/**
 * 2 軸化前の「絶対値を持つ国別観客プリセット」5 種（DV34 / DV35 で作ったもの）。
 *
 * **選択肢としては提供しない**（`AUDIENCE_TYPE_PRESETS` に含めない）。
 * 保存済みスロットの移行先は `一般劇場客 × 対応する RegionPreset` であり、
 * それが元の分布を再現することを `src/test/composeAudience.test.ts` が表明している。
 * この配列はその表明の正解データとしてのみ残している。
 */
export const LEGACY_ABSOLUTE_REGION_PRESETS: readonly AudiencePreset[] = [
  jpGeneral,
  usGeneral,
  gbGeneral,
  cnGeneral,
  inGeneral,
]

/** 旧・絶対値の国別プリセットを id で引く（移行テスト用） */
export function findLegacyAbsoluteRegionPreset(id: string): AudiencePreset | undefined {
  return LEGACY_ABSOLUTE_REGION_PRESETS.find((preset) => preset.id === id)
}
