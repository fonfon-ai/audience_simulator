/**
 * 群衆エンジンの `claude` 入力の型のための Claude 採点（1.0.0、DV46）。SDK に依存しない部分。
 *
 * プロンプト・JSON の形・モデル・effort は、M-1 の係数を推定したときの点数を作った
 * M-1_2026 scripts/m1_llm_score.py と同じにしている（変えると係数の前提が崩れる）。
 * API を呼ぶのは scripts/scoreWithClaude.mts（Node 専用。ブラウザの bundle には入らない）。
 */
import type { ClaudeLineRole, Script, ScriptEvent } from '../models/types'
import { crowdLines } from './features'

export const CLAUDE_SCORE_MODEL = 'claude-opus-5-5'
export const CLAUDE_SCORE_EFFORT = 'medium'
export const CLAUDE_SCORE_MAX_TOKENS = 32000

export const CLAUDE_SCORE_SYSTEM = "あなたは日本の漫才の台本分析の専門家です。M-1グランプリ予選（1回戦〜準々決勝）の漫才1本の文字起こしを、文ごとに番号付きで渡します。\n\n注意:\n- 文字起こしは自動音声認識なので、誤変換があります。意図を推測して読んでください。\n- 句読点はありません。文の区切りは文法だけから機械的に付けたもので、不自然な位置で切れていることや、2人分のセリフが1文につながっていることがあります。\n- 話者（ボケ・ツッコミ）の区別は付いていません。文脈から推定してください。\n- 観客の反応の情報はありません。台本として読んだときの判断だけをしてください。\n\n各文について次を判定してください。\n- role: その文の役割。setup（前振り・状況説明）, boke（ボケ・ズレた発言や行動）, tsukkomi（ツッコミ・ズレの指摘や訂正）, reaction（相づち・受け）, intro_outro（自己紹介・つかみの挨拶・締めの挨拶）, other のいずれか。\n- laugh: この文を言い終えた直後に、劇場の観客から笑いが起きる可能性（0=まず起きない, 5=そこそこ起きる, 10=大きな笑いがほぼ確実）。文単体ではなく、それまでの流れの中で判断してください。\n- incongruity: この文に含まれるズレ・不条理・意外性の強さ（0〜10）。\n- tsukkomi: この文がツッコミとしてどれだけ鋭く、笑いを確定させる力があるか（ツッコミでなければ0、0〜10）。\n- callback: 前に出た要素の再登場（天丼・伏線回収）なら true。\n- wordplay: 言葉遊び・ダジャレ・言い間違いを利用した笑いなら true。\n\nすべての文番号について、漏れなく1件ずつ返してください。"

export const CLAUDE_SCORE_SCHEMA = {
  type: 'object',
  properties: {
    sentences: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          i: { type: 'integer' },
          role: { type: 'string', enum: ['setup', 'boke', 'tsukkomi', 'reaction', 'intro_outro', 'other'] },
          laugh: { type: 'integer' },
          incongruity: { type: 'integer' },
          tsukkomi: { type: 'integer' },
          callback: { type: 'boolean' },
          wordplay: { type: 'boolean' },
        },
        required: ['i', 'role', 'laugh', 'incongruity', 'tsukkomi', 'callback', 'wordplay'],
        additionalProperties: false,
      },
    },
  },
  required: ['sentences'],
  additionalProperties: false,
}

/** 採点の対象にする文（silence を除き、評価順）。番号は 1 から */
export function claudeScoreLines(script: Script): ScriptEvent[] {
  return crowdLines(script.events)
}

/** ユーザーメッセージ（m1_llm_score.py の user_text と同じ形） */
export function claudeScoreUserText(script: Script): string {
  const lines = claudeScoreLines(script)
  return `漫才の文字起こし（${lines.length}文）:\n` + lines.map((e, k) => `[${k + 1}] ${e.text}`).join('\n')
}

const ROLES: ReadonlySet<string> = new Set(['setup', 'boke', 'tsukkomi', 'reaction', 'intro_outro', 'other'])

export interface ClaudeScoreApplyResult {
  script: Script
  /** 採点が返らなかった文の番号（1 始まり） */
  missing: number[]
}

/** Claude の JSON（{sentences: [...]}）を台本の各文の `claude` に書き込んだ新しい台本を返す */
export function applyClaudeScores(script: Script, json: unknown): ClaudeScoreApplyResult {
  const rows = (json as { sentences?: unknown } | null)?.sentences
  if (!Array.isArray(rows)) throw new Error('Claude の応答に sentences がありません')
  const byIndex = new Map<number, { role: ClaudeLineRole; laugh: number }>()
  for (const r of rows as Record<string, unknown>[]) {
    const { i, role, laugh } = r
    if (typeof i !== 'number' || typeof role !== 'string' || !ROLES.has(role) || typeof laugh !== 'number') {
      continue
    }
    byIndex.set(i, { role: role as ClaudeLineRole, laugh: Math.min(10, Math.max(0, laugh)) })
  }
  const idToScore = new Map<string, { role: ClaudeLineRole; laugh: number }>()
  const missing: number[] = []
  claudeScoreLines(script).forEach((e, k) => {
    const s = byIndex.get(k + 1)
    if (s === undefined) missing.push(k + 1)
    else idToScore.set(e.id, s)
  })
  const events = script.events.map((e): ScriptEvent => {
    const s = idToScore.get(e.id)
    if (s !== undefined) return { ...e, claude: s }
    const copy: ScriptEvent = { ...e }
    delete copy.claude
    return copy
  })
  return { script: { ...script, events }, missing }
}
