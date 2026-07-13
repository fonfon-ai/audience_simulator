/**
 * Monte Carlo 画面の永続状態ストア（docs/ui_design.md §4）。
 *
 * App は「アクティブな 1 画面のみ」を描画するため（他画面はアンマウント）、Monte Carlo の
 * 状態をコンポーネントの useState に置くとタブ切り替えで失われる。特に **A/B 比較は「A を凍結
 * → Setup 画面で条件を変更して B を定義 → 戻って比較」** というタブをまたぐフローのため、
 * 凍結条件 A・直近の実行結果・入力値（実行回数 / base seed）は Provider 側で保持する必要がある。
 * この保持がないと「結果表示後に条件が変わると『現在の条件と異なる結果です』」のバナー
 * （ui_design §4）も、別画面で編集して戻ったときに機能しない。
 *
 * 本ストアは MC の集計結果・凍結条件・入力値のみを持ち、シミュレーション本体は monteCarloRun
 * （S8 の runMonteCarlo / compareConditions を進捗・中断つきで再構成）が担う。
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
  ConditionComparison,
  MonteCarloResult,
  RunCondition,
} from '../../simulation/monteCarlo'
import type { ConditionSummary } from './monteCarloRun'

export type McMode = 'single' | 'ab'

/** 単一条件の実行結果（分布表示用）と、そのとき凍結した条件の指紋 */
export interface McSingle {
  result: MonteCarloResult
  conditionDigest: string
  summary: ConditionSummary
  /** 実際に完了した run 数（中断時は requestedRuns 未満） */
  runs: number
  /** 実行開始時に要求した run 数（中断判定・条件変更バナー用） */
  requestedRuns: number
  aborted: boolean
  baseSeed: number
}

/** 凍結条件 A（A/B 比較用） */
export interface McFrozenA {
  condition: RunCondition
  digest: string
  summary: ConditionSummary
}

/** A/B 比較結果と、実行時の A/B 指紋 */
export interface McComparisonState {
  comparison: ConditionComparison
  aDigest: string
  bDigest: string
  aSummary: ConditionSummary
  bSummary: ConditionSummary
  /** 実際に完了した run 数 */
  runs: number
  /** 要求した run 数（中断判定用） */
  requestedRuns: number
  aborted: boolean
  baseSeed: number
}

export interface McState {
  mode: McMode
  runsInput: number
  baseSeedInput: number
  single: McSingle | null
  frozenA: McFrozenA | null
  comparison: McComparisonState | null
}

export const MC_MAX_RUNS = 200
export const MC_MIN_RUNS = 1
const DEFAULT_RUNS = 30
const DEFAULT_BASE_SEED = 12345

/**
 * 実行回数を [1, 200] の整数に丸める（UI で上限 200 を強制。ui_design §4 / assumptions A4）。
 * NaN は下限にフォールバック。±Infinity は clamp で自然に上限 / 下限へ落ちる。
 */
export function clampRuns(value: number): number {
  if (Number.isNaN(value)) return MC_MIN_RUNS
  return Math.min(MC_MAX_RUNS, Math.max(MC_MIN_RUNS, Math.round(value)))
}

export type McAction =
  | { type: 'setMode'; mode: McMode }
  | { type: 'setRuns'; runs: number }
  | { type: 'setBaseSeed'; baseSeed: number }
  | { type: 'setSingle'; single: McSingle }
  | { type: 'clearSingle' }
  | { type: 'freezeA'; frozenA: McFrozenA }
  | { type: 'clearA' }
  | { type: 'setComparison'; comparison: McComparisonState }
  | { type: 'clearComparison' }

export function makeInitialMcState(): McState {
  return {
    mode: 'single',
    runsInput: DEFAULT_RUNS,
    baseSeedInput: DEFAULT_BASE_SEED,
    single: null,
    frozenA: null,
    comparison: null,
  }
}

export function mcReducer(state: McState, action: McAction): McState {
  switch (action.type) {
    case 'setMode':
      return { ...state, mode: action.mode }
    case 'setRuns':
      return { ...state, runsInput: clampRuns(action.runs) }
    case 'setBaseSeed':
      return { ...state, baseSeedInput: Math.trunc(action.baseSeed) || 0 }
    case 'setSingle':
      return { ...state, single: action.single }
    case 'clearSingle':
      return { ...state, single: null }
    case 'freezeA':
      // A を（再）凍結したら既存の比較結果は無効化する（clearA と対称）。これがないと、比較表示後に
      // A を現在条件へ再凍結したとき、A パネル（新 A）と比較表（旧 A の aSummary）が食い違ったまま
      // stale バナーも出ない不整合が残る（S12 レビュー #1/#6）。比較は frozenA と必ず一致させる。
      return { ...state, frozenA: action.frozenA, comparison: null }
    case 'clearA':
      return { ...state, frozenA: null, comparison: null }
    case 'setComparison':
      return { ...state, comparison: action.comparison }
    case 'clearComparison':
      return { ...state, comparison: null }
    default:
      return state
  }
}

const McStateContext = createContext<McState | null>(null)
const McDispatchContext = createContext<Dispatch<McAction> | null>(null)

export function MonteCarloProvider({
  children,
  initialState,
}: {
  children: ReactNode
  initialState?: McState
}): ReactElement {
  const [state, dispatch] = useReducer(mcReducer, undefined, () => initialState ?? makeInitialMcState())
  const value = useMemo(() => state, [state])
  return (
    <McStateContext.Provider value={value}>
      <McDispatchContext.Provider value={dispatch}>{children}</McDispatchContext.Provider>
    </McStateContext.Provider>
  )
}

export function useMcState(): McState {
  const ctx = useContext(McStateContext)
  if (ctx === null) throw new Error('useMcState は MonteCarloProvider の内側で使用してください')
  return ctx
}

export function useMcDispatch(): Dispatch<McAction> {
  const ctx = useContext(McDispatchContext)
  if (ctx === null) throw new Error('useMcDispatch は MonteCarloProvider の内側で使用してください')
  return ctx
}
