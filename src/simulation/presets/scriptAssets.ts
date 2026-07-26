/**
 * オーナー入稿の台本 JSON を、そのままの内容でプリセット化する層（P2-4）。
 *
 * `scriptPresets.ts` の既存 3 本は TS リテラルで手書きされているが、以降に入稿される
 * 台本は **JSON をリポジトリ内の単一の正として取り込む**。理由:
 *
 * - 台本は「言語ごとに別コンテンツ」（assumptions.md A23）であり、オーナーが作成・検証した
 *   セリフ・featureVector をコードへ書き写すと転記ミスで内容が変わりうる。JSON をそのまま
 *   資産にすれば内容の同一性が構造的に保証される（TS へ転記しない = 改変の余地がない）。
 * - 型安全は失われない。`scriptSchema.parse()` を通すことで、JSON という型無し入力から
 *   検証済みの `Script` を得る（形式・範囲・整合性ルール 1/2/3/6/8 をすべて通過したもの）。
 *   キー名の誤りや範囲外の値はここで例外になる。
 *
 * `parse()` はモジュール読み込み時に実行される。壊れた JSON を取り込むとアプリ起動時に
 * 失敗するが、`src/test/scriptPresets.test.ts` が全プリセットの検証を CI で強制するため
 * 壊れた状態は push 前に落ちる（型チェックが担っていた役割をテストが担う）。
 *
 * なお `scriptSchema` は events を (startTime, id) 昇順へ正規化する transform を持つため、
 * ここで得られる Script はエンジンの評価順と一致した並びになる。
 */
import { scriptSchema } from '../../schemas/script'
import type { Script, ScriptPreset } from '../models/types'

import helpfulWaiterEn from './scripts/helpfulWaiter.en.json'
import kinnikuTsuJa from './scripts/kinnikuTsu.ja.json'
import selfCheckoutEn from './scripts/selfCheckout.en.json'

/**
 * JSON を検証済み Script に変換する。検証に失敗した場合は、どのファイルが原因かを
 * 特定できるメッセージにして投げ直す（起動時失敗の原因調査を容易にするため）。
 */
function loadScript(source: string, raw: unknown): Script {
  const parsed = scriptSchema.safeParse(raw)
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join(' / ')
    throw new Error(`台本 JSON がスキーマ検証を通りませんでした（${source}）: ${detail}`)
  }
  return parsed.data
}

/**
 * スタンダップ「Self-Checkout」（英語オリジナル、130 秒）。
 * 'unpaid work' と 'unexpected item in the bagging area' の 2 系統の callback を持つ。
 */
export const SCRIPT_PRESET_SELF_CHECKOUT: ScriptPreset = {
  id: 'scrp_self_checkout',
  name: 'Stand-up “Self-Checkout”',
  script: loadScript('scripts/selfCheckout.en.json', selfCheckoutEn),
}

/**
 * コント「The Very Helpful Waiter」（英語オリジナル、130 秒）。
 * 'table for one' を終盤で回収する callback 構造を持つ。
 */
export const SCRIPT_PRESET_HELPFUL_WAITER: ScriptPreset = {
  id: 'scrp_helpful_waiter',
  name: 'Sketch “The Very Helpful Waiter”',
  script: loadScript('scripts/helpfulWaiter.en.json', helpfulWaiterEn),
}

/**
 * 漫才「筋肉痛」（日本語オリジナル、120 秒）。
 * 「筋肉痛」→「筋肉通」の聞き間違いを畳みかけ、終盤で callback する。
 */
export const SCRIPT_PRESET_KINNIKU_TSU: ScriptPreset = {
  id: 'scrp_kinniku_tsu',
  name: '漫才「筋肉痛」',
  script: loadScript('scripts/kinnikuTsu.ja.json', kinnikuTsuJa),
}
