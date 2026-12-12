// 台本 JSON の各文に Claude の採点（role, laugh）を付ける。群衆エンジンの `claude` 入力の型用（1.0.0、DV46）。
//
//   ant auth login        # または ANTHROPIC_API_KEY を設定
//   npx vite-node scripts/scoreWithClaude.mts script.json scored.json
//   → scored.json（各文に claude が付いた台本）と scored.json.scoring.json（採点したモデル・欠け・トークン数）
//
// - プロンプト・JSON の形・モデル（claude-opus-5-5, effort medium）は M-1 の係数を推定したときと同じ
//   （src/simulation/crowd/claudeScoring.ts）。変えると係数の前提が崩れる。
// - 安全分類で断られたときは、サーバー側の fallbacks（"default"）が別のモデルで続ける。
//   その場合、採点したモデルが変わるので、scoring.json の servedBy に残す。
// - API キーは表示しない。費用は 1 本あたり数セント程度（台本の長さによる）。
import { readFileSync, writeFileSync } from 'node:fs'
import Anthropic from '@anthropic-ai/sdk'
import {
  applyClaudeScores,
  CLAUDE_SCORE_EFFORT,
  CLAUDE_SCORE_MAX_TOKENS,
  CLAUDE_SCORE_MODEL,
  CLAUDE_SCORE_SCHEMA,
  CLAUDE_SCORE_SYSTEM,
  claudeScoreLines,
  claudeScoreUserText,
} from '../src/simulation/crowd/claudeScoring'
import type { Script } from '../src/simulation/models/types'

const [input, output] = process.argv.slice(2)
if (input === undefined || output === undefined) {
  console.error('使い方: npx vite-node scripts/scoreWithClaude.mts script.json scored.json')
  process.exit(2)
}
const script = JSON.parse(readFileSync(input, 'utf-8')) as Script

const client = new Anthropic()
try {
  const message = await client.beta.messages
    .stream({
      model: CLAUDE_SCORE_MODEL,
      max_tokens: CLAUDE_SCORE_MAX_TOKENS,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: [{ type: 'text', text: CLAUDE_SCORE_SYSTEM, cache_control: { type: 'ephemeral' } }],
      output_config: {
        effort: CLAUDE_SCORE_EFFORT,
        format: { type: 'json_schema', schema: CLAUDE_SCORE_SCHEMA },
      },
      messages: [{ role: 'user', content: claudeScoreUserText(script) }],
    })
    .finalMessage()

  if (message.stop_reason === 'refusal') {
    console.error(`採点が断られました（${message.stop_details?.category ?? '分類なし'}）。台本は書き出していません。`)
    process.exit(1)
  }
  if (message.stop_reason === 'max_tokens') {
    console.error('出力が上限で切れました。台本を分けて採点してください。')
    process.exit(1)
  }
  const text = message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
  const { script: scored, missing } = applyClaudeScores(script, JSON.parse(text))
  // 台本のスキーマは厳格なので、採点の記録は別ファイルに書く
  writeFileSync(output, JSON.stringify(scored, null, 1))
  const record = {
    requestedModel: CLAUDE_SCORE_MODEL,
    servedBy: message.model,
    effort: CLAUDE_SCORE_EFFORT,
    missing,
    usage: { input: message.usage.input_tokens, output: message.usage.output_tokens },
  }
  writeFileSync(`${output}.scoring.json`, JSON.stringify(record, null, 1))
  console.log(`採点しました: ${claudeScoreLines(scored).length - missing.length} 文（欠け ${missing.length}）、採点したモデル ${message.model}`)
  if (message.model !== CLAUDE_SCORE_MODEL) {
    console.log('注意: 断られて別のモデルが採点しました。係数は claude-opus-5-5 の採点で推定しています。')
  }
} catch (error) {
  if (error instanceof Anthropic.AuthenticationError) {
    console.error('認証できません。`ant auth login` を実行するか、ANTHROPIC_API_KEY を設定してください。')
  } else if (error instanceof Anthropic.RateLimitError) {
    console.error('レート制限です。しばらく待ってからもう一度実行してください。')
  } else if (error instanceof Anthropic.APIError) {
    console.error(`API エラー ${String(error.status)}: ${error.message}`)
  } else {
    throw error
  }
  process.exit(1)
}
