import { useState, type ComponentType, type ReactElement } from 'react'
import { AppFooter } from '../components/AppFooter'
import { TabNav } from '../components/TabNav'
import { AboutScreen } from '../features/about/AboutScreen'
import { MonteCarloScreen } from '../features/monteCarlo/MonteCarloScreen'
import { ResultsScreen } from '../features/results/ResultsScreen'
import { SetupScreen } from '../features/setup/SetupScreen'
import { SimulationScreen } from '../features/simulation/SimulationScreen'
import { ConfigProvider } from './store/configStore'
import { NavigationProvider } from './navigation'
import { MonteCarloProvider } from '../features/monteCarlo/monteCarloStore'
import { SCREEN_TABS, type ScreenId } from './screens'

const SCREEN_COMPONENTS: Record<ScreenId, ComponentType> = {
  setup: SetupScreen,
  simulation: SimulationScreen,
  results: ResultsScreen,
  monteCarlo: MonteCarloScreen,
  about: AboutScreen,
}

export default function App(): ReactElement {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('setup')
  const ActiveScreen = SCREEN_COMPONENTS[activeScreen]

  return (
    <ConfigProvider>
      <MonteCarloProvider>
        <NavigationProvider navigate={setActiveScreen}>
          <div className="app">
            <header className="app-header">
              <div>
                <h1 className="app-title">Comedy Audience Simulator</h1>
                <p className="app-subtitle">Hypothesis-driven audience reaction simulation</p>
              </div>
              <span className="app-status-badge">MVP implementation in progress</span>
            </header>
            <TabNav tabs={SCREEN_TABS} activeScreen={activeScreen} onSelect={setActiveScreen} />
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
