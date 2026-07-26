/**
 * 非 React モジュール向けの「現在の表示言語」参照（P2-3、docs/i18n.md §5）。
 *
 * zod スキーマ（src/schemas/*）や configIo / storage は React コンポーネントではないため
 * `useT()` フックを使えない。一方でスキーマはモジュール読み込み時に 1 度だけ構築されるので、
 * 構築時に辞書を焼き込むと言語切替に追従しない（en UI でも検証エラーが日本語のまま出る）。
 *
 * そこで「現在の言語」をモジュールスコープの 1 変数として持ち、**メッセージ生成を検証時
 * （= superRefine コールバックや関数の実行時）まで遅延**させることで追従させる。
 * 値の更新は LocaleProvider が一元的に行う（それ以外から書き換えない）。
 *
 * 前提: 本アプリはクライアント専用 SPA で、同時に有効な言語は常に 1 つ（SSR や
 * リクエスト単位の並行ロケールは扱わない）。この前提が崩れる場合は、スキーマ生成を
 * ロケール引数の関数へ変更する必要がある。
 */
import { dictionaries, type Dictionary, type Locale } from './dictionaries'

/**
 * 既定は 'ja'。localeStorage.ts の FALLBACK_LOCALE（'en'）とは役割が違うので一致させないこと。
 * こちらは「LocaleProvider がまだ一度も同期していない状態」の値で、実アプリでは
 * Provider の初期化時に必ず上書きされる（描画前に同期される）。プロバイダを描画しない
 * スキーマ単体テスト群がこの既定に依存しているため、'en' に変えると広範に壊れる。
 */
let activeLocale: Locale = 'ja'

/** LocaleProvider から呼ばれる。アプリ内の他の場所からは変更しないこと。 */
export function setActiveLocale(locale: Locale): void {
  activeLocale = locale
}

/** 現在の言語コード */
export function getActiveLocale(): Locale {
  return activeLocale
}

/** 現在の言語の辞書（呼び出し時点で解決される。モジュール先頭で束縛しないこと） */
export function activeDict(): Dictionary {
  return dictionaries[activeLocale]
}
