/** pipeline テスト用の共有フィクスチャ（テスト専用。プリセットとは独立） */
import { INITIAL_AUDIENCE_STATE, INITIAL_VENUE_STATE } from '../../simulation/generate/initialState'
import type {
  AudienceAgent,
  AudienceState,
  AudienceTraits,
  Delivery,
  FeatureVector,
  ScriptEvent,
  VenueState,
} from '../../simulation/models/types'

export function makeTraits(overrides: Partial<AudienceTraits> = {}): AudienceTraits {
  return {
    ageBand: '30s',
    gender: 'unspecified',
    comedyExposure: 0.5,
    performerFamiliarity: {},
    genrePreferences: { manzai: 0.5, conte: 0.5, pin: 0.5, rakugo: 0.5, other: 0.5 },
    humorPreferences: {
      incongruity: 0.5,
      wordplay: 0.5,
      relatability: 0.5,
      absurdity: 0.5,
      aggression: 0.5,
      embarrassment: 0.5,
      physicality: 0.5,
      novelty: 0.5,
    },
    knowledgeProfile: { general: 0.5, subculture: 0.5, wordSense: 0.5 },
    comprehensionSpeed: 0.5,
    noveltySeeking: 0.5,
    empathy: 0.5,
    conformity: 0.5,
    expressiveness: 0.5,
    inhibition: 0.5,
    offenseSensitivity: 0.5,
    fatigueSensitivity: 0.5,
    attentionStability: 0.5,
    ...overrides,
  }
}

export function makeState(overrides: Partial<AudienceState> = {}): AudienceState {
  return {
    ...INITIAL_AUDIENCE_STATE,
    performerTrust: {},
    memory: [],
    recentLaughHistory: [],
    ...overrides,
  }
}

export function makeVenueState(overrides: Partial<VenueState> = {}): VenueState {
  return { ...INITIAL_VENUE_STATE, roomWarmth: 0.5, ...overrides }
}

/** 中程度の joke を想定した特徴量 */
export function makeFeatureVector(overrides: Partial<FeatureVector> = {}): FeatureVector {
  return {
    incongruity: 0.6,
    surprise: 0.5,
    comprehensibility: 0.8,
    novelty: 0.3,
    relatability: 0.3,
    absurdity: 0.2,
    aggression: 0,
    embarrassment: 0,
    wordplay: 0.3,
    physicality: 0.2,
    culturalDependency: 0,
    knowledgeDependency: 0,
    tensionBuild: 0,
    reliefPotential: 0.2,
    callbackStrength: 0,
    predictability: 0.3,
    cognitiveLoad: 0.3,
    ...overrides,
  }
}

export function makeDelivery(overrides: Partial<Delivery> = {}): Delivery {
  return {
    tempo: 0.5,
    pauseBefore: 0.2,
    pauseAfter: 0.5,
    volume: 0.8,
    emotionalIntensity: 0.5,
    facialExpression: 0.5,
    gesture: 0.3,
    confidence: 0.7,
    ...overrides,
  }
}

export function makeEvent(
  overrides: Partial<ScriptEvent> = {},
  featureVector: Partial<FeatureVector> = {},
  delivery: Partial<Delivery> = {},
): ScriptEvent {
  return {
    id: 'evt_test',
    startTime: 0,
    duration: 5,
    performerId: 'prf_a',
    text: 'テストイベント',
    eventType: 'joke',
    featureVector: makeFeatureVector(featureVector),
    delivery: makeDelivery(delivery),
    ...overrides,
  }
}

export function makeAgent(
  traitOverrides: Partial<AudienceTraits> = {},
  stateOverrides: Partial<AudienceState> = {},
  id = 'agt_000',
): AudienceAgent {
  return {
    id,
    traits: makeTraits(traitOverrides),
    state: makeState(stateOverrides),
    seat: { row: 0, col: 0 },
    socialNeighbors: [],
  }
}
