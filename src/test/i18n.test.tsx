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
import { audiencePresetDisplay, regionPresetDisplay, venuePresetDisplay } from '../features/setup/presetDisplay'
import { AUDIENCE_TYPE_PRESETS } from '../simulation/presets/audiencePresets'
import { REGION_PRESETS } from '../simulation/presets/regionPresets'
import { VENUE_PRESETS } from '../simulation/presets/venuePresets'
import { ConfigProvider } from '../app/store/configStore'
import { LocaleProvider } from '../i18n/locale'
import { RunConditionsPanel } from '../features/setup/RunConditionsPanel'
import { makeDefaultConfig } from '../features/setup/defaultConfig'
import { ResultsScreen } from '../features/results/ResultsScreen'
import { MonteCarloScreen } from '../features/monteCarlo/MonteCarloScreen'
import { MonteCarloProvider, makeInitialMcState } from '../features/monteCarlo/monteCarloStore'
import { NavigationProvider } from '../app/navigation'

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

/**
 * 日本語文字の範囲。ひらがな・カタカナ・漢字に加えて CJK 記号・句読点
 * （U+3000〜303F。「」・、。〜 等）も含める —— 約物だけの文字列が en 側へ
 * 漏れた場合を取りこぼさないため（P2-4 レビュー N7）。
 */
const JAPANESE = /[　-〿぀-ゟ゠-ヿ一-鿿]/

/** 日本語文字（ひらがな・カタカナ・漢字）を含むか */
function hasJapanese(text: string): boolean {
  return JAPANESE.test(text)
}

describe('i18n 辞書の整合性', () => {
  it('ja と en のキー構造が完全に一致する（欠落・余剰なし）', () => {
    const jaPaths = leafPaths(dictionaries.ja).sort()
    const enPaths = leafPaths(dictionaries.en).sort()
    expect(enPaths).toEqual(jaPaths)
  })

  it('en 辞書に日本語が残っていない（翻訳漏れ検出。型では防げないため値を検査）', () => {
    // 例外を足すときはここにパスを書く（About の著作権節を外したので現在は無し）
    const ALLOWED_JAPANESE_PATHS = new Set<string>()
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
    render(<App initialScreen="setup" />)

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
    const first = render(<App initialScreen="setup" />)
    fireEvent.click(screen.getByRole('button', { name: '日本語' }))
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('ja')

    first.unmount()
    render(<App initialScreen="setup" />)
    // ブラウザ言語は en のままだが、保存済み選択で日本語が復元される
    expect(screen.getByRole('heading', { level: 3, name: '実行条件' })).toBeInTheDocument()
  })

  it('トグルは現在の言語を aria-pressed で示す', () => {
    vi.stubGlobal('navigator', { language: 'ja-JP', languages: ['ja-JP'] })
    render(<App initialScreen="setup" />)
    expect(screen.getByRole('button', { name: '日本語' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('切替に応じて <html lang> が更新される', () => {
    vi.stubGlobal('navigator', { language: 'ja-JP', languages: ['ja-JP'] })
    render(<App initialScreen="setup" />)
    expect(document.documentElement.lang).toBe('ja')
    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    expect(document.documentElement.lang).toBe('en')
  })
})

// ---- 4. 台本の言語出し分け（A23） ---------------------------------------

describe('台本プリセットの言語出し分け（A23）', () => {
  it('同梱台本の言語は ja / en のみで、どちらの言語にも台本がある（P2-4）', () => {
    expect(SCRIPT_PRESETS.length).toBeGreaterThan(0)
    for (const preset of SCRIPT_PRESETS) {
      expect(['ja', 'en'], preset.id).toContain(scriptPresetLanguage(preset))
    }
    expect(scriptPresetsForLocale('ja').length).toBeGreaterThan(0)
    expect(scriptPresetsForLocale('en').length).toBeGreaterThan(0)
  })

  it('言語別の一覧が全体を漏れなく分割し、相手言語が混入しない', () => {
    const ja = scriptPresetsForLocale('ja')
    const en = scriptPresetsForLocale('en')
    expect(ja.length + en.length).toBe(SCRIPT_PRESETS.length)
    for (const preset of ja) expect(scriptPresetLanguage(preset)).toBe('ja')
    for (const preset of en) expect(scriptPresetLanguage(preset)).toBe('en')
  })

  it('en UI では英語台本のみが選択肢になり、「準備中」の案内は出ない（DV27 クローズ）', () => {
    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] })
    render(<App initialScreen="setup" />)
    const select = screen.getByRole('combobox', { name: 'Script preset' })
    const options = within(select).getAllByRole('option')
    expect(options).toHaveLength(scriptPresetsForLocale('en').length)
    // 選択肢に日本語が混入していないこと（値の中身の検査。型では防げない）
    for (const option of options) expect(option.textContent ?? '').not.toMatch(JAPANESE)
    expect(screen.queryByText(/no sample scripts for this language/i)).not.toBeInTheDocument()
  })

  it('ja UI では日本語台本のみが選択肢になる（退行なし）', () => {
    vi.stubGlobal('navigator', { language: 'ja-JP', languages: ['ja-JP'] })
    render(<App initialScreen="setup" />)
    const select = screen.getByRole('combobox', { name: '台本プリセット' })
    expect(within(select).getAllByRole('option')).toHaveLength(scriptPresetsForLocale('ja').length)
  })

  it('ja→en 切替後は「別言語の台本が読み込まれている」注記が出る（DV27 の残る仕様）', () => {
    vi.stubGlobal('navigator', { language: 'ja-JP', languages: ['ja-JP'] })
    render(<App initialScreen="setup" />)
    // ja のうちは注記なし（台本と表示言語が一致している）
    expect(screen.queryByText(/編集中の台本は別の言語のものです/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'English' }))
    // 台本は日本語のまま残る（編集内容を失わせない）ので、読込が必要な旨を明示する
    expect(screen.getByText(/The script currently loaded is in another language/)).toBeInTheDocument()
    // セレクタ自体は en の一覧に入れ替わっている
    const select = screen.getByRole('combobox', { name: 'Script preset' })
    expect(within(select).getAllByRole('option')).toHaveLength(scriptPresetsForLocale('en').length)
  })

  it('en UI の初期台本は英語台本で、日本語の台詞が編集欄に出ない（DV27）', () => {
    vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] })
    render(<App initialScreen="setup" />)
    const firstEnPreset = scriptPresetsForLocale('en')[0]
    expect(firstEnPreset).toBeDefined()
    if (firstEnPreset === undefined) return
    const title = screen.getByRole('textbox', { name: 'Script title' })
    expect(title).toHaveValue(firstEnPreset.script.title)
    expect((title as HTMLInputElement).value).not.toMatch(JAPANESE)
  })
})

// ---- 4b. 非 React 層（zod スキーマ）の追従 ------------------------------

describe('検証メッセージの言語追従（非 React 層）', () => {
  it('言語を切り替えると import エラーの文言も切り替わる', () => {
    vi.stubGlobal('navigator', { language: 'ja-JP', languages: ['ja-JP'] })
    render(<App initialScreen="setup" />)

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
    render(<App initialScreen="setup" />)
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

// ---- 4c. 観客・会場プリセットの表示名/説明の翻訳（P2-5、A23 適用範囲の見直し）----

function renderRunConditions(locale: Locale) {
  return render(
    <LocaleProvider initialLocale={locale} persist={false}>
      <ConfigProvider initialConfig={makeDefaultConfig(locale)}>
        <RunConditionsPanel />
      </ConfigProvider>
    </LocaleProvider>,
  )
}

describe('観客・会場プリセットの表示名/説明の翻訳（P2-5）', () => {
  it('全観客プリセット・全会場プリセットに ja/en 両方の辞書エントリがある', () => {
    // 件数は増えうる（国別プリセット追加等）。ここでは「登録簿の全件に辞書がある」ことを見る。
    expect(AUDIENCE_TYPE_PRESETS.length).toBeGreaterThanOrEqual(8)
    expect(VENUE_PRESETS).toHaveLength(6)
    for (const locale of LOCALES) {
      const t = dictionaries[locale]
      for (const preset of AUDIENCE_TYPE_PRESETS) {
        const entry = audiencePresetDisplay(t, preset.id)
        expect(entry.name, `${locale}/${preset.id}`).not.toBe(preset.id)
        expect(entry.description, `${locale}/${preset.id}`).not.toBe('')
      }
      for (const preset of VENUE_PRESETS) {
        const entry = venuePresetDisplay(t, preset.id)
        expect(entry.name, `${locale}/${preset.id}`).not.toBe(preset.id)
        expect(entry.description, `${locale}/${preset.id}`).not.toBe('')
      }
    }
  })

  it('辞書の観客/会場エントリ数が実プリセット数と一致する（手書きキー一覧の追随漏れ検出）', () => {
    for (const locale of LOCALES) {
      const t = dictionaries[locale]
      expect(Object.keys(t.presets.audience)).toHaveLength(AUDIENCE_TYPE_PRESETS.length)
      expect(Object.keys(t.presets.region)).toHaveLength(REGION_PRESETS.length)
      expect(Object.keys(t.presets.venue)).toHaveLength(VENUE_PRESETS.length)
    }
  })

  it('en の観客・会場プリセット名/説明（全件）に日本語が残っていない', () => {
    const leaked = [
      ...AUDIENCE_TYPE_PRESETS.flatMap((preset) => {
        const entry = audiencePresetDisplay(dictionaries.en, preset.id)
        return [
          { path: `presets.audience.${preset.id}.name`, value: entry.name },
          { path: `presets.audience.${preset.id}.description`, value: entry.description },
        ]
      }),
      ...REGION_PRESETS.flatMap((preset) => {
        const entry = regionPresetDisplay(dictionaries.en, preset.id)
        return [
          { path: `presets.region.${preset.id}.name`, value: entry.name },
          { path: `presets.region.${preset.id}.description`, value: entry.description },
        ]
      }),
      ...VENUE_PRESETS.flatMap((preset) => {
        const entry = venuePresetDisplay(dictionaries.en, preset.id)
        return [
          { path: `presets.venue.${preset.id}.name`, value: entry.name },
          { path: `presets.venue.${preset.id}.description`, value: entry.description },
        ]
      }),
    ].filter(({ value }) => hasJapanese(value))
    expect(leaked.map((l) => `${l.path}: ${l.value}`)).toEqual([])
  })

  it('ja 選択時は既定プリセット「一般劇場客」「大ホール」の名称・説明が退行しない', () => {
    renderRunConditions('ja')
    expect(screen.getByRole('option', { name: '一般劇場客' })).toBeInTheDocument()
    expect(screen.getByText('年齢・嗜好が広く分布する標準的な劇場客の仮定。他プリセットの比較基準。')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '大ホール' })).toBeInTheDocument()
    expect(
      screen.getByText(
        '定員300人の大箱。距離が遠く（intimacy 低）、局所の笑いが会場全体に届きにくい仮定。場の空気は中立。',
      ),
    ).toBeInTheDocument()
  })

  it('en 選択時は既定プリセットが英語の名称・説明で表示され、日本語が混入しない', () => {
    renderRunConditions('en')
    expect(screen.getByRole('option', { name: 'General theatergoers' })).toBeInTheDocument()
    expect(
      screen.getByText(
        'A broad mix of ages and tastes — the standard theater crowd. Used as the baseline the other presets are compared against.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Large hall' })).toBeInTheDocument()
    expect(screen.queryByText('一般劇場客')).not.toBeInTheDocument()
    expect(screen.queryByText('大ホール')).not.toBeInTheDocument()
    expect(screen.queryByText(/[　-〿぀-ゟ゠-ヿ一-鿿]/)).not.toBeInTheDocument()
  })

  it('en 選択時、観客・会場プリセットの選択肢がすべて英語（日本語の混入なし）', () => {
    renderRunConditions('en')
    const audience = screen.getByRole('combobox', { name: /Audience type/ })
    const venue = screen.getByRole('combobox', { name: /Venue preset/ })
    for (const option of [
      ...within(audience).getAllByRole('option'),
      ...within(venue).getAllByRole('option'),
    ]) {
      expect(option.textContent ?? '', option.textContent ?? '').not.toMatch(JAPANESE)
    }
  })

  // Setup 以外の画面も同じ辞書を経由することの回帰テスト（レビュー指摘: RunHeader.tsx /
  // monteCarloRun.ts の summarizeCondition が preset.name を直接読んでいて漏れていた）

  // DV25 段階 1 で再生モデルの構築が非同期になったため、到着を待ってから検証する
  it('Results 画面のヘッダも en では英語のプリセット名で表示される', async () => {
    render(
      <LocaleProvider initialLocale="en" persist={false}>
        <ConfigProvider initialConfig={makeDefaultConfig('en')}>
          <ResultsScreen />
        </ConfigProvider>
      </LocaleProvider>,
    )
    expect(await screen.findByText(/General theatergoers/)).toBeInTheDocument()
    expect(screen.getByText('Large hall')).toBeInTheDocument()
    expect(screen.queryByText('一般劇場客')).not.toBeInTheDocument()
    expect(screen.queryByText('大ホール')).not.toBeInTheDocument()
  })

  it('Monte Carlo 画面のサマリ行も en では英語のプリセット名で表示される', () => {
    render(
      <LocaleProvider initialLocale="en" persist={false}>
        <ConfigProvider initialConfig={makeDefaultConfig('en')}>
          <MonteCarloProvider initialState={makeInitialMcState()}>
            <NavigationProvider navigate={() => {}}>
              <MonteCarloScreen />
            </NavigationProvider>
          </MonteCarloProvider>
        </ConfigProvider>
      </LocaleProvider>,
    )
    // 「B: 現在の設定」のサマリ行は A/B モードで、run を実行しなくても現在の条件から
    // 即座に描画される（MonteCarloScreen.tsx の live summary）
    fireEvent.click(screen.getByRole('button', { name: 'A/B comparison' }))
    expect(screen.getByText(/General theatergoers/)).toBeInTheDocument()
    expect(screen.getByText(/Large hall/)).toBeInTheDocument()
    expect(screen.queryByText(/一般劇場客/)).not.toBeInTheDocument()
    expect(screen.queryByText(/大ホール/)).not.toBeInTheDocument()
  })
})

// ---- 5. 全ロケールでの描画健全性 ----------------------------------------

describe('全ロケールでの描画', () => {
  it.each(LOCALES)('%s でアプリが破綻せず主要タブが描画できる', async (locale: Locale) => {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale)
    render(<App initialScreen="setup" />)
    for (const tab of ['Setup', 'Simulation', 'Results', 'Monte Carlo', 'About']) {
      expect(screen.getByRole('button', { name: tab })).toBeInTheDocument()
    }
    // About まで開いて長文（限界・プライバシー等）が描画できることを確認
    // DV31: About は React.lazy なのでチャンク解決を待つ
    fireEvent.click(screen.getByRole('button', { name: 'About' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'About' })).toBeInTheDocument()
    expect(screen.getByText(dictionaries[locale].about.modelLimits[0] as string)).toBeInTheDocument()
  })
})
