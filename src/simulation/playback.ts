/**
 * Simulation 画面（S10）の再生モデル（docs/ui_design.md §2）。
 *
 * 方針: シミュレーションは一度だけ実行し（runSimulationInternal）、その結果（reactions /
 * timeline / eventMetrics）と生成 agents（座席・traits）から、tick 単位で「そのとき鳴っている
 * 笑い」を**再構成して再生**する。UI 層は式を持たず、本モジュールが engine と同じ laughSchedule
 * （線形減衰）を再利用して per-agent 強度を復元する（sim/UI 分離・engine は合成のみの原則）。
 *
 * 再現性: 同一 config なら常に同じモデル。再生カーソルの前後で単発結果を書き換えない。
 */
import { defaultCoefficients, type ModelCoefficients } from './models/coefficients'
import type {
  AudienceReaction,
  Performer,
  ScriptEvent,
  SeatPosition,
  SimulationConfig,
  SimulationResult,
  TimelinePoint,
} from './models/types'
import { findAudiencePreset } from './presets/audiencePresets'
import { findVenuePreset } from './presets/venuePresets'
import { aggregateLaughs, type LaughSchedule } from './engine/laughSchedule'
import { runSimulationInternal } from './runSimulation'

/** インスペクタ表示用の traits 要約（不変） */
export interface PlaybackAgentTraits {
  ageBand: string
  gender: string
  comedyExposure: number
  noveltySeeking: number
  empathy: number
  conformity: number
  expressiveness: number
  inhibition: number
  offenseSensitivity: number
  fatigueSensitivity: number
  attentionStability: number
}

/**
 * インスペクタの「state 各値のバー」用の最終状態（公演終了時点、docs/ui_design.md §2）。
 * engine は per-tick の per-agent 状態を保持しないため、再生カーソル追従ではなく
 * runEngine 完了後の最終状態を表示する（DV 記録）。scalar 状態のみ抽出。
 */
export interface PlaybackAgentState {
  attention: number
  fatigue: number
  mood: number
  tension: number
  engagement: number
  expectation: number
  comprehensionLoad: number
  laughterReadiness: number
}

export interface PlaybackAgent {
  id: string
  index: number
  seat: SeatPosition
  traits: PlaybackAgentTraits
  /** 公演終了時点の状態（最終状態） */
  finalState: PlaybackAgentState
}

export interface PlaybackModel {
  audienceSize: number
  durationSeconds: number
  tickSeconds: number
  /** 0..totalTicks（含む）。totalTicks = round(durationSeconds / tickSeconds） */
  totalTicks: number
  events: ScriptEvent[]
  performers: Performer[]
  agents: PlaybackAgent[]
  reactions: AudienceReaction[]
  timeline: TimelinePoint[]
  result: SimulationResult
  /** agentId -> index（0..size-1） */
  indexById: Map<string, number>
  /** eventId -> (agentId -> reaction) */
  reactionsByEvent: Map<string, Map<string, AudienceReaction>>
  /** 再構成した笑いスケジュール（seat grid の per-agent 強度評価用） */
  schedules: LaughSchedule[]
}

/** 反応の 4 区別（+ 補助分類）。docs/simulation_model.md §4 / product_spec F9 */
export type ReactionClass =
  | 'spontaneousLaugh' // 自発的に笑った
  | 'contagionLaugh' // つられ笑い（社会項の寄与が大）
  | 'notUnderstood' // 理解できない
  | 'understoodNotAmused' // 理解したが面白くない
  | 'suppressed' // 面白いが声に出さない
  | 'notAttending' // 注意が向いていない
  | 'notPerceived' // 聞き取れなかった
  | 'offended' // 不快が上回った
  | 'fatigued' // 疲労・飽和
  | 'none'

/**
 * つられ笑い判定閾値（社会項の寄与割合）。厳密不等号 `> 0.5`。
 * docs/simulation_model.md §4 の定義および eventMetrics.socialContagionShare（> 0.5）と一致させる。
 */
const CONTAGION_THRESHOLD = 0.5

export function classifyReaction(reaction: AudienceReaction): ReactionClass {
  if (reaction.laughed) {
    return reaction.socialContagionContribution > CONTAGION_THRESHOLD
      ? 'contagionLaugh'
      : 'spontaneousLaugh'
  }
  switch (reaction.noLaughReason) {
    case 'notUnderstood':
      return 'notUnderstood'
    case 'understoodNotAmused':
      return 'understoodNotAmused'
    case 'suppressed':
      return 'suppressed'
    case 'notAttending':
      return 'notAttending'
    case 'notPerceived':
      return 'notPerceived'
    case 'offended':
      return 'offended'
    case 'fatigued':
      return 'fatigued'
    default:
      return 'none'
  }
}

/**
 * config を解決して係数にする（coefficientsOverride をトップレベル浅マージ）。
 * Monte Carlo（S12）でも同一解決を使うため export する。
 */
export function resolveCoefficients(config: SimulationConfig): ModelCoefficients {
  // coefficientsOverride は Partial<ModelCoefficients>（トップレベル各グループ任意・グループ内は完全指定）。
  // 既定は空（A17）。存在する場合のみトップレベルを浅くマージする。
  if (config.coefficientsOverride === undefined) return defaultCoefficients
  return { ...defaultCoefficients, ...config.coefficientsOverride }
}

export interface BuildPlaybackResult {
  ok: boolean
  model?: PlaybackModel
  error?: string
}

/** SimulationConfig から再生モデルを構築する（プリセット解決 + シミュレーション実行）。 */
export function buildPlaybackModelFromConfig(config: SimulationConfig): BuildPlaybackResult {
  const audiencePreset = findAudiencePreset(config.audienceSpec.presetId)
  if (audiencePreset === undefined) {
    return { ok: false, error: `未知の観客プリセット: ${config.audienceSpec.presetId}` }
  }
  const venuePreset = findVenuePreset(config.venuePresetId)
  if (venuePreset === undefined) {
    return { ok: false, error: `未知の会場プリセット: ${config.venuePresetId}` }
  }
  try {
    const model = buildPlaybackModel({
      seed: config.seed,
      script: config.script,
      audiencePreset,
      audienceSize: config.audienceSpec.size,
      venuePreset,
      coeff: resolveCoefficients(config),
      tickSeconds: config.tickSeconds,
    })
    return { ok: true, model }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export interface BuildPlaybackInput {
  seed: number
  script: SimulationConfig['script']
  audiencePreset: NonNullable<ReturnType<typeof findAudiencePreset>>
  audienceSize: number
  venuePreset: NonNullable<ReturnType<typeof findVenuePreset>>
  coeff: ModelCoefficients
  tickSeconds: number
}

export function buildPlaybackModel(input: BuildPlaybackInput): PlaybackModel {
  const { result, agents } = runSimulationInternal(input)
  const { script } = input

  const playbackAgents: PlaybackAgent[] = agents.map((agent, index) => ({
    id: agent.id,
    index,
    seat: agent.seat,
    traits: {
      ageBand: agent.traits.ageBand,
      gender: agent.traits.gender,
      comedyExposure: agent.traits.comedyExposure,
      noveltySeeking: agent.traits.noveltySeeking,
      empathy: agent.traits.empathy,
      conformity: agent.traits.conformity,
      expressiveness: agent.traits.expressiveness,
      inhibition: agent.traits.inhibition,
      offenseSensitivity: agent.traits.offenseSensitivity,
      fatigueSensitivity: agent.traits.fatigueSensitivity,
      attentionStability: agent.traits.attentionStability,
    },
    finalState: {
      attention: agent.state.attention,
      fatigue: agent.state.fatigue,
      mood: agent.state.mood,
      tension: agent.state.tension,
      engagement: agent.state.engagement,
      expectation: agent.state.expectation,
      comprehensionLoad: agent.state.comprehensionLoad,
      laughterReadiness: agent.state.laughterReadiness,
    },
  }))

  const indexById = new Map<string, number>(playbackAgents.map((a) => [a.id, a.index]))

  const reactionsByEvent = new Map<string, Map<string, AudienceReaction>>()
  for (const reaction of result.reactions) {
    let byAgent = reactionsByEvent.get(reaction.eventId)
    if (byAgent === undefined) {
      byAgent = new Map<string, AudienceReaction>()
      reactionsByEvent.set(reaction.eventId, byAgent)
    }
    byAgent.set(reaction.agentId, reaction)
  }

  const eventById = new Map(script.events.map((e) => [e.id, e]))
  const schedules: LaughSchedule[] = []
  for (const reaction of result.reactions) {
    if (!reaction.laughed || reaction.laughIntensity <= 0 || reaction.laughDuration <= 0) continue
    const event = eventById.get(reaction.eventId)
    const agentIndex = indexById.get(reaction.agentId)
    if (event === undefined || agentIndex === undefined) continue
    schedules.push({
      agentIndex,
      start: event.startTime + reaction.reactionDelay,
      duration: reaction.laughDuration,
      intensity: reaction.laughIntensity,
    })
  }

  return {
    audienceSize: input.audienceSize,
    durationSeconds: script.durationSeconds,
    tickSeconds: input.tickSeconds,
    totalTicks: Math.max(0, Math.round(script.durationSeconds / input.tickSeconds)),
    events: script.events,
    performers: script.performers,
    agents: playbackAgents,
    reactions: result.reactions,
    timeline: result.timeline,
    result,
    indexById,
    reactionsByEvent,
    schedules,
  }
}

export interface PlaybackFrame {
  tick: number
  time: number
  /** agent index -> 現在の表出強度（0..1） */
  agentIntensity: number[]
  /** 時刻 time 時点で最後に開始したイベント（無ければ null） */
  currentEvent: ScriptEvent | null
  room: {
    laughterLevel: number
    warmth: number
    attention: number
    tension: number
    fatigue: number
  }
}

/** time（秒）時点で最後に開始したイベントを返す（stage 帯の「現在の発話」用）。 */
export function currentEventAt(events: readonly ScriptEvent[], time: number): ScriptEvent | null {
  let current: ScriptEvent | null = null
  for (const event of events) {
    if (event.startTime <= time) {
      if (current === null || event.startTime > current.startTime) current = event
    }
  }
  return current
}

/** tick 時点の表示フレームを再構成する。 */
export function frameAt(model: PlaybackModel, tick: number): PlaybackFrame {
  const clamped = Math.max(0, Math.min(tick, model.totalTicks))
  const time = clamped * model.tickSeconds
  const laughs = aggregateLaughs(model.schedules, time, model.audienceSize)
  const point = model.timeline[Math.min(clamped, model.timeline.length - 1)]
  return {
    tick: clamped,
    time,
    agentIntensity: laughs.agentIntensity,
    currentEvent: currentEventAt(model.events, time),
    room: {
      laughterLevel: point?.roomLaughterLevel ?? 0,
      warmth: point?.roomWarmth ?? 0,
      attention: point?.collectiveAttention ?? 0,
      tension: point?.collectiveTension ?? 0,
      fatigue: point?.roomFatigue ?? 0,
    },
  }
}

/** 指定イベントに対する agent の反応を引く（無ければ undefined）。 */
export function reactionFor(
  model: PlaybackModel,
  eventId: string,
  agentId: string,
): AudienceReaction | undefined {
  return model.reactionsByEvent.get(eventId)?.get(agentId)
}
