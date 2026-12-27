import { lazy, Suspense, useEffect, useState, type ComponentType, type ReactElement } from 'react'
import { AppFooter } from '../components/AppFooter'
import { LanguageToggle } from '../components/LanguageToggle'
import { TabNav } from '../components/TabNav'
import { SetupScreen } from '../features/setup/SetupScreen'
import { SimulationScreen } from '../features/simulation/SimulationScreen'
import { ConfigProvider } from './store/configStore'
import { NavigationProvider } from './navigation'
import { MonteCarloProvider } from '../features/monteCarlo/monteCarloStore'
import { LocaleProvider, useLocale, useT } from '../i18n/locale'
import { SCREEN_IDS, type ScreenId } from './screens'

/**
 * 開いたときの Simulation と、よく使う Setup を eager に持ち、残り 3 画面は遅延読み込みにする（DV31）。
 * 開いたときの画面は Simulation（`INITIAL_SCREEN`）。最初の表示で読み込み中の表示が出ないように eager にした。
 *
 * 画面は常に 1 つしかマウントされないため（下の `<ActiveScreen />`）、初回に 5 画面ぶんの
 * コードを読む必要がない。実測でエントリチャンクから約 52 KiB（gzip 約 12 KiB）が外れる。
 *
 * 各画面は名前付き export なので、`lazy` が要求する `default` へ詰め替える。
 */
const SCREEN_COMPONENTS: Record<ScreenId, ComponentType> = {
  setup: SetupScreen,
  simulation: SimulationScreen,
  results: lazy(() =>
    import('../features/results/ResultsScreen').then((m) => ({ default: m.ResultsScreen })),
  ),
  monteCarlo: lazy(() =>
    import('../features/monteCarlo/MonteCarloScreen').then((m) => ({ default: m.MonteCarloScreen })),
  ),
  about: lazy(() => import('../features/about/AboutScreen').then((m) => ({ default: m.AboutScreen }))),
}

/** 開いたときの画面 */
export const INITIAL_SCREEN: ScreenId = 'simulation'

function AppShell({ initialScreen }: { initialScreen: ScreenId }): ReactElement {
  const t = useT()
  const locale = useLocale()
  const [activeScreen, setActiveScreen] = useState<ScreenId>(initialScreen)
  const ActiveScreen = SCREEN_COMPONENTS[activeScreen]

  // 表示言語に合わせて <html lang> を更新する（スクリーンリーダーの読み上げ言語・
  // ブラウザの翻訳提案が正しく働くように。index.html は既定の lang="ja" で出力される）
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  return (
    <ConfigProvider>
      <MonteCarloProvider>
        <NavigationProvider navigate={setActiveScreen}>
          <div className="app">
            <header className="app-header">
              <div>
                <h1 className="app-title">{t.common.appTitle}</h1>
                <p className="app-subtitle">{t.common.appSubtitle}</p>
              </div>
              <div className="app-header-actions">
                <LanguageToggle />
                <span className="app-status-badge">{t.common.appStatusBadge}</span>
              </div>
            </header>
            <TabNav tabs={SCREEN_IDS} activeScreen={activeScreen} onSelect={setActiveScreen} />
            <main className="app-main">
              {/*
                遅延読み込み中の待機表示。既存の「計算中」表示（rs.computing /
                ss.preparing）と同じ体裁にして、タブ切替時の見え方を揃える。
                チャンク読込は計算とは別フェーズなので文言は専用のものを使う。
              */}
              <Suspense fallback={<p className="field-hint">{t.common.screenLoading}</p>}>
                <ActiveScreen />
              </Suspense>
            </main>
            <AppFooter />
          </div>
        </NavigationProvider>
      </MonteCarloProvider>
    </ConfigProvider>
  )
}

/** `initialScreen` はテスト用（既定は `INITIAL_SCREEN`） */
export default function App({ initialScreen = INITIAL_SCREEN }: { initialScreen?: ScreenId } = {}): ReactElement {
  return (
    <LocaleProvider>
      <AppShell initialScreen={initialScreen} />
    </LocaleProvider>
  )
}
