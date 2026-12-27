/**
 * ブラウザだけで動く LightGBM（1.4.0、DV50）。台本の文字から、文の後に笑いが起きる確率を出す。
 *
 * M-1 2026 の 404 演目（準々決勝 67・1 回戦 170・3 回戦 167）の書き起こしと、音声から機械判定した笑いで学習した。
 * 辞書（形態素解析）も Claude の採点も使わない。学習と確認は M-1 側 `scripts/m1_cas_light_lgbm.py`、
 * `outputs/m1_2026_cas_light_lgbm_20261227/`。モデルのファイルに台本の文は入っていない（重み・木・係数だけ）。
 *
 *   1. 台本の行を「。！？」で文に切り、記号を除く（学習は記号のない書き起こしなので、そろえる）
 *   2. 文字の並びの点数：前・今・次の文の 1〜3 文字組を箱に振り分けた、ロジスティック回帰の点数
 *   3. 位置・長さ・語の数などと合わせて LightGBM（木 400 本 × 種 3 つの平均）に入れる
 *   4. 1 行に文が複数あれば、p = 1 − Π(1 − p) でまとめる
 *
 * 長さはすべて code point で数える（Python と同じ）。特徴の定義は m1_cas_light_lgbm.py の base_features と同じ。
 */
import type { Script } from '../models/types'
import { crowdLines, percentileRanks, TSUKKOMI_SOURCE } from './features'
import type { LgbmCrowdCoefficients } from './lgbmLine'

/** 分岐は [特徴の番号, しきい値, 値がないとき左か, 左の節, 右の節]、葉は [値] */
export type LightTreeNode = readonly [number] | readonly [number, number, 0 | 1, number, number]

export interface LightLgbmModel {
  version: string
  features: readonly string[]
  /** 箱の数は 1 ブロックあたり 2^hashPower（ブロックは 今・前・次 の 3 つ） */
  hashPower: number
  lrIntercept: number
  lrScale: number
  /** int16（little endian）の base64。重み = 値 × lrScale */
  lrWeights: string
  /** 種ごとの木の列 */
  trees: readonly (readonly (readonly LightTreeNode[])[])[]
  /** 確率から群衆エンジンの文の強さ η を作る係数（準々決勝 67 演目で推定） */
  eta: LgbmCrowdCoefficients
  train: { acts: number; sentences: number; laughSentences: number }
}

/** 記号（M-1 側 m1_script_check.py の DROP と同じ）。NFKC のあとで除く */
const DROP = /[。、,，.．?？!！\s「」『』（）()[\]［］【】〈〉《》…‥・:：;；"'“”‘’♪☆★※*＊]/gu
const SENTENCE_END = /[。.!?]+/u

const COUNTS: readonly (readonly [string, string])[] = [
  ['tsuk', TSUKKOMI_SOURCE],
  ['kansai', 'やん|やねん|ねん|へん|ちゃう|やろ|やで|せや|あかん|ほんま|めっちゃ|しゃあない|おもろ|なんぼ|かまへん|やんか'],
  ['kanto', 'じゃん|だよ|だろ|じゃない|だね|だっけ|ってば'],
  ['polite', 'です|ます|でした|ません|ございます'],
  ['addr', 'お前|おまえ|あなた|君|きみ|あんた'],
]
const OPENER = /^(?:いや|いやいや|え[、?？!！]|えっ|は[?？]|はあ|おい|ちょっと|待って|なんで)/
const REDUP_SOURCE = '([\\p{L}\\p{N}_]{2,4})\\1'
const KATAKANA = /[ァ-ヴー]/g
const FINAL_PARTICLES = ['ね', 'よ', 'わ', 'や', 'か', 'の', 'な', 'て', 'ん', 'ぞ', 'さ'] as const
const NEIGHBOUR = ['chars', 'tsuk', 'opener', 'kata'] as const

const count = (text: string, source: string, flags = 'g'): number => (text.match(new RegExp(source, flags)) ?? []).length

/** 記号を除いた文（NFKC） */
export function cleanLightText(text: string): string {
  return text.normalize('NFKC').replace(DROP, '')
}

/** 台本の 1 行を文に切る。記号だけの文は捨てる */
export function lightSentences(text: string): string[] {
  return text
    .normalize('NFKC')
    .split(SENTENCE_END)
    .map(cleanLightText)
    .filter((s) => s.length > 0)
}

/** かなが 2 割以上ある台本だけを日本語とみなす（日本語だけで学習したので、ほかの言語には使わない） */
export function isJapaneseScript(script: Script): boolean {
  const text = cleanLightText(crowdLines(script.events).map((e) => e.text).join(''))
  const kana = (text.match(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu) ?? []).length
  return kana > 0 && kana / Array.from(text).length >= 0.2
}

const encoder = new TextEncoder()

/** MurmurHash3（32 bit、seed 0、符号つき）。scikit-learn の HashingVectorizer と同じ */
export function murmur3(text: string): number {
  const b = encoder.encode(text)
  const n = b.length
  const mix = (k: number): number => {
    const x = Math.imul(k, 0xcc9e2d51)
    return Math.imul((x << 15) | (x >>> 17), 0x1b873593)
  }
  let h = 0
  const blocks = n >> 2
  for (let i = 0; i < blocks; i++) {
    const j = i * 4
    h ^= mix(b[j]! | (b[j + 1]! << 8) | (b[j + 2]! << 16) | (b[j + 3]! << 24))
    h = (h << 13) | (h >>> 19)
    h = (Math.imul(h, 5) + 0xe6546b64) | 0
  }
  const t = blocks * 4
  let k = 0
  if (n - t >= 3) k ^= b[t + 2]! << 16
  if (n - t >= 2) k ^= b[t + 1]! << 8
  if (n - t >= 1) h ^= mix(k ^ b[t]!)
  h ^= n
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) | 0
}

/** 文の 1〜3 文字組が入る箱（重複なし） */
function gramBuckets(text: string, power: number): number[] {
  const c = Array.from(text.toLowerCase())
  const out = new Set<number>()
  for (let n = 1; n <= 3; n++) {
    for (let i = 0; i + n <= c.length; i++) out.add(Math.abs(murmur3(c.slice(i, i + n).join(''))) % 2 ** power)
  }
  return [...out]
}

function decodeWeights(m: LightLgbmModel): Float64Array {
  const bin = atob(m.lrWeights)
  const out = new Float64Array(bin.length / 2)
  for (let i = 0; i < out.length; i++) {
    const v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8)
    out[i] = (v >= 0x8000 ? v - 0x10000 : v) * m.lrScale
  }
  return out
}

/** 文字の並びの点数（文ごと） */
function textScores(texts: readonly string[], m: LightLgbmModel): number[] {
  const w = decodeWeights(m)
  const size = 2 ** m.hashPower
  const grams = texts.map((t) => gramBuckets(t, m.hashPower))
  const part = (g: readonly number[] | undefined, block: number): number =>
    g === undefined || g.length === 0 ? 0 : g.reduce((s, b) => s + w[block * size + b]!, 0) / Math.sqrt(g.length)
  return texts.map((_, j) => m.lrIntercept + part(grams[j], 0) + part(grams[j - 1], 1) + part(grams[j + 1], 2))
}

/** 文ごとの特徴（`model.features` の順。前後の文がないところは NaN） */
export function lightFeatures(texts: readonly string[], m: LightLgbmModel): number[][] {
  const chars = texts.map((t) => Array.from(t).length)
  const total = chars.reduce((a, b) => a + b, 0)
  let seen = 0
  const rows = texts.map((t, j) => {
    const n = chars[j]!
    seen += n
    const f: Record<string, number> = {
      pos: seen / Math.max(1, total),
      to_end: total - seen,
      from_start: seen - n,
      chars: n,
      opener: OPENER.test(t) ? 1 : 0,
      redup: count(t, REDUP_SOURCE, 'gu'),
      kata: (t.match(KATAKANA) ?? []).length / Math.max(1, n),
    }
    for (const [name, source] of COUNTS) f[name] = count(t, source)
    for (const p of FINAL_PARTICLES) f[`fin_${p}`] = t.endsWith(p) ? 1 : 0
    return f
  })
  const tg = textScores(texts, m)
  const rank = percentileRanks(tg)
  rows.forEach((f, j) => {
    for (const c of NEIGHBOUR) {
      f[`prev_${c}`] = rows[j - 1]?.[c] ?? NaN
      f[`next_${c}`] = rows[j + 1]?.[c] ?? NaN
    }
    f.tg = tg[j]!
    f.tg_rank = rank[j]!
    f.tg_prev = tg[j - 1] ?? NaN
    f.tg_next = tg[j + 1] ?? NaN
  })
  return rows.map((f) =>
    m.features.map((name) => {
      const v = f[name]
      if (v === undefined) throw new Error(`軽い LightGBM の特徴がありません: ${name}`)
      return v
    }),
  )
}

function treeValue(tree: readonly LightTreeNode[], x: readonly number[]): number {
  let node = tree[0]!
  while (node.length === 5) {
    const v = x[node[0]]!
    const left = Number.isNaN(v) ? node[2] === 1 : v <= node[1]
    node = tree[left ? node[3] : node[4]]!
  }
  return node[0]
}

/** 文ごとの確率（texts は 1 本の台本の文を順に並べたもの、記号なし） */
export function lightSentenceProbabilities(texts: readonly string[], m: LightLgbmModel): number[] {
  return lightFeatures(texts, m).map(
    (x) =>
      m.trees.reduce((s, trees) => s + 1 / (1 + Math.exp(-trees.reduce((a, t) => a + treeValue(t, x), 0))), 0) /
      m.trees.length,
  )
}

/** 台本の行ごとの確率。記号だけの行には値がない */
export function lightLineProbabilities(script: Script, m: LightLgbmModel): Map<string, number> {
  const owner: string[] = []
  const texts: string[] = []
  for (const e of crowdLines(script.events)) {
    for (const s of lightSentences(e.text)) {
      owner.push(e.id)
      texts.push(s)
    }
  }
  const miss = new Map<string, number>()
  lightSentenceProbabilities(texts, m).forEach((p, k) => miss.set(owner[k]!, (miss.get(owner[k]!) ?? 1) * (1 - p)))
  return new Map([...miss].map(([id, q]) => [id, 1 - q]))
}
