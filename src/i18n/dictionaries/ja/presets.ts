/**
 * 観客プリセット・会場プリセットの表示名/説明の辞書（P2-5、docs/assumptions.md A23）。
 *
 * 台本（scriptPresets）とは異なり、観客・会場プリセットは「同じ設定の翻訳」であって
 * 言語ごとの別コンテンツではない。よって通常の UI 文言と同じ辞書方式で翻訳する。
 *
 * ここの ja 側の値は src/simulation/presets/audiencePresets.ts /
 * venuePresets.ts の name/description と同一（モデル側は互換性のため残しているが、
 * 表示は本辞書を正とする。src/features/setup/RunConditionsPanel.tsx 参照）。
 */
export const presets = {
  audience: {
    aud_young_heavy: {
      name: '若年ヘビーユーザー',
      description:
        'お笑い視聴経験が豊富な10〜20代中心。理解が速く新奇性を好むが、先が読めるぶん驚きにくい層の仮定。',
    },
    aud_general_theater: {
      name: '一般劇場客',
      description: '年齢・嗜好が広く分布する標準的な劇場客の仮定。他プリセットの比較基準。',
    },
    aud_performer_fans: {
      name: '演者ファン',
      description:
        '出演者をよく知るファン中心。事前期待と同調・表出が高く、笑いが起きやすい場になる仮定（A19: familiarity の mean 高で表現）。',
    },
    aud_light: {
      name: 'ライト層',
      description:
        'お笑い視聴経験が浅い層。分かりやすさと見た目の面白さに反応しやすく、文脈依存のネタは通じにくい仮定。',
    },
    aud_wordplay_lovers: {
      name: '言葉遊び好き',
      description: '言語系のネタ（wordplay）への嗜好と言語感覚（wordSense）が高い層の仮定。',
    },
    aud_relatability_lovers: {
      name: '共感ネタ好き',
      description: 'あるある度（relatability）と共感性（empathy）が高く、攻撃的な笑いを好まない層の仮定。',
    },
    aud_absurdity_lovers: {
      name: '不条理好き',
      description: '不条理度（absurdity）と新奇性への嗜好が高い層。文脈知識も比較的深い仮定。',
    },
    aud_tired_weeknight: {
      name: '疲労した平日夜',
      description: '仕事帰り中心で疲労への感受性が高く、注意が落ちやすい層。表出もやや控えめになる仮定。',
    },
    aud_jp_general: {
      name: '日本の一般観客（母語話者）',
      description:
        '日本語の言葉遊び・文脈を共有している観客の仮定。国別プリセットとの比較基準。恣意的初期値であり、実在集団の性質の記述ではない。',
    },
    aud_us_general: {
      name: 'アメリカの一般観客',
      description:
        'observational（あるある）と皮肉・自虐を好み、笑いを声に出しやすい仮定。日本ローカルの文脈知識は薄い。恣意的初期値であり、実在集団の性質の記述ではない。',
    },
    aud_gb_general: {
      name: 'イギリスの一般観客',
      description:
        '皮肉・不条理・自虐を好み、声に出すより含み笑い寄りという仮定。日本ローカルの文脈知識は薄い。恣意的初期値であり、実在集団の性質の記述ではない。',
    },
    aud_cn_general: {
      name: '中国の一般観客',
      description:
        '相声（掛け合いの形式）に馴染みがあり言葉遊びへの嗜好が高い一方、攻撃的・気まずい笑いは好まれにくい仮定。恣意的初期値であり、実在集団の性質の記述ではない。',
    },
    aud_in_general: {
      name: 'インドの一般観客',
      description:
        '身体的・大げさな演技への反応が大きく表出も大きい仮定。下ネタ・気まずさは好まれにくい。恣意的初期値であり、実在集団の性質の記述ではない。',
    },
  },
  venue: {
    ven_small_warm: {
      name: '小規模・温かい常連の箱',
      description:
        '定員40人の小箱。距離が近く（intimacy 高）、場が温まった状態から始まり、笑ってよい空気が最初からある仮定。',
    },
    ven_large_hall: {
      name: '大ホール',
      description:
        '定員300人の大箱。距離が遠く（intimacy 低）、局所の笑いが会場全体に届きにくい仮定。場の空気は中立。',
    },
    ven_contest_prelim: {
      name: 'コンテスト予選',
      description:
        '定員180人。審査の空気で場が硬く、「笑ってよい」空気が弱い状態から始まる仮定。緊張はやや高い。',
    },
    ven_midnight_live: {
      name: '深夜ライブ',
      description: '定員60人の深夜興行。客層は好意的で距離も近いが、時間帯による疲労が最初から少しある仮定。',
    },
    ven_fan_event: {
      name: 'ファンイベント',
      description: '定員120人。場が最初から温まっており、「笑ってよい」空気が強い好意的な環境の仮定。',
    },
    ven_first_timers: {
      name: '初見客の多い営業',
      description:
        '定員100人。演者にも劇場にも馴染みが薄い客が多く、場が冷えた状態から始まる仮定（観客側の馴染みの薄さは観客プリセット側で表現する。A19）。',
    },
  },
}
