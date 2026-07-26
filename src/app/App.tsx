import { useEffect, useState, type ComponentType, type ReactElement } from 'react'
import { AppFooter } from '../components/AppFooter'
import { LanguageToggle } from '../components/LanguageToggle'
import { TabNav } from '../components/TabNav'
import { AboutScreen } from '../features/about/AboutScreen'
import { MonteCarloScreen } from '../features/monteCarlo/MonteCarloScreen'
import { ResultsScreen } from '../features/results/ResultsScreen'
import { SetupScreen } from '../features/setup/SetupScreen'
import { SimulationScreen } from '../features/simulation/SimulationScreen'
import { ConfigProvider } from './store/configStore'
import { NavigationProvider } from './navigation'
import { MonteCarloProvider } from '../features/monteCarlo/monteCarloStore'
import { LocaleProvider, useLocale, useT } from '../i18n/locale'
import { SCREEN_IDS, type ScreenId } from './screens'

const SCREEN_COMPONENTS: Record<ScreenId, ComponentType> = {
  setup: SetupScreen,
  simulation: SimulationScreen,
  results: ResultsScreen,
  monteCarlo: MonteCarloScreen,
  about: AboutScreen,
}

function AppShell(): ReactElement {
  const t = useT()
  const locale = useLocale()
  const [activeScreen, setActiveScreen] = useState<ScreenId>('setup')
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
              <ActiveScreen />
            </main>
            <AppFooter />
          </div>
        </NavigationProvider>
      </MonteCarloProvider>
    </ConfigProvider>
  )
}

export default function App(): ReactElement {
  return (
    <LocaleProvider>
      <AppShell />
    </LocaleProvider>
  )
}
