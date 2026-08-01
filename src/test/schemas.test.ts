import { describe, expect, expectTypeOf, it } from 'vitest'
import type { z } from 'zod'
import { modelCoefficientsSchema, scriptSchema, simulationConfigSchema } from '../schemas'
import { validateScript, validateSimulationConfig } from '../schemas/validate'
import type { ModelCoefficients } from '../simulation/models/coefficients'
import { defaultCoefficients } from '../simulation/models/coefficients'
import type {
  Delivery,
  FeatureVector,
  Script,
  SimulationConfig,
} from '../simulation/models/types'

// ---------------------------------------------------------------------------
// フィクスチャ
// ---------------------------------------------------------------------------

function makeFeatureVector(overrides: Partial<FeatureVector> = {}): FeatureVector {
  return {
    incongruity: 0.5,
    surprise: 0.5,
    comprehensibility: 0.8,
    novelty: 0.4,
    relatability: 0.3,
    absurdity: 0.2,
    aggression: 0.1,
    embarrassment: 0.1,
    wordplay: 0.3,
    physicality: 0.2,
    culturalDependency: 0.2,
    knowledgeDependency: 0.1,
    tensionBuild: 0.2,
    reliefPotential: 0.3,
    callbackStrength: 0,
    predictability: 0.3,
    cognitiveLoad: 0.3,
    ...overrides,
  }
}

function makeDelivery(overrides: Partial<Delivery> = {}): Delivery {
  return {
    tempo: 0.5,
    pauseBefore: 0.2,
    pauseAfter: 0.3,
    volume: 0.7,
    emotionalIntensity: 0.5,
    facialExpression: 0.5,
    gesture: 0.4,
    confidence: 0.6,
    ...overrides,
  }
}

interface EventSeed {
  id: string
  startTime: number
  duration: number
  performerId: string | null
  eventType: Script['events'][number]['eventType']
  targetEventIds?: string[]
  featureVector?: Partial<FeatureVector>
}

function makeEvent(seed: EventSeed): Script['events'][number] {
  const { featureVector, ...rest } = seed
  return {
    text: `${seed.id} のセリフ`,
    featureVector: makeFeatureVector(featureVector),
    delivery: makeDelivery(),
    ...rest,
  }
}

/** 検証を通る正常な台本（silence の null performerId と callback を含む） */
function makeValidScript(): Script {
  return {
    schemaVersion: 1,
    id: 'scr_test',
    title: 'テスト漫才',
    format: 'manzai',
    durationSeconds: 120,
    performers: [
      { id: 'prf_a', name: 'ボケ役', role: 'boke', basePopularity: 0.4 },
      { id: 'prf_b', name: 'ツッコミ役', role: 'tsukkomi', basePopularity: 0.4 },
    ],
    events: [
      makeEvent({ id: 'evt_01', startTime: 0, duration: 10, performerId: 'prf_a', eventType: 'setup' }),
      makeEvent({ id: 'evt_02', startTime: 10, duration: 8, performerId: 'prf_b', eventType: 'joke' }),
      makeEvent({ id: 'evt_03', startTime: 18, duration: 2, performerId: null, eventType: 'silence' }),
      makeEvent({
        id: 'evt_04',
        startTime: 30,
        duration: 10,
        performerId: 'prf_a',
        eventType: 'callback',
        targetEventIds: ['evt_02'],
        featureVector: { callbackStrength: 0.7 },
      }),
    ],
  }
}

function makeValidConfig(): SimulationConfig {
  return {
    schemaVersion: 1,
    seed: 42,
    script: makeValidScript(),
    audienceSpec: { typePresetId: 'aud_standard', regionPresetId: 'rgn_jp', size: 100 },
    venuePresetId: 'ven_small_theater',
    tickSeconds: 0.25,
  }
}

/** 添字アクセス（noUncheckedIndexedAccess 対応。フィクスチャの範囲内でのみ使う） */
function at<T>(items: T[], index: number): T {
  const item = items[index]
  if (item === undefined) throw new Error(`fixture: index ${index} が存在しません`)
  return item
}

/** 検証失敗を期待し、エラー一覧を返す */
function expectRejected(input: unknown): { path: string; message: string }[] {
  const result = validateScript(input)
  expect(result.ok).toBe(false)
  if (result.ok) throw new Error('unreachable')
  // 全拒否: 失敗時は部分データを一切返さない
  expect('data' in result).toBe(false)
  return result.errors
}

// ---------------------------------------------------------------------------
// 正常系
// ---------------------------------------------------------------------------

describe('validateScript: 正常系', () => {
  it('正常な台本を受理し、警告なしで返す', () => {
    const result = validateScript(makeValidScript())
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.warnings).toEqual([])
    expect(result.data.events.map((e) => e.id)).toEqual(['evt_01', 'evt_02', 'evt_03', 'evt_04'])
  })

  it('events を (startTime, id) 昇順に正規化する', () => {
    const script = makeValidScript()
    script.events.reverse()
    const result = validateScript(script)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.data.events.map((e) => e.id)).toEqual(['evt_01', 'evt_02', 'evt_03', 'evt_04'])
  })

  it('0〜1 の境界値（ちょうど 0 / 1）を受理する', () => {
    const script = makeValidScript()
    script.events[0] = makeEvent({
      id: 'evt_01',
      startTime: 0,
      duration: 10,
      performerId: 'prf_a',
      eventType: 'setup',
      featureVector: { surprise: 0, incongruity: 1 },
    })
    expect(validateScript(script).ok).toBe(true)
  })

  it('silence イベントの performerId null を受理する（ルール 8）', () => {
    expect(validateScript(makeValidScript()).ok).toBe(true)
  })

  it('境界値: イベント終了がちょうど durationSeconds なら受理する（ルール 3 は超過のみ拒否）', () => {
    const script = makeValidScript()
    script.events[3] = makeEvent({
      id: 'evt_04',
      startTime: 110,
      duration: 10, // 終了 120 === durationSeconds
      performerId: 'prf_a',
      eventType: 'ending',
    })
    expect(validateScript(script).ok).toBe(true)
  })

  it('境界値: durationSeconds ちょうど 900 秒・イベントちょうど 200 件を受理する（A4）', () => {
    const script = makeValidScript()
    script.durationSeconds = 900
    script.events = Array.from({ length: 200 }, (_, i) =>
      makeEvent({
        id: `evt_${String(i).padStart(3, '0')}`,
        startTime: i * 4,
        duration: 3,
        performerId: 'prf_a',
        eventType: 'joke',
      }),
    )
    expect(validateScript(script).ok).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// 不正 JSON: 型不一致・範囲外（validation_plan §2）
// ---------------------------------------------------------------------------

describe('validateScript: 型不一致', () => {
  it('title が数値なら path 付きで拒否する', () => {
    const script = makeValidScript() as unknown as Record<string, unknown>
    script['title'] = 123
    const errors = expectRejected(script)
    expect(errors.some((e) => e.path === 'title')).toBe(true)
  })

  it('startTime が文字列なら拒否する', () => {
    const script = makeValidScript()
    ;(script.events[1] as unknown as Record<string, unknown>)['startTime'] = '10'
    const errors = expectRejected(script)
    expect(errors.some((e) => e.path === 'events[1].startTime')).toBe(true)
  })

  it('schemaVersion が 1 以外なら拒否する', () => {
    const script = makeValidScript() as unknown as Record<string, unknown>
    script['schemaVersion'] = 2
    expect(expectRejected(script).some((e) => e.path === 'schemaVersion')).toBe(true)
  })

  it('未知キーを拒否する（タイプミス検出）', () => {
    const script = makeValidScript() as unknown as Record<string, unknown>
    script['durationSecond'] = 120
    expect(validateScript(script).ok).toBe(false)
  })

  it('オブジェクト以外（null / 文字列）を拒否する', () => {
    expect(validateScript(null).ok).toBe(false)
    expect(validateScript('{}').ok).toBe(false)
  })
})

describe('validateScript: 範囲外（ルール 4: 丸めずエラー）', () => {
  it.each([
    ['1 超過', 1.2],
    ['負の値', -0.1],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
  ])('featureVector.surprise が %s なら拒否する', (_label, value) => {
    const script = makeValidScript()
    script.events[0] = makeEvent({
      id: 'evt_01',
      startTime: 0,
      duration: 10,
      performerId: 'prf_a',
      eventType: 'setup',
      featureVector: { surprise: value },
    })
    const errors = expectRejected(script)
    expect(errors.some((e) => e.path === 'events[0].featureVector.surprise')).toBe(true)
  })

  it('delivery の範囲外も拒否する', () => {
    const script = makeValidScript()
    at(script.events, 0).delivery.volume = 1.5
    const errors = expectRejected(script)
    expect(errors.some((e) => e.path === 'events[0].delivery.volume')).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// 不正 JSON: 整合性ルール
// ---------------------------------------------------------------------------

describe('validateScript: 整合性ルール', () => {
  it('ルール 1: performerId が performers に存在しなければ拒否する', () => {
    const script = makeValidScript()
    at(script.events, 1).performerId = 'prf_ghost'
    const errors = expectRejected(script)
    expect(errors.some((e) => e.path === 'events[1].performerId')).toBe(true)
  })

  it('ルール 8（DV3）: silence 以外の performerId null を拒否する', () => {
    const script = makeValidScript()
    at(script.events, 1).performerId = null
    const errors = expectRejected(script)
    expect(errors.some((e) => e.path === 'events[1].performerId')).toBe(true)
  })

  it('ルール 2: 存在しない targetEventIds（参照切れ）を拒否する', () => {
    const script = makeValidScript()
    at(script.events, 3).targetEventIds = ['evt_999']
    const errors = expectRejected(script)
    expect(errors.some((e) => e.path === 'events[3].targetEventIds[0]')).toBe(true)
  })

  it('ルール 2: 未来のイベントへの参照を拒否する', () => {
    const script = makeValidScript()
    at(script.events, 1).targetEventIds = ['evt_04'] // evt_02 (t=10) → evt_04 (t=30)
    const errors = expectRejected(script)
    expect(errors.some((e) => e.path === 'events[1].targetEventIds[0]')).toBe(true)
  })

  it('ルール 2: 同時刻イベントへの参照も「前」ではないため拒否する', () => {
    const script = makeValidScript()
    script.events.push(
      makeEvent({
        id: 'evt_05',
        startTime: 30,
        duration: 5,
        performerId: 'prf_b',
        eventType: 'tsukkomi',
        targetEventIds: ['evt_04'], // 同じ startTime=30
      }),
    )
    expect(validateScript(script).ok).toBe(false)
  })

  it('ルール 3: startTime + duration が durationSeconds を超えたら拒否する', () => {
    const script = makeValidScript()
    script.events[3] = makeEvent({
      id: 'evt_04',
      startTime: 115,
      duration: 10, // 終了 125 > 120
      performerId: 'prf_a',
      eventType: 'ending',
    })
    const errors = expectRejected(script)
    expect(errors.some((e) => e.path === 'events[3].duration')).toBe(true)
  })

  it('ルール 6: event ID の重複を拒否する', () => {
    const script = makeValidScript()
    at(script.events, 3).id = 'evt_01'
    const errors = expectRejected(script)
    expect(errors.some((e) => e.path === 'events[3].id')).toBe(true)
  })

  it('ルール 6: performer ID の重複を拒否する', () => {
    const script = makeValidScript()
    at(script.performers, 1).id = 'prf_a'
    expect(validateScript(script).ok).toBe(false)
  })

  it('ルール 7: 同一 performer の時間重複は警告付きで受理する', () => {
    const script = makeValidScript()
    script.events.push(
      makeEvent({ id: 'evt_05', startTime: 5, duration: 3, performerId: 'prf_a', eventType: 'actOut' }),
    )
    const result = validateScript(script)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.warnings.length).toBe(1)
    expect(result.warnings[0]?.message).toContain('時間重複')
  })

  it('ルール 7: 異なる performer の同時刻イベントは警告なしで受理する', () => {
    const script = makeValidScript()
    script.events.push(
      makeEvent({ id: 'evt_05', startTime: 10, duration: 5, performerId: 'prf_a', eventType: 'actOut' }),
    )
    const result = validateScript(script)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.warnings).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// 不正 JSON: 巨大ファイル・複数エラーの列挙
// ---------------------------------------------------------------------------

describe('validateScript: 規模上限（A4）と全拒否', () => {
  it('イベント 201 件を拒否する', () => {
    const script = makeValidScript()
    script.durationSeconds = 900
    script.events = Array.from({ length: 201 }, (_, i) =>
      makeEvent({
        id: `evt_${String(i).padStart(3, '0')}`,
        startTime: i * 4,
        duration: 3,
        performerId: 'prf_a',
        eventType: 'joke',
      }),
    )
    expect(expectRejected(script).some((e) => e.path === 'events')).toBe(true)
  })

  it('durationSeconds 900 秒（15 分）超を拒否する', () => {
    const script = makeValidScript()
    script.durationSeconds = 901
    expect(expectRejected(script).some((e) => e.path === 'durationSeconds')).toBe(true)
  })

  it('演者 5 人以上を拒否する', () => {
    const script = makeValidScript()
    script.performers = Array.from({ length: 5 }, (_, i) => ({
      id: `prf_${i}`,
      name: `演者${i}`,
      basePopularity: 0.5,
    }))
    // 既存イベントの performer 参照も壊れるが、performers 自体のエラーを確認する
    expect(expectRejected(script).some((e) => e.path === 'performers')).toBe(true)
  })

  it('整合性ルールの複数違反をすべて列挙する（最初の 1 件で打ち切らない）', () => {
    const script = makeValidScript()
    at(script.events, 1).performerId = 'prf_ghost'
    at(script.events, 3).targetEventIds = ['evt_999']
    const errors = expectRejected(script)
    const paths = errors.map((e) => e.path)
    expect(paths).toContain('events[1].performerId')
    expect(paths).toContain('events[3].targetEventIds[0]')
  })

  it('構造エラーと整合性ルール違反を 1 回の検証で併記する（レイヤ跨ぎ列挙）', () => {
    const script = makeValidScript() as unknown as Record<string, unknown>
    script['title'] = 123 // 構造エラー（このままでは superRefine が走らない）
    at((script as unknown as Script).events, 1).performerId = 'prf_ghost' // 整合性ルール 1 違反
    const errors = expectRejected(script)
    const paths = errors.map((e) => e.path)
    expect(paths).toContain('title')
    expect(paths).toContain('events[1].performerId')
  })

  it('巨大ファイル対策: ID 長・targetEventIds 要素数の上限を拒否する', () => {
    const longId = makeValidScript()
    longId.id = 'scr_' + 'x'.repeat(100)
    expect(expectRejected(longId).some((e) => e.path === 'id')).toBe(true)

    const manyRefs = makeValidScript()
    at(manyRefs.events, 3).targetEventIds = Array.from({ length: 21 }, () => 'evt_02')
    expect(expectRejected(manyRefs).some((e) => e.path === 'events[3].targetEventIds')).toBe(true)
  })

  it('未テストだった構造上限・不正値を拒否する', () => {
    const cases: [string, (s: Script) => void, string][] = [
      ['performers 空配列', (s) => void (s.performers = []), 'performers'],
      ['duration 0', (s) => void (at(s.events, 0).duration = 0), 'events[0].duration'],
      ['startTime 負', (s) => void (at(s.events, 0).startTime = -1), 'events[0].startTime'],
      [
        'basePopularity 範囲外',
        (s) => void (at(s.performers, 0).basePopularity = 1.5),
        'performers[0].basePopularity',
      ],
      ['id 空文字', (s) => void (at(s.events, 0).id = ''), 'events[0].id'],
      ['title 201 文字', (s) => void (s.title = 'あ'.repeat(201)), 'title'],
      ['text 2001 文字', (s) => void (at(s.events, 0).text = 'x'.repeat(2001)), 'events[0].text'],
    ]
    for (const [label, mutate, path] of cases) {
      const script = makeValidScript()
      mutate(script)
      expect(expectRejected(script).some((e) => e.path === path), label).toBe(true)
    }

    const badFormat = makeValidScript() as unknown as Record<string, unknown>
    badFormat['format'] = 'standup'
    expect(expectRejected(badFormat).some((e) => e.path === 'format')).toBe(true)

    const badEventType = makeValidScript()
    ;(at(badEventType.events, 0) as unknown as Record<string, unknown>)['eventType'] = 'punchline'
    expect(expectRejected(badEventType).some((e) => e.path === 'events[0].eventType')).toBe(true)
  })

  it('正規化の同時刻タイブレークは id 辞書順（不変条件 I9 の根拠）', () => {
    const script = makeValidScript()
    script.events = [
      makeEvent({ id: 'evt_b9', startTime: 50, duration: 5, performerId: 'prf_a', eventType: 'joke' }),
      makeEvent({ id: 'evt_a1', startTime: 50, duration: 5, performerId: 'prf_b', eventType: 'joke' }),
    ]
    const result = validateScript(script)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.data.events.map((e) => e.id)).toEqual(['evt_a1', 'evt_b9'])
  })

  it('警告の path は正規化済み data のインデックスを指す（座標系の固定）', () => {
    const script = makeValidScript()
    // 入力順: [重複イベント(t=5), 先行イベント(t=0)] — 入力位置とソート後位置が異なる
    script.events = [
      makeEvent({ id: 'evt_dup', startTime: 5, duration: 3, performerId: 'prf_a', eventType: 'joke' }),
      makeEvent({ id: 'evt_first', startTime: 0, duration: 10, performerId: 'prf_a', eventType: 'setup' }),
    ]
    const result = validateScript(script)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    // 正規化後は [evt_first(0), evt_dup(1)] — 警告は data 上の evt_dup の位置を指す
    expect(result.warnings.length).toBe(1)
    expect(result.warnings[0]?.path).toBe('events[1]')
    expect(result.warnings[0]?.message).toContain('evt_dup')
  })
})

// ---------------------------------------------------------------------------
// SimulationConfig
// ---------------------------------------------------------------------------

describe('validateSimulationConfig', () => {
  it('正常な設定を受理する', () => {
    const result = validateSimulationConfig(makeValidConfig())
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.warnings).toEqual([])
  })

  it('ルール 5: size 301 を拒否する', () => {
    const config = makeValidConfig()
    config.audienceSpec.size = 301
    const result = validateSimulationConfig(config)
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(result.errors.some((e) => e.path === 'audienceSpec.size')).toBe(true)
  })

  it('境界値: size ちょうど 300 を受理する（A4）', () => {
    const config = makeValidConfig()
    config.audienceSpec.size = 300
    expect(validateSimulationConfig(config).ok).toBe(true)
  })

  it('size 0 は警告付きで受理する（A10）', () => {
    const config = makeValidConfig()
    config.audienceSpec.size = 0
    const result = validateSimulationConfig(config)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('unreachable')
    expect(result.warnings.some((w) => w.path === 'audienceSpec.size')).toBe(true)
  })

  it('tickSeconds は 0.25 固定（A1）', () => {
    const config = makeValidConfig() as unknown as Record<string, unknown>
    config['tickSeconds'] = 0.5
    expect(validateSimulationConfig(config).ok).toBe(false)
  })

  it('seed の型不一致・非有限を拒否する', () => {
    const config = makeValidConfig() as unknown as Record<string, unknown>
    config['seed'] = '42'
    expect(validateSimulationConfig(config).ok).toBe(false)
    config['seed'] = Number.POSITIVE_INFINITY
    expect(validateSimulationConfig(config).ok).toBe(false)
  })

  it('script 内のエラーは script. プレフィックス付き path で報告される', () => {
    const config = makeValidConfig()
    at(config.script.events, 1).performerId = 'prf_ghost'
    const result = validateSimulationConfig(config)
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(result.errors.some((e) => e.path === 'script.events[1].performerId')).toBe(true)
  })

  it('metadata.createdAt は ISO 8601 のみ受理する', () => {
    const config = makeValidConfig()
    config.script.metadata = { createdAt: '2026-07-11T12:00:00+09:00' }
    expect(validateSimulationConfig(config).ok).toBe(true)

    config.script.metadata = { createdAt: '2026年7月11日' }
    const result = validateSimulationConfig(config)
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(result.errors.some((e) => e.path === 'script.metadata.createdAt')).toBe(true)
  })

  it('coefficientsOverride は部分指定を受理し、未知キーを拒否する', () => {
    const config = makeValidConfig()
    config.coefficientsOverride = { soc: { ...defaultCoefficients.soc, contagionCeiling: 0 } }
    expect(validateSimulationConfig(config).ok).toBe(true)

    const broken = makeValidConfig() as unknown as {
      coefficientsOverride: Record<string, unknown>
    }
    broken.coefficientsOverride = { socc: {} }
    expect(validateSimulationConfig(broken).ok).toBe(false)
  })

  it('coefficientsOverride のグループ内は完全指定が必要（部分グループは拒否）', () => {
    const config = makeValidConfig() as unknown as {
      coefficientsOverride: Record<string, unknown>
    }
    config.coefficientsOverride = { soc: { localWeight: 1 } } // 他 3 キー欠落
    expect(validateSimulationConfig(config).ok).toBe(false)
  })

  it('coefficientsOverride で modelVersion は上書きできない', () => {
    const config = makeValidConfig()
    config.coefficientsOverride = { modelVersion: 'fake-9.9.9' }
    const result = validateSimulationConfig(config)
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(result.errors.some((e) => e.path === 'coefficientsOverride.modelVersion')).toBe(true)
  })

  it('coefficientsOverride で tickSeconds は 0.25 から変更できない（A1）', () => {
    const config = makeValidConfig()
    config.coefficientsOverride = { time: { tickSeconds: 5, afterglowSeconds: 4 } }
    const result = validateSimulationConfig(config)
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(
      result.errors.some((e) => e.path === 'coefficientsOverride.time.tickSeconds'),
    ).toBe(true)

    // tickSeconds 0.25 のままなら afterglowSeconds の上書きは許可
    config.coefficientsOverride = { time: { tickSeconds: 0.25, afterglowSeconds: 6 } }
    expect(validateSimulationConfig(config).ok).toBe(true)
  })

  it('audienceSpec.overrides の分布指定で min > max を拒否する', () => {
    const config = makeValidConfig()
    config.audienceSpec.overrides = {
      comedyExposure: { mean: 0.5, sd: 0.1, min: 0.9, max: 0.1 },
    }
    const result = validateSimulationConfig(config)
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(
      result.errors.some((e) => e.path === 'audienceSpec.overrides.comedyExposure.min'),
    ).toBe(true)
  })

  it('分布指定の mean / min / max は [0,1] 外を拒否する（trait の正規化域を保護）', () => {
    const meanOut = makeValidConfig()
    meanOut.audienceSpec.overrides = { comedyExposure: { mean: 1.5, sd: 0.2 } }
    const meanResult = validateSimulationConfig(meanOut)
    expect(meanResult.ok).toBe(false)
    if (meanResult.ok) throw new Error('unreachable')
    expect(
      meanResult.errors.some((e) => e.path === 'audienceSpec.overrides.comedyExposure.mean'),
    ).toBe(true)

    const minOut = makeValidConfig()
    minOut.audienceSpec.overrides = { comedyExposure: { mean: 0.5, sd: 0.2, min: -2, max: 3 } }
    const minResult = validateSimulationConfig(minOut)
    expect(minResult.ok).toBe(false)
    if (minResult.ok) throw new Error('unreachable')
    const paths = minResult.errors.map((e) => e.path)
    expect(paths).toContain('audienceSpec.overrides.comedyExposure.min')
    expect(paths).toContain('audienceSpec.overrides.comedyExposure.max')
  })

  it('audienceSpec.size の非整数を拒否する', () => {
    const config = makeValidConfig()
    config.audienceSpec.size = 10.5
    const result = validateSimulationConfig(config)
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    expect(result.errors.some((e) => e.path === 'audienceSpec.size')).toBe(true)
  })

  it('config の構造エラーと script の整合性違反を 1 回で併記する（レイヤ跨ぎ列挙）', () => {
    const config = makeValidConfig() as unknown as Record<string, unknown>
    ;(config['script'] as Record<string, unknown>)['title'] = 123 // script の構造エラー
    at((config as unknown as SimulationConfig).script.events, 1).performerId = 'prf_ghost'
    const result = validateSimulationConfig(config)
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('unreachable')
    const paths = result.errors.map((e) => e.path)
    expect(paths).toContain('script.title')
    expect(paths).toContain('script.events[1].performerId')
  })
})

// ---------------------------------------------------------------------------
// 型レベル: zod スキーマとドメイン型の一致（design_review.md R14 の趣旨）
//
// 注意: expectTypeOf は実行時には no-op であり、この担保は CI の `tsc -b`
// （tsconfig.app.json の include が src/test を含む）に依存している。
// テストを別 tsconfig に分離する場合や include を絞る場合は、vitest の
// typecheck（test.typecheck.enabled）を有効化してこの検証を移すこと。
// ---------------------------------------------------------------------------

describe('型レベル: z.infer とドメイン型の一致', () => {
  it('scriptSchema / simulationConfigSchema / modelCoefficientsSchema の出力型が types.ts と一致する', () => {
    expectTypeOf<z.infer<typeof scriptSchema>>().toEqualTypeOf<Script>()
    expectTypeOf<z.infer<typeof simulationConfigSchema>>().toEqualTypeOf<SimulationConfig>()
    expectTypeOf<z.infer<typeof modelCoefficientsSchema>>().toEqualTypeOf<ModelCoefficients>()
  })

  it('defaultCoefficients はスキーマ検証を通る', () => {
    expect(modelCoefficientsSchema.safeParse(defaultCoefficients).success).toBe(true)
  })
})
