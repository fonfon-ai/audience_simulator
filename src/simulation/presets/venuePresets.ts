/**
 * 会場プリセット 6 種（implementation_plan.md S4、docs/domain_model.md §6）。
 *
 * **すべての値（capacity / intimacy / baselineWarmth / 初期状態）は恣意的な
 * 初期値であり、実証的根拠はない**（design_review.md R9 と同じ扱い）。
 *
 * - capacity は観客上限 300（A4）以下とし、size ≤ capacity を前提とする（A20）
 * - initialState で指定しない値は INITIAL_VENUE_STATE（DV10）が既定になる。
 *   roomWarmth の既定は traits.baselineWarmth（instantiateVenue 参照）
 *
 * 各プリセットの name/description は互換性のため残しているが、UI 表示は
 * P2-5 以降 src/i18n/dictionaries/{ja,en}/presets.ts を正とする
 * （src/features/setup/presetDisplay.ts 経由。A23 の適用範囲見直し）。
 */
import type { VenuePreset } from '../models/types'

/** 会場プリセット一覧（6 種、docs/product_spec.md F1） */
export const VENUE_PRESETS: readonly VenuePreset[] = [
  {
    id: 'ven_small_warm',
    name: '小規模・温かい常連の箱',
    description:
      '定員40人の小箱。距離が近く（intimacy 高）、場が温まった状態から始まり、笑ってよい空気が最初からある仮定。',
    traits: { capacity: 40, intimacy: 0.9, baselineWarmth: 0.75, contextLabel: 'small_warm' },
    initialState: { socialPermissionToLaugh: 0.7 },
  },
  {
    id: 'ven_large_hall',
    name: '大ホール',
    description:
      '定員300人の大箱。距離が遠く（intimacy 低）、局所の笑いが会場全体に届きにくい仮定。場の空気は中立。',
    traits: { capacity: 300, intimacy: 0.3, baselineWarmth: 0.5, contextLabel: 'large_hall' },
    initialState: {},
  },
  {
    id: 'ven_contest_prelim',
    name: 'コンテスト予選',
    description:
      '定員180人。審査の空気で場が硬く、「笑ってよい」空気が弱い状態から始まる仮定。緊張はやや高い。',
    traits: { capacity: 180, intimacy: 0.4, baselineWarmth: 0.35, contextLabel: 'contest' },
    initialState: { socialPermissionToLaugh: 0.35, collectiveTension: 0.3 },
  },
  {
    id: 'ven_midnight_live',
    name: '深夜ライブ',
    description:
      '定員60人の深夜興行。客層は好意的で距離も近いが、時間帯による疲労が最初から少しある仮定。',
    traits: { capacity: 60, intimacy: 0.8, baselineWarmth: 0.6, contextLabel: 'midnight' },
    initialState: { socialPermissionToLaugh: 0.65, roomFatigue: 0.25 },
  },
  {
    id: 'ven_fan_event',
    name: 'ファンイベント',
    description:
      '定員120人。場が最初から温まっており、「笑ってよい」空気が強い好意的な環境の仮定。',
    traits: { capacity: 120, intimacy: 0.7, baselineWarmth: 0.85, contextLabel: 'fan_event' },
    initialState: { socialPermissionToLaugh: 0.8, collectiveAttention: 0.8 },
  },
  {
    id: 'ven_first_timers',
    name: '初見客の多い営業',
    description:
      '定員100人。演者にも劇場にも馴染みが薄い客が多く、場が冷えた状態から始まる仮定（観客側の馴染みの薄さは観客プリセット側で表現する。A19）。',
    traits: { capacity: 100, intimacy: 0.5, baselineWarmth: 0.45, contextLabel: 'first_timers' },
    initialState: { socialPermissionToLaugh: 0.45 },
  },
]

/** id からプリセットを引く */
export function findVenuePreset(id: string): VenuePreset | undefined {
  return VENUE_PRESETS.find((preset) => preset.id === id)
}
