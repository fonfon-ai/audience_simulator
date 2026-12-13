/**
 * アプリ全体で共有する SimulationConfig ドラフトのストア（docs/ui_design.md §0 / §6）。
 * useReducer + Context（外部ライブラリなし）。画面遷移しても config を保持する。
 * S9 では Setup 画面が編集する。S10 以降で実行状態を同じ Provider 配下に足せる。
 *
 * UI 層は sim 内部を mutate しない。プリセット由来のオブジェクトは載せる際に deep clone 済み。
 */
import {
  createContext,
  useContext,
  useMemo,
  useReducer,
  type Dispatch,
  type ReactElement,
  type ReactNode,
} from 'react'
import type {
  ComedyFormat,
  ScriptEvent,
  SimulationConfig,
} from '../../simulation/models/types'
import { withAudienceModel, withCrowdRound, type AudienceModelChoice } from '../../simulation/crowd/audienceModel'
import type { M1Round } from '../../simulation/models/coefficientsM1'
import { findScriptPreset } from '../../simulation/presets/scriptPresets'
import { makeBlankEvent, makeDefaultConfig } from '../../features/setup/defaultConfig'

const MIN_AUDIENCE = 0
const MAX_AUDIENCE = 300

export interface ConfigState {
  config: SimulationConfig
}

export type ConfigAction =
  | { type: 'setSeed'; seed: number }
  | { type: 'randomizeSeed'; seed: number }
  | { type: 'setTitle'; title: string }
  | { type: 'setFormat'; format: ComedyFormat }
  | { type: 'setDurationSeconds'; durationSeconds: number }
  | { type: 'setAudienceTypePreset'; presetId: string }
  | { type: 'setAudienceRegionPreset'; presetId: string | null }
  | { type: 'setAudienceSize'; size: number }
  | { type: 'setVenuePreset'; presetId: string }
  | { type: 'loadScriptPreset'; presetId: string }
  | { type: 'addEvent' }
  | { type: 'duplicateEvent'; id: string }
  | { type: 'deleteEvent'; id: string }
  | { type: 'updateEvent'; id: string; patch: Partial<ScriptEvent> }
  | { type: 'sortEventsByTime' }
  | { type: 'replaceConfig'; config: SimulationConfig }
  /** 観客モデル（従来の 8 段階 / 群衆エンジンの入力の型。1.0.0、DV46） */
  | { type: 'setAudienceModel'; choice: AudienceModelChoice }
  | { type: 'setCrowdRound'; round: M1Round }

function clampSize(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(MAX_AUDIENCE, Math.max(MIN_AUDIENCE, Math.round(value)))
}

function withScript(state: ConfigState, events: ScriptEvent[]): ConfigState {
  return { config: { ...state.config, script: { ...state.config.script, events } } }
}

/**
 * events を差し替え、必要なら durationSeconds を末尾イベント終了時刻まで自動延長する
 * （add / duplicate 用）。満尺の台本にイベントを足しても整合性ルール 3 で即エラーに
 * ならないようにする。既存の durationSeconds は縮めない。
 */
function withScriptFitted(state: ConfigState, events: ScriptEvent[]): ConfigState {
  const maxEnd = events.reduce((max, e) => Math.max(max, e.startTime + e.duration), 0)
  const durationSeconds = Math.max(state.config.script.durationSeconds, maxEnd)
  return { config: { ...state.config, script: { ...state.config.script, events, durationSeconds } } }
}

export function configReducer(state: ConfigState, action: ConfigAction): ConfigState {
  const { config } = state
  const { script } = config
  switch (action.type) {
    case 'setSeed':
    case 'randomizeSeed':
      return { config: { ...config, seed: Math.trunc(action.seed) || 0 } }
    case 'setTitle':
      return { config: { ...config, script: { ...script, title: action.title } } }
    case 'setFormat':
      return { config: { ...config, script: { ...script, format: action.format } } }
    case 'setDurationSeconds':
      return {
        config: {
          ...config,
          script: { ...script, durationSeconds: Math.max(0, action.durationSeconds) },
        },
      }
    case 'setAudienceTypePreset':
      return {
        config: { ...config, audienceSpec: { ...config.audienceSpec, typePresetId: action.presetId } },
      }
    case 'setAudienceRegionPreset':
      return {
        config: { ...config, audienceSpec: { ...config.audienceSpec, regionPresetId: action.presetId } },
      }
    case 'setAudienceSize':
      return {
        config: { ...config, audienceSpec: { ...config.audienceSpec, size: clampSize(action.size) } },
      }
    case 'setVenuePreset':
      return { config: { ...config, venuePresetId: action.presetId } }
    case 'loadScriptPreset': {
      const preset = findScriptPreset(action.presetId)
      if (preset === undefined) return state
      return { config: { ...config, script: structuredClone(preset.script) } }
    }
    case 'addEvent': {
      const performerId = script.performers[0]?.id ?? null
      return withScriptFitted(state, [...script.events, makeBlankEvent(script.events, performerId)])
    }
    case 'duplicateEvent': {
      const source = script.events.find((e) => e.id === action.id)
      if (source === undefined) return state
      const copy = structuredClone(source)
      copy.id = makeBlankEvent(script.events, null).id
      copy.startTime = source.startTime + source.duration
      const index = script.events.findIndex((e) => e.id === action.id)
      const events = [...script.events]
      events.splice(index + 1, 0, copy)
      return withScriptFitted(state, events)
    }
    case 'deleteEvent':
      return withScript(
        state,
        script.events.filter((e) => e.id !== action.id),
      )
    case 'updateEvent':
      return withScript(
        state,
        script.events.map((e) => (e.id === action.id ? { ...e, ...action.patch } : e)),
      )
    case 'sortEventsByTime':
      return withScript(
        state,
        [...script.events].sort((a, b) => a.startTime - b.startTime || a.id.localeCompare(b.id)),
      )
    case 'replaceConfig':
      return { config: action.config }
    case 'setAudienceModel': {
      const coefficientsOverride = withAudienceModel(config.coefficientsOverride, action.choice)
      const next: SimulationConfig = { ...config }
      if (coefficientsOverride === undefined) delete next.coefficientsOverride
      else next.coefficientsOverride = coefficientsOverride
      return { config: next }
    }
    case 'setCrowdRound': {
      const coefficientsOverride = withCrowdRound(config.coefficientsOverride, action.round)
      if (coefficientsOverride === config.coefficientsOverride) return state
      return { config: { ...config, coefficientsOverride } }
    }
    default:
      return state
  }
}

const ConfigStateContext = createContext<ConfigState | null>(null)
const ConfigDispatchContext = createContext<Dispatch<ConfigAction> | null>(null)

export function ConfigProvider({
  children,
  initialConfig,
}: {
  children: ReactNode
  initialConfig?: SimulationConfig
}): ReactElement {
  const [state, dispatch] = useReducer(configReducer, undefined, () => ({
    config: initialConfig ?? makeDefaultConfig(),
  }))
  const stateValue = useMemo(() => state, [state])
  return (
    <ConfigStateContext.Provider value={stateValue}>
      <ConfigDispatchContext.Provider value={dispatch}>{children}</ConfigDispatchContext.Provider>
    </ConfigStateContext.Provider>
  )
}

export function useConfigState(): ConfigState {
  const ctx = useContext(ConfigStateContext)
  if (ctx === null) throw new Error('useConfigState は ConfigProvider の内側で使用してください')
  return ctx
}

export function useConfigDispatch(): Dispatch<ConfigAction> {
  const ctx = useContext(ConfigDispatchContext)
  if (ctx === null) throw new Error('useConfigDispatch は ConfigProvider の内側で使用してください')
  return ctx
}
