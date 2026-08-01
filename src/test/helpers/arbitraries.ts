/**
 * fast-check の arbitrary（P2-1: プロパティベーステスト）。
 *
 * 目的: ランダム生成した **合法** input（スキーマ検証を必ず通る）で不変条件 I1〜I10 を検証する。
 * 合法性の担保:
 * - Script: performers 1〜4、events は startTime を **厳密増加**で並べる（→ targetEventIds が
 *   常に「自分より前に開始する既存イベント」を指せる。整合性ルール 2）。silence のみ
 *   performerId=null、それ以外は既存 performer を指す（ルール 1 / 8）。durationSeconds は
 *   全イベント終了時刻以上（ルール 3）。ID は一意（ルール 6）。
 * - SimulationConfig: presetId / venuePresetId は **実在レジストリ**から選ぶ（解決して実行できる）。
 *   size は 0〜上限、seed は有限整数、tickSeconds は 0.25 固定。
 *
 * 不正入力の生成（スキーマ頑健性テスト）は properties.test.ts 側で fc.anything 等を使う。
 */
import fc from 'fast-check'
import type {
  ComedyFormat,
  Delivery,
  EventType,
  FeatureVector,
  Performer,
  Script,
  ScriptEvent,
  SimulationConfig,
} from '../../simulation/models/types'
import { AUDIENCE_TYPE_PRESETS } from '../../simulation/presets/audiencePresets'
import { VENUE_PRESETS } from '../../simulation/presets/venuePresets'

const EVENT_TYPES: readonly EventType[] = [
  'setup',
  'premise',
  'exposition',
  'joke',
  'tsukkomi',
  'callback',
  'reveal',
  'escalation',
  'actOut',
  'silence',
  'transition',
  'ending',
]

const FORMATS: readonly ComedyFormat[] = ['manzai', 'conte', 'pin', 'rakugo', 'other']

/** 有限の [0,1]（NaN/Infinity を含まない。unitInterval と同義） */
const unit = (): fc.Arbitrary<number> => fc.double({ min: 0, max: 1, noNaN: true })

const arbFeatureVector: fc.Arbitrary<FeatureVector> = fc.record({
  incongruity: unit(),
  surprise: unit(),
  comprehensibility: unit(),
  novelty: unit(),
  relatability: unit(),
  absurdity: unit(),
  aggression: unit(),
  embarrassment: unit(),
  wordplay: unit(),
  physicality: unit(),
  culturalDependency: unit(),
  knowledgeDependency: unit(),
  tensionBuild: unit(),
  reliefPotential: unit(),
  callbackStrength: unit(),
  predictability: unit(),
  cognitiveLoad: unit(),
})

const arbDelivery: fc.Arbitrary<Delivery> = fc.record({
  tempo: unit(),
  pauseBefore: unit(),
  pauseAfter: unit(),
  volume: unit(),
  emotionalIntensity: unit(),
  facialExpression: unit(),
  gesture: unit(),
  confidence: unit(),
})

interface ScriptParts {
  basePops: number[]
  firstStart: number
  steps: number[]
  durs: number[]
  types: EventType[]
  fvs: FeatureVector[]
  dls: Delivery[]
  perfIdx: number[]
  targetPicks: number[][]
}

function assembleScript(
  nPerf: number,
  nEvt: number,
  format: ComedyFormat,
  p: ScriptParts,
): Script {
  const performers: Performer[] = Array.from({ length: nPerf }, (_, i) => ({
    id: `prf_${i}`,
    name: `p${i}`,
    basePopularity: p.basePops[i] ?? 0.4,
  }))

  // startTime を厳密増加で構築（steps ≥ 0.5）
  const startTimes: number[] = []
  let t = p.firstStart
  for (let i = 0; i < nEvt; i++) {
    startTimes.push(t)
    t += p.steps[i] ?? 1
  }

  const events: ScriptEvent[] = []
  let maxEnd = 0
  for (let i = 0; i < nEvt; i++) {
    const startTime = startTimes[i] ?? 0
    const duration = p.durs[i] ?? 1
    const eventType = p.types[i] ?? 'joke'
    maxEnd = Math.max(maxEnd, startTime + duration)
    const event: ScriptEvent = {
      id: `evt_${i}`,
      startTime,
      duration,
      performerId: eventType === 'silence' ? null : `prf_${(p.perfIdx[i] ?? 0) % nPerf}`,
      text: '',
      eventType,
      featureVector: p.fvs[i] ?? p.fvs[0]!,
      delivery: p.dls[i] ?? p.dls[0]!,
    }
    // targetEventIds は自分より前（厳密に小さい startTime）の既存イベントのみを指す
    if (i > 0) {
      const targets = [...new Set((p.targetPicks[i] ?? []).map((pick) => `evt_${pick % i}`))]
      if (targets.length > 0) event.targetEventIds = targets
    }
    events.push(event)
  }

  return {
    schemaVersion: 1,
    id: 'scr_gen',
    title: 'generated',
    format,
    durationSeconds: Math.min(900, Math.ceil(maxEnd) + 1),
    performers,
    events,
  }
}

/** 合法 Script の arbitrary（スキーマ検証を必ず通る） */
export const arbScript: fc.Arbitrary<Script> = fc
  .record({ nPerf: fc.integer({ min: 1, max: 4 }), nEvt: fc.integer({ min: 1, max: 8 }) })
  .chain(({ nPerf, nEvt }) =>
    fc
      .record({
        basePops: fc.array(unit(), { minLength: nPerf, maxLength: nPerf }),
        firstStart: fc.double({ min: 0, max: 2, noNaN: true }),
        steps: fc.array(fc.double({ min: 0.5, max: 5, noNaN: true }), {
          minLength: nEvt,
          maxLength: nEvt,
        }),
        durs: fc.array(fc.double({ min: 0.5, max: 5, noNaN: true }), {
          minLength: nEvt,
          maxLength: nEvt,
        }),
        types: fc.array(fc.constantFrom(...EVENT_TYPES), { minLength: nEvt, maxLength: nEvt }),
        fvs: fc.array(arbFeatureVector, { minLength: nEvt, maxLength: nEvt }),
        dls: fc.array(arbDelivery, { minLength: nEvt, maxLength: nEvt }),
        perfIdx: fc.array(fc.nat({ max: 3 }), { minLength: nEvt, maxLength: nEvt }),
        targetPicks: fc.array(fc.array(fc.nat({ max: 200 }), { maxLength: 2 }), {
          minLength: nEvt,
          maxLength: nEvt,
        }),
        format: fc.constantFrom(...FORMATS),
      })
      .map((parts) => assembleScript(nPerf, nEvt, parts.format, parts)),
  )

const AUDIENCE_IDS = AUDIENCE_TYPE_PRESETS.map((preset) => preset.id)
const VENUE_IDS = VENUE_PRESETS.map((venue) => venue.id)

/** 合法 SimulationConfig の arbitrary（presetId/venueId は実在・解決して実行できる）。 */
export function makeConfigArb(opts: { sizeMin?: number; sizeMax?: number } = {}): fc.Arbitrary<SimulationConfig> {
  const sizeMin = opts.sizeMin ?? 0
  const sizeMax = opts.sizeMax ?? 40
  return fc
    .record({
      seed: fc.integer({ min: -2_000_000_000, max: 2_000_000_000 }),
      script: arbScript,
      presetId: fc.constantFrom(...AUDIENCE_IDS),
      size: fc.integer({ min: sizeMin, max: sizeMax }),
      venuePresetId: fc.constantFrom(...VENUE_IDS),
    })
    .map((r) => ({
      schemaVersion: 1 as const,
      seed: r.seed,
      script: r.script,
      audienceSpec: { typePresetId: r.presetId, regionPresetId: 'rgn_jp', size: r.size },
      venuePresetId: r.venuePresetId,
      tickSeconds: 0.25 as const,
    }))
}

/** 既定の config arbitrary（size 0〜40、0 人も含む） */
export const arbConfig: fc.Arbitrary<SimulationConfig> = makeConfigArb()

/** 反応が必ず存在する config（size ≥ 1。I3/I5 を非空にする） */
export const arbConfigNonEmpty: fc.Arbitrary<SimulationConfig> = makeConfigArb({ sizeMin: 1, sizeMax: 30 })
