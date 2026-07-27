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

/**
 * 入稿時点のファイルの sha256（入稿の来歴記録）。
 *
 * 「入稿ファイルとバイト単位で同一」であることが内容無改変の保証そのものなので、
 * 受け取ったときのハッシュをここに固定し、`src/test/scriptAssets.test.ts` が
 * 同梱 JSON を再ハッシュして一致を検証する。整形ツールや一括置換で台本が
 * 意図せず書き換わった場合、CI がそれを検出する（.gitattributes で `-text` を
 * 指定し、git にも改行変換をさせていない）。
 *
 * 台本を差し替えたときは、差し替え版のハッシュへ更新すること。
 * 履歴: P2-4 初回入稿 → durationSeconds 修正版（DV28 解消、2026-07-26）
 *       → culturalDependency 見直し（DV35、2026-07-28。オーナー承認済みの改変で、
 *          変更したのは culturalDependency のみ。台詞・他の featureVector・delivery は無改変）。
 */
export const SCRIPT_ASSET_SHA256 = {
  'selfCheckout.en.json': '2dba463fb31ebd958124a3610e530f6c9812d011555d13ee0b00203ab051ce3c',
  'helpfulWaiter.en.json': '3f1a20cd52702ab232b5a1c0eb728f1d38177918d29e85f550339c60d5258732',
  'kinnikuTsu.ja.json': '7b3caf6a839fabd58e04d9880a680c112d56e2508e2350528420880e325aeca3',
}

/**
 * **入稿時点（オーナーから受け取った時点）のハッシュ**。DV35 でリポジトリ内の値を
 * 編集したため `SCRIPT_ASSET_SHA256` とは一致しなくなったが、`incoming-scripts/` の
 * 原本まで来歴を遡れるようここに凍結しておく（この値は今後も変更しない）。
 *
 * つまり検証は 2 段になる:
 *   - `SCRIPT_ASSET_SHA256` … 現在の同梱ファイルが「意図した状態」から動いていないこと
 *   - 本定数              … 現在の同梱ファイルが「入稿版から何をどれだけ変えたか」の起点
 */
export const SCRIPT_ASSET_SHA256_AS_SUBMITTED = {
  'selfCheckout.en.json': '673d27d14850d5a920b074b8f953bdebdd0d27c1c17f3fd08b200ea364c30bc5',
  'helpfulWaiter.en.json': '431d0c50136aa5a3cd1704efb3c3bb5bec028b543ba7daa27bfd7918a7af4575',
  'kinnikuTsu.ja.json': 'dec376159be1c60095e9230be8865ea77de4d106457c2e7c887816b5ec0b601e',
}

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
