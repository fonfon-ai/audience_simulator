/**
 * 群衆エンジンの入力特徴（modelVersion 1.0.0、DV46）。
 *
 * 文（イベント）ごとに、選んだ入力の型に応じた数値の並びを作る。この実装が正であり、
 * M-1 の係数は、このモジュールが書き出した特徴に対して Python 側で推定した
 * （M-1_2026 outputs/m1_2026_cas_crowd_20261212/PROTOCOL.md）。
 *
 * - `text`   … 台本の文字だけ（ツッコミ語・次の文のツッコミ語・天丼の代わり・繰り返し・長さ・時間）
 * - `marks`  … 台本＋各文の eventType（書き手が付けるボケ・ツッコミの印）
 * - `claude` … 台本＋Claude の採点（`ScriptEvent.claude`: role と laugh 0–10）
 *
 * 時間は event.startTime（秒）を使う。温まりは warm(t) = 1 − exp(−t / tauSeconds)。
 * silence は特徴を作らない（群衆エンジンでは笑わない）。
 */
import type { ClaudeLineRole, EventType, ScriptEvent } from '../models/types'

export type CrowdInputMode = 'text' | 'marks' | 'claude'
export const CROWD_INPUT_MODES: readonly CrowdInputMode[] = ['text', 'marks', 'claude']

/** 型ごとの特徴の名前と順序（係数の並びと一致させる） */
export const CROWD_FEATURE_NAMES: Readonly<Record<CrowdInputMode, readonly string[]>> = {
  text: ['tsk', 'nextTsk', 'cb', 'redup', 'lchars', 'nextTsk_x_lchars', 'tsk_x_lchars', 'warm', 'nearEnd'],
  marks: ['isBoke', 'isTsk', 'lchars', 'isBoke_x_lchars', 'isTsk_x_lchars', 'warm', 'cb', 'redup'],
  claude: ['punch', 'pLaugh', 'punch_x_pLaugh', 'lchars', 'punch_x_lchars', 'warm'],
}

/** ツッコミ語（M-1_2026 scripts/m1_laugh_model.py の TSUKKOMI と同じ） */
export const TSUKKOMI_SOURCE =
  'なんで|何で|なんやねん|ちゃうやろ|ちゃうねん|違う|ちがう|おかしい|何それ|なにそれ|どういうこと|いやいや|ええ加減|いい加減|もうええわ|もういいよ|言うな|やめろ|やめて|知らんがな|アホ|あほ|バカ|ばか|誰が|だれが|おい[、!！]'

/** 2〜4 文字のまとまりの直後の繰り返し（Python の `(\w{2,4})\1` に相当） */
const REDUP_SOURCE = '([\\p{L}\\p{N}_]{2,4})\\1'

/** 長さに数えない文字（空白・句読点・かぎ括弧） */
const NON_CHAR = /[\s、。，．,.!?！？「」『』（）()…・]/gu
/** 天丼の代わりの指標に使う語：漢字かカタカナを含む 2 文字以上 */
const CONTENT_WORD = /[\p{Script=Han}\p{Script=Katakana}]/u

/** 前に出た語を「天丼」とみなす最小の間隔（秒） */
export const CALLBACK_GAP_SECONDS = 20

/** marks の型でボケとみなす eventType */
export const BOKE_EVENT_TYPES: ReadonlySet<EventType> = new Set<EventType>([
  'joke',
  'callback',
  'reveal',
  'escalation',
  'actOut',
])

const PUNCH_CLAUDE_ROLES: ReadonlySet<ClaudeLineRole> = new Set<ClaudeLineRole>(['boke', 'tsukkomi'])

/** 長さ（code point 数。空白・句読点を除く） */
export function lineChars(text: string): number {
  return Array.from(text.replace(NON_CHAR, '')).length
}

export function tsukkomiCount(text: string): number {
  return (text.match(new RegExp(TSUKKOMI_SOURCE, 'g')) ?? []).length
}

export function hasRedup(text: string): boolean {
  return new RegExp(REDUP_SOURCE, 'u').test(text)
}

let segmenter: Intl.Segmenter | undefined
function contentWords(text: string): string[] {
  segmenter ??= new Intl.Segmenter('ja', { granularity: 'word' })
  const out: string[] = []
  for (const s of segmenter.segment(text)) {
    if (s.isWordLike === true && Array.from(s.segment).length >= 2 && CONTENT_WORD.test(s.segment)) {
      out.push(s.segment)
    }
  }
  return out
}

export function warm(startTime: number, tauSeconds: number): number {
  return 1 - Math.exp(-Math.max(0, startTime) / tauSeconds)
}

/** pandas の rank(pct=True)（平均順位 ÷ 値のある数）。値が無い要素は 0.5 */
export function percentileRanks(values: readonly (number | undefined)[]): number[] {
  const idx = values
    .map((v, i) => ({ v, i }))
    .filter((x): x is { v: number; i: number } => x.v !== undefined && Number.isFinite(x.v))
    .sort((a, b) => a.v - b.v)
  const out = values.map(() => 0.5)
  const n = idx.length
  let k = 0
  while (k < n) {
    let j = k
    while (j + 1 < n && idx[j + 1]!.v === idx[k]!.v) j++
    const avgRank = (k + 1 + j + 1) / 2
    for (let m = k; m <= j; m++) out[idx[m]!.i] = avgRank / n
    k = j + 1
  }
  return out
}

/** 評価順（startTime, id）に並べた、笑いの対象になる文（silence を除く） */
export function crowdLines(events: readonly ScriptEvent[]): ScriptEvent[] {
  return [...events]
    .filter((e) => e.eventType !== 'silence')
    .sort((a, b) => a.startTime - b.startTime || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

export interface CrowdFeatureRow {
  eventId: string
  /** CROWD_FEATURE_NAMES[mode] と同じ順 */
  x: number[]
}

/** 台本全体から、型ごとの特徴を作る（文の前後・台本内の分位を使うため台本単位） */
export function crowdFeatures(
  events: readonly ScriptEvent[],
  mode: CrowdInputMode,
  tauSeconds: number,
): CrowdFeatureRow[] {
  const lines = crowdLines(events)
  const n = lines.length
  const tsk = lines.map((e) => Math.min(2, tsukkomiCount(e.text)))
  const lchars = lines.map((e) => Math.log1p(lineChars(e.text)))
  const redup = lines.map((e) => (hasRedup(e.text) ? 1 : 0))
  const wm = lines.map((e) => warm(e.startTime, tauSeconds))

  // 天丼の代わり：20 秒より前の文に出た内容語が再び出たか
  const seen = new Map<string, number>() // 語 → 最初に出た時刻
  const cb = lines.map((e) => {
    const words = contentWords(e.text)
    const hit = words.some((w) => {
      const t0 = seen.get(w)
      return t0 !== undefined && e.startTime - t0 > CALLBACK_GAP_SECONDS
    })
    for (const w of words) if (!seen.has(w)) seen.set(w, e.startTime)
    return hit ? 1 : 0
  })

  const pLaugh = percentileRanks(lines.map((e) => e.claude?.laugh))

  return lines.map((e, j) => {
    let x: number[]
    if (mode === 'text') {
      const next = j + 1 < n && (tsk[j + 1] ?? 0) > 0 ? 1 : 0
      const t = tsk[j]!
      x = [t, next, cb[j]!, redup[j]!, lchars[j]!, next * lchars[j]!, t * lchars[j]!, wm[j]!, j >= n - 2 ? 1 : 0]
    } else if (mode === 'marks') {
      const b = BOKE_EVENT_TYPES.has(e.eventType) ? 1 : 0
      const k = e.eventType === 'tsukkomi' ? 1 : 0
      x = [b, k, lchars[j]!, b * lchars[j]!, k * lchars[j]!, wm[j]!, cb[j]!, redup[j]!]
    } else {
      const role = e.claude?.role ?? 'other'
      const p = PUNCH_CLAUDE_ROLES.has(role) ? 1 : 0
      x = [p, pLaugh[j]!, p * pLaugh[j]!, lchars[j]!, p * lchars[j]!, wm[j]!]
    }
    return { eventId: e.id, x }
  })
}
