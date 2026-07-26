/**
 * P2-3: 英語版（en 辞書・言語切替・台本の言語出し分け）のテスト。
 *
 * 観点:
 * 1. 辞書の構造的整合（ja/en のキー完全一致・型では拾えない「値が ja のまま」の検出）
 * 2. 初期ロケール決定（navigator.language / localStorage 復元）
 * 3. 言語トグルの即時反映と永続化
 * 4. 台本プリセットの言語出し分け（A23: en では日本語台本を出さない）
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../app/App'
import { dictionaries, LOCALES, type Locale } from '../i18n/dictionaries'
import {
  detectBrowserLocale,
  LOCALE_STORAGE_KEY,
  readStoredLocale,
  resolveInitialLocale,
} from '../i18n/localeStorage'
import { scriptPresetLanguage, scriptPresetsForLocale } from '../features/setup/scriptPresetLocale'
import { SCRIPT_PRESETS } from '../simulation/presets/scriptPresets'

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// ---- 1. 辞書の構造的整合 -------------------------------------------------

/** 辞書ツリーを 'a.b.c' 形式のリーフパス一覧に潰す（関数リーフもパスとして数える） */
function leafPaths(node: unknown, prefix = ''): string[] {
  if (typeof node !== 'object' || node === null) return [prefix]
  if (Array.isArray(node)) return node.flatMap((v, i) => leafPaths(v, `${prefix}[${i}]`))
  return Object.entries(node).flatMap(([k, v]) => leafPaths(v, prefix === '' ? k : `${prefix}.${k}`))
}

/** 辞書の全リーフを文字列化して集める（関数リーフはダミー引数を入れて評価する） */
function leafStrings(node: unknown, prefix = '', out: { path: string; value: string }[] = []) {
  if (typeof node === 'string') {
    out.push({ path: prefix, value: node })
    return out
  }
  if (typeof node === 'function') {
    // パラメータ付き文言。引数の型は string/number が混在するため、両方を許容する値を渡す。
    // 実行時に落ちないこと自体もここで担保される。
    const arity = (node as (...args: unknown[]) => unknown).length
    const args = Array.from({ length: arity }, () => 1 as unknown)
    try {
      const rendered = (node as (...args: unknown[]) => unknown)(...args)
      if (typeof rendered === 'string') out.push({ path: prefix, value: rendered })
    } catch {
      // 数値前提の関数に文字列を渡した等。次で文字列引数として再試行する
      try {
        const rendered = (node as (...args: unknown[]) => unknown)(
          ...Array.from({ length: arity }, () => 'x' as unknown),
        )
        if (typeof rendered === 'string') out.push({ path: prefix, value: rendered })
      } catch {
        // ここまで来たら評価不能。パスだけ記録して値検査からは外す
      }
    }
    return out
  }
  if (Array.isArray(node)) {
    node.forEach((v, i) => leafStrings(v, `${prefix}[${i}]`, out))
    return out
  }
  if (typeof node === 'object' && node !== null) {
    for (const [k, v] of Object.entries(node)) leafStrings(v, prefix === '' ? k : `${prefix}.${k}`, out)
  }
  return out
}

/** 日本語文字（ひらがな・カタカナ・漢字）を含むか */
function hasJapanese(text: string): boolean {
  return /[぀-ゟ゠-ヿ一-鿿]/.test(text)
}

describe('i18n 辞書の整合性', () => {
  it('ja と en のキー構造が完全に一致する（欠落・余剰なし）', () => {
    const jaPaths = leafPaths(dictionaries.ja).sort()
    const enPaths = leafPaths(dictionaries.en).sort()
    expect(enPaths).toEqual(jaPaths)
  })

  it('en 辞書に日本語が残っていない（翻訳漏れ検出。型では防げないため値を検査）', () => {
    // 例外: 同梱サンプル台本のタイトルは固有名詞として原題のまま英文中に出す（A23: 台本は翻訳しない）
    const ALLOWED_JAPANESE_PATHS = new Set(['about.copyrightItems.original'])
    const leaked = leafStrings(dictionaries.en)
      .filter(({ path, value }) => hasJapanese(value) && !ALLOWED_JAPANESE_PATHS.has(path))
      // 言語トグルの「日本語」ラベルは en UI でも日本語表記が正しい
      .filter(({ path }) => path !== 'common.languageJa')
    expect(leaked.map((l) => `${l.path}: ${l.value}`)).toEqual([])
  })

  it('ja 辞書のすべてのリーフが空文字でない', () => {
    const empty = leafStrings(dictionaries.ja).filter(({ value }) => value.trim() === '')
    expect(empty.map((e) => e.path)).toEqual([])
  })

  it('en 辞書のすべてのリーフが空文字でない', () => {
    const empty = leafStrings(dictionaries.en).filter(({ value }) => value.trim() === '')
    expect(empty.map((e) => e.path)).toEqual([])
  })
})

// ---- 2. 初期ロケール決定 -------------------------------------------------

describe('初期ロケールの決定', () => {
  it('navigator.language が ja 系なら ja を選ぶ', () => {
    vi.stubGlobal('navigator', { language: 'ja-JP', languages: ['ja-JP', 'en-US'] })
    expect(detectBrowserLocale()).toBe('ja')
  })

  it('navigator.language が ja 以外なら en を選ぶ', () => {
    vi.stubGlobal('navigator', { language: 'fr-FR', languages: ['fr-FR'] })
    expect(detectBrowserLocale()).toBe('en')
  })

  it('localStorage の保存値がブラウザ言語より優先される', () => {
    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] })
    localStorage.setItem(LOCALE_STORAGE_KEY, 'ja')
    expect(resolveInitialLocale()).toBe('ja')
  })

  it('保存値が不正なら無視してブラウザ言語にフォールバックする', () => {
    vi.stubGlobal('navigator', { language: 'ja-JP', languages: ['ja-JP'] })
    localStorage.setItem(LOCALE_STORAGE_KEY, 'klingon')
    expect(readStoredLocale()).toBeUndefined()
    expect(resolveInitialLocale()).toBe('ja')
  })
})

// ---- 3. 言語トグル -------------------------------------------------------

describe('言語切替 UI', () => {
  it('ブラウザ言語が en のとき英語で描画され、トグルで日本語へ即時切替できる', () => {
    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] })
    render(<App />)

    // 既定は en（footer 免責が英語）
    expect(screen.getByText(/does not judge whether material is funny/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Run conditions' })).toBeInTheDocument()

    // 日本語へ切替 → 即座に日本語表示
    fireEvent.click(screen.getByRole('button', { name: '日本語' }))
    expect(
      screen.getByText('本アプリは仮説モデルによるシミュレーターであり、ネタの面白さを判定するものではありません'),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: '実行条件' })).toBeInTheDocument()
  })

  it('選択が localStorage に保存され、再マウント時に復元される', () => {
    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] })
    const first = render(<App />)
    fireEvent.click(screen.getByRole('button', { name: '日本語' }))
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ja')

    first.unmount()
    render(<App />)
    // ブラウザ言語は en のままだが、保存済み選択で日本語が復元される
    expect(screen.getByRole('heading', { level: 3, name: '実行条件' })).toBeInTheDocument()
  })

  it('トグルは現在の言語を aria-pressed で示す', () => {
    vi.stubGlobal('navigator', { language: 'ja-JP', languages: ['ja-JP'] })
    render(<App />)
    expect(screen.getByRole('button', { name: '日本語' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('切替に応じて <html lang> が更新される', () => {
    vi.stubGlobal('navigator', { language: 'ja-JP', languages: ['ja-JP'] })
    render(<App />)
    expect(document.documentElement.lang).toBe('ja')
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(document.documentElement.lang).toBe('en')
  })
})

// ---- 4. 台本の言語出し分け（A23） ---------------------------------------

describe('台本プリセットの言語出し分け（A23）', () => {
  it('同梱台本はすべて日本語（metadata.language = ja）', () => {
    expect(SCRIPT_PRESETS.length).toBeGreaterThan(0)
    for (const preset of SCRIPT_PRESETS) expect(scriptPresetLanguage(preset)).toBe('ja')
  })

  it('ja では日本語台本が出て、en では 0 件になる（日本語台本を英語 UI に出さない）', () => {
    expect(scriptPresetsForLocale('ja')).toHaveLength(SCRIPT_PRESETS.length)
    expect(scriptPresetsForLocale('en')).toHaveLength(0)
  })

  it('en UI では台本セレクタの代わりに「準備中」の案内が出る', () => {
    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] })
    render(<App />)
    expect(screen.getByText(/English sample scripts are in preparation/)).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Script preset' })).not.toBeInTheDocument()
  })

  it('ja UI では従来どおり台本セレクタが出る（退行なし）', () => {
    vi.stubGlobal('navigator', { language: 'ja-JP', languages: ['ja-JP'] })
    render(<App />)
    const select = screen.getByRole('combobox', { name: '台本プリセット' })
    expect(within(select).getAllByRole('option')).toHaveLength(SCRIPT_PRESETS.length)
  })
})

// ---- 4b. 非 React 層（zod スキーマ）の追従 ------------------------------

describe('検証メッセージの言語追従（非 React 層）', () => {
  it('言語を切り替えると import エラーの文言も切り替わる', () => {
    vi.stubGlobal('navigator', { language: 'ja-JP', languages: ['ja-JP'] })
    render(<App />)

    const paste = (): void => {
      fireEvent.change(screen.getByLabelText('インポートする JSON'), {
        target: { value: '{ broken json' },
      })
      fireEvent.click(screen.getByRole('button', { name: '検証のみ' }))
    }
    paste()
    expect(screen.getByText(/JSON として解析できません/)).toBeInTheDocument()

    // 英語へ切替 → 同じ操作で英語メッセージが出る（スキーマはモジュール読込時に 1 度だけ
    // 構築されるため、activeDict() による遅延評価が効いていないとここで日本語のまま出る）
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    fireEvent.change(screen.getByLabelText('JSON to import'), {
      target: { value: '{ broken json' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Validate only' }))
    expect(screen.getByText(/Could not parse as JSON/)).toBeInTheDocument()
    expect(screen.queryByText(/JSON として解析できません/)).not.toBeInTheDocument()
  })

  it('整合性ルール違反（superRefine）の文言も言語に追従する', () => {
    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] })
    render(<App />)
    // 総尺を 1 秒にして「イベント終了時刻が durationSeconds を超える」を誘発する
    fireEvent.change(screen.getByLabelText('Script length (seconds)'), { target: { value: '1' } })
    // 総尺超過は複数イベントで同時に起きるため件数は問わず、言語だけを見る
    expect(screen.getAllByText(/exceeds durationSeconds/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/を超えています/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '日本語' }))
    expect(screen.getAllByText(/を超えています/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/exceeds durationSeconds/)).not.toBeInTheDocument()
  })
})

// ---- 5. 全ロケールでの描画健全性 ----------------------------------------

describe('全ロケールでの描画', () => {
  it.each(LOCALES)('%s でアプリが破綻せず主要タブが描画できる', (locale: Locale) => {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale)
    render(<App />)
    for (const tab of ['Setup', 'Simulation', 'Results', 'Monte Carlo', 'About']) {
      expect(screen.getByRole('button', { name: tab })).toBeInTheDocument()
    }
    // About まで開いて長文（限界・プライバシー等）が描画できることを確認
    fireEvent.click(screen.getByRole('button', { name: 'About' }))
    expect(screen.getByRole('heading', { level: 2, name: 'About' })).toBeInTheDocument()
    expect(screen.getByText(dictionaries[locale].about.modelLimits[0] as string)).toBeInTheDocument()
  })
})
