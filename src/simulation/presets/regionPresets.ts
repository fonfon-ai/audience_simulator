/**
 * 国・言語圏プリセット 5 種（観客プリセットの 2 軸化。docs/deviations.md DV38）。
 *
 * **これらは「その国の観客はこうだ」という実証的主張ではない**（product_spec.md §7 倫理注意）。
 * 観客タイプ側と同じく恣意的初期値であり、実在集団の性質の記述ではない。
 * 目的は「同じ台本を異なる観客仮定で回すと反応がどう変わるか」を観察できるようにすること。
 *
 * ## 絶対値ではなく差分で持つ
 *
 * 各値は「観客タイプ側の分布をどちらへどれだけずらすか」であり、それ単体では
 * 観客を生成できない（`composeAudienceParams(type, region)` で合成して使う）。
 * 差分方式を採る理由は `src/simulation/models/types.ts` の `RegionPresetDeltas` 冒頭を参照。
 *
 * ## 値の由来
 *
 * 国別対応（DV34 / DV35）で作った絶対値プリセット 5 種から、基準分布
 * （`aud_general_theater` = `baseParams()`）との差を機械的に取ったものである。
 * したがって `composeAudienceParams(一般劇場客, 各国)` は旧プリセットを再現する
 * （`src/test/composeAudience.test.ts` で表明）。DV35 で確認した国別傾向の
 * 連続性を保つための設計。
 *
 * `sdScale` はコメントに「基準 sd → 目標 sd」を併記してある。比率であることに注意:
 * 例えば 0.12/0.15 は「タイプ側の sd を 0.8 倍する」という意味で、タイプ側が既に
 * 小さい sd を持っていればさらに小さくなる。
 *
 * なお deltaMean を持たず sdScale だけの項目がいくつかあるが、これは旧プリセットを
 * 手書きした際の付随的な差であって意図された特徴ではない。再現性のため残している
 * （値の見直しは 2 軸化の後段で行う）。
 *
 * ## Culture Map 由来の層（cultureMapDeltas）
 *
 * 上記の `deltas` とは別に、Erin Meyer 「Culture Map」の**相対順位**から導いた差分を
 * `cultureMapDeltas` に持つ（docs/culture_map_deltas.md）。合成時は同じフィールドを
 * **プロパティ単位で上書き**する（加算しない）。したがって `deltas` 側が既に主張して
 * いるフィールドでは、実効変化は「Culture Map の値 − deltas の値」になる。
 *
 * **順位を笑いの表出に転用すること自体が仮説である。** Culture Map はビジネス上の
 * 協働について測ったものであり、客席での笑いを測ったものではない。
 * インドは書籍側の対象外として `cultureMapDeltas` を持たない。
 *
 * 各プリセットの name/description は互換性のため残しているが、UI 表示は
 * src/i18n/dictionaries/{ja,en}/presets.ts を正とする（A23 の適用範囲見直し）。
 */
import type { RegionPreset } from '../models/types'

/**
 * 日本（母語話者）。国別プリセットの比較基準。
 *
 * 日本語の言葉遊び・文脈を共有している観客という仮定で subculture を大きく上げ、
 * 同時に sd を半分にする（「全員が共有している」＝個人差が小さい）。
 */
const jp: RegionPreset = {
  id: 'rgn_jp',
  name: '日本（母語話者）',
  description: '日本語の言葉遊び・文脈を共有している観客の仮定。国別プリセットの比較基準。恣意的初期値。',
  deltas: {
    knowledgeProfile: {
      general: { deltaMean: 0.02 },
      wordSense: { deltaMean: 0.2, sdScale: 0.13 / 0.15 }, // 基準 sd 0.15 → 0.13
    },
    genrePreferences: {
      manzai: { deltaMean: 0.1, sdScale: 0.12 / 0.15 },
      conte: { deltaMean: 0.05 },
      rakugo: { deltaMean: 0.1, sdScale: 0.18 / 0.2 },
    },
  },
  subcultureByLanguage: {
    // 日本語台本: 母語話者として最も親しい。全員が共有しているので個人差も小さい
    ja: { deltaMean: 0.45, sdScale: 0.1 / 0.2 },
    // 英語台本: 英語の音・語感は共有していない
    en: { deltaMean: -0.2, sdScale: 0.12 / 0.2 },
  },
  /**
   * Culture Map「感情表出」の順位 US > GB > CN > JP の**最下位**。
   * `deltas` 側は expressiveness / inhibition を持っていないため、ここが唯一の主張になる。
   */
  cultureMapDeltas: {
    expressiveness: { deltaMean: -0.15 },
    inhibition: { deltaMean: 0.15 },
    // Culture Map「Disagreeing」US > GB > CN > JP の最下位（対立を避ける側）。
    // `deltas` 側はどちらも持っていないため、実効変化は指示値そのまま ±0.15 で
    // **5 国中最大**になる（段階 2 の GB とは逆の構図）。
    offenseSensitivity: { deltaMean: 0.15 },
    humorPreferences: { aggression: { deltaMean: -0.15 } },
    // Culture Map「Leading」（平等的 ⇔ 階層的）の第 2 位。
    // `deltas` 側は 5 国とも conformity を持っていないため、この層の値が**そのまま
    // 実効変化になる唯一のフィールド**（相殺が起きない）。
    conformity: { deltaMean: 0.05 },
  },
}

/** アメリカ。observational（あるある）と皮肉・自虐を好み、声に出して笑う仮定 */
const us: RegionPreset = {
  id: 'rgn_us',
  name: 'アメリカ',
  description:
    'observational（あるある）と皮肉・自虐を好み、笑いを声に出しやすい仮定。日本ローカルの文脈知識は薄い。恣意的初期値。',
  deltas: {
    // 日本の文脈知識は薄い（culturalDependency の高い台本で理解率が落ちる側に置く）
    knowledgeProfile: {
      wordSense: { deltaMean: -0.05 },
    },
    humorPreferences: {
      relatability: { deltaMean: 0.15, sdScale: 0.12 / 0.15 },
      aggression: { deltaMean: 0.2, sdScale: 0.18 / 0.2 },
      embarrassment: { deltaMean: 0.15 },
      absurdity: { deltaMean: 0.1, sdScale: 0.18 / 0.2 },
      wordplay: { deltaMean: -0.1 },
    },
    // 声に出して笑う文化という仮定（抑制が低い）
    expressiveness: { deltaMean: 0.2, sdScale: 0.15 / 0.2 },
    inhibition: { deltaMean: -0.15, sdScale: 0.15 / 0.2 },
    offenseSensitivity: { deltaMean: -0.1, sdScale: 0.18 / 0.2 },
    genrePreferences: {
      manzai: { deltaMean: -0.25, sdScale: 0.18 / 0.15 },
      pin: { deltaMean: 0.25, sdScale: 0.12 / 0.15 }, // スタンダップが主流という仮定
      rakugo: { deltaMean: -0.15, sdScale: 0.15 / 0.2 },
      other: { deltaMean: 0.05 },
    },
  },
  subcultureByLanguage: {
    ja: { deltaMean: -0.2, sdScale: 0.12 / 0.2 },
    // 英語台本: 母語話者
    en: { deltaMean: 0.45, sdScale: 0.1 / 0.2 },
  },
  /**
   * Culture Map「感情表出」の**最上位**。
   *
   * ただし `deltas` 側が既に expressiveness +0.20 / inhibition -0.15 を主張しているため、
   * 上書きの実効変化は **expressiveness -0.05 / inhibition ±0** にしかならない。
   * 「US が上がる」ではなく「US の表出が DV34 の勘より控えめになる」が正しい読み。
   */
  cultureMapDeltas: {
    expressiveness: { deltaMean: 0.15 },
    inhibition: { deltaMean: -0.15 },
    // Disagreeing の最上位。ここも `deltas` 側が既に -0.10 / +0.20 を主張しており、
    // 実効変化は両方とも -0.05 にとどまる（感情表出と同じ相殺が起きる）。
    offenseSensitivity: { deltaMean: -0.15 },
    humorPreferences: { aggression: { deltaMean: 0.15 } },
    // Leading の最も平等的な側。conformity は相殺が無いので実効 -0.15 がそのまま効く
    conformity: { deltaMean: -0.15 },
  },
}

/** イギリス。皮肉・不条理寄りで、声に出すより含み笑いという仮定（US と対照的に置く） */
const gb: RegionPreset = {
  id: 'rgn_gb',
  name: 'イギリス',
  description:
    '皮肉・不条理・自虐を好み、声に出すより含み笑い寄りという仮定。日本ローカルの文脈知識は薄い。恣意的初期値。',
  deltas: {
    knowledgeProfile: {
      general: { deltaMean: 0.02 },
      wordSense: { deltaMean: 0.1 },
    },
    humorPreferences: {
      absurdity: { deltaMean: 0.3, sdScale: 0.15 / 0.2 },
      wordplay: { deltaMean: 0.1 },
      aggression: { deltaMean: 0.15, sdScale: 0.18 / 0.2 },
      embarrassment: { deltaMean: 0.25 },
      relatability: { deltaMean: -0.05 },
    },
    // 大声で笑うより抑えるという仮定
    expressiveness: { deltaMean: -0.1, sdScale: 0.15 / 0.2 },
    inhibition: { deltaMean: 0.1, sdScale: 0.15 / 0.2 },
    offenseSensitivity: { deltaMean: -0.05, sdScale: 0.18 / 0.2 },
    genrePreferences: {
      manzai: { deltaMean: -0.3, sdScale: 0.18 / 0.15 },
      conte: { deltaMean: 0.1, sdScale: 0.13 / 0.15 },
      pin: { deltaMean: 0.2, sdScale: 0.13 / 0.15 },
      rakugo: { deltaMean: -0.1, sdScale: 0.15 / 0.2 },
      other: { deltaMean: 0.05 },
    },
  },
  subcultureByLanguage: {
    ja: { deltaMean: -0.2, sdScale: 0.12 / 0.2 },
    // 英語台本: 母語話者
    en: { deltaMean: 0.45, sdScale: 0.1 / 0.2 },
  },
  /**
   * Culture Map「感情表出」の第 2 位。**5 国で実効変化が最も大きい**
   * （expressiveness -0.10 → +0.05、inhibition +0.10 → -0.05 と符号が反転する）。
   *
   * そして GB は 4 軸すべてで一次資料の裏づけが取れておらず、オーナー提示の順位に
   * 依っている（docs/culture_map_deltas.md）。**最も動く国が最も根拠が薄い**という
   * 組み合わせなので、実測の解釈はここを最も慎重に見る必要がある。
   */
  cultureMapDeltas: {
    expressiveness: { deltaMean: 0.05 },
    inhibition: { deltaMean: -0.05 },
    // Disagreeing 第 2 位。offenseSensitivity は `deltas` 側の -0.05 と**値が一致**する
    // ため実効変化は 0.00。感情表出（段階 2）で GB が最も動いたのは GB 固有の性質では
    // なく、`deltas` 側が逆符号だったという偶然だったことがここで分かる。
    offenseSensitivity: { deltaMean: -0.05 },
    humorPreferences: { aggression: { deltaMean: 0.05 } },
    conformity: { deltaMean: -0.05 },
  },
}

/** 中国。相声（掛け合い形式）に馴染みがある一方、攻撃的・気まずい笑いは好まれにくい仮定 */
const cn: RegionPreset = {
  id: 'rgn_cn',
  name: '中国',
  description:
    '相声（掛け合い漫才に近い形式）に馴染みがあり言葉遊びへの嗜好が高い一方、攻撃的・気まずい笑いは好まれにくい仮定。日本ローカルの文脈知識は薄い。恣意的初期値。',
  deltas: {
    knowledgeProfile: {
      wordSense: { deltaMean: 0.15 },
    },
    humorPreferences: {
      wordplay: { deltaMean: 0.2, sdScale: 0.13 / 0.15 },
      relatability: { deltaMean: 0.05 },
      aggression: { deltaMean: -0.1, sdScale: 0.15 / 0.2 },
      embarrassment: { deltaMean: -0.1 },
      absurdity: { sdScale: 0.18 / 0.2 },
    },
    expressiveness: { deltaMean: 0.05, sdScale: 0.15 / 0.2 },
    inhibition: { sdScale: 0.15 / 0.2 },
    offenseSensitivity: { deltaMean: 0.15, sdScale: 0.15 / 0.2 },
    genrePreferences: {
      manzai: { deltaMean: 0.05, sdScale: 0.13 / 0.15 }, // 相声＝掛け合い形式への馴染み
      conte: { deltaMean: -0.05 },
      pin: { deltaMean: -0.05 },
      rakugo: { sdScale: 0.18 / 0.2 },
      other: { deltaMean: 0.05 },
    },
  },
  subcultureByLanguage: {
    ja: { deltaMean: -0.18, sdScale: 0.12 / 0.2 },
    // 英語台本: 母語ではないが接触はある、という仮定（恣意的初期値）
    en: { deltaMean: -0.15, sdScale: 0.12 / 0.2 },
  },
  /**
   * Culture Map「感情表出」の第 3 位。
   * `deltas` 側の expressiveness +0.05 を -0.05 に反転させ、inhibition には
   * （sdScale だけだったところへ）+0.05 を足す。
   */
  cultureMapDeltas: {
    expressiveness: { deltaMean: -0.05 },
    inhibition: { deltaMean: 0.05 },
    // Disagreeing 第 3 位。`deltas` 側が +0.15 / -0.10 なので実効変化は -0.10 / +0.05。
    offenseSensitivity: { deltaMean: 0.05 },
    humorPreferences: { aggression: { deltaMean: -0.05 } },
    // Leading の最も階層的な側
    conformity: { deltaMean: 0.15 },
  },
}

/** インド。身体性・にぎやかさへの反応が大きく、家族向けの規範から気まずさは好まれにくい仮定 */
const inRegion: RegionPreset = {
  id: 'rgn_in',
  name: 'インド',
  description:
    '身体的・大げさな演技への反応が大きく、表出も大きい仮定。家族向けの規範から下ネタ・気まずさは好まれにくい。日本ローカルの文脈知識は薄い。恣意的初期値。',
  deltas: {
    knowledgeProfile: {
      general: { deltaMean: -0.02 },
    },
    humorPreferences: {
      physicality: { deltaMean: 0.25, sdScale: 0.12 / 0.15 },
      relatability: { deltaMean: 0.1, sdScale: 0.13 / 0.15 },
      embarrassment: { deltaMean: -0.15 },
      aggression: { sdScale: 0.18 / 0.2 },
      absurdity: { deltaMean: 0.15, sdScale: 0.18 / 0.2 },
    },
    expressiveness: { deltaMean: 0.25, sdScale: 0.13 / 0.2 },
    inhibition: { deltaMean: -0.2, sdScale: 0.15 / 0.2 },
    offenseSensitivity: { deltaMean: 0.15, sdScale: 0.15 / 0.2 },
    genrePreferences: {
      manzai: { deltaMean: -0.15, sdScale: 0.18 / 0.15 },
      conte: { deltaMean: 0.1, sdScale: 0.13 / 0.15 },
      rakugo: { deltaMean: -0.1, sdScale: 0.15 / 0.2 },
      other: { deltaMean: 0.1 },
    },
  },
  subcultureByLanguage: {
    ja: { deltaMean: -0.22, sdScale: 0.12 / 0.2 },
    // 英語台本: 英語が広く使われているという仮定（恣意的初期値）
    en: { deltaMean: 0.25, sdScale: 0.12 / 0.2 },
  },
}

/** 国・言語圏プリセット一覧（5 種） */
export const REGION_PRESETS: readonly RegionPreset[] = [jp, us, gb, cn, inRegion]

/** id から国・言語圏プリセットを引く */
export function findRegionPreset(id: string): RegionPreset | undefined {
  return REGION_PRESETS.find((preset) => preset.id === id)
}

/**
 * 旧「絶対値の国別観客プリセット」id との対応（段階 3 の移行処理と退行テストで使う）。
 * 旧 id は `composeAudienceParams(一般劇場客, 対応する RegionPreset)` で再現できる。
 */
export const LEGACY_REGION_PRESET_IDS: Readonly<Record<string, string>> = {
  aud_jp_general: 'rgn_jp',
  aud_us_general: 'rgn_us',
  aud_gb_general: 'rgn_gb',
  aud_cn_general: 'rgn_cn',
  aud_in_general: 'rgn_in',
}
