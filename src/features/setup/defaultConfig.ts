/**
 * Setup 画面の初期 SimulationConfig とイベント雛形（docs/ui_design.md §1）。
 *
 * プリセットは共有 readonly オブジェクトのため、config へ載せるときは必ず deep clone する
 * （編集がプリセット本体を汚染しないように）。UI 層は sim 内部を一切 mutate しない。
 */
import type {
  Delivery,
  FeatureVector,
  ScriptEvent,
  SimulationConfig,
} from '../../simulation/models/types'
import { getActiveLocale } from '../../i18n/activeLocale'
import type { Locale } from '../../i18n/dictionaries'
import { defaultScriptPresetForLocale } from './scriptPresetLocale'

/** 既定の観客・会場プリセット ID（存在するものを指す） */
export const DEFAULT_AUDIENCE_TYPE_PRESET_ID = 'aud_general_theater'
/**
 * 既定の国・言語圏。**未指定（null）**にする（DV38 段階 4 の UI 設計判断）。
 *
 * 理由:
 * - 既定の観客タイプ `aud_general_theater` は仕様上「文化を特定しない標準的な劇場客」
 *   であり、そこに特定国の差分を重ねるのは説明と矛盾する
 * - 2 軸化前の既定実行と数値が一致する。golden テスト・docs の実測値・DV29 / DV35 の
 *   基準がすべてこの組み合わせで測られており、既定を動かすとそれらが一斉にずれる
 * - en ロケールでは英語台本が既定になるため、日本を既定にすると噛み合わない
 */
export const DEFAULT_REGION_PRESET_ID: string | null = null
export const DEFAULT_VENUE_PRESET_ID = 'ven_large_hall'
export const DEFAULT_AUDIENCE_SIZE = 40
export const DEFAULT_SEED = 12345

/** 新規イベントの featureVector 雛形（すべて 0〜1。中庸値） */
export function blankFeatureVector(): FeatureVector {
  return {
    incongruity: 0.5,
    surprise: 0.5,
    comprehensibility: 0.7,
    novelty: 0.4,
    relatability: 0.4,
    absurdity: 0.3,
    aggression: 0.2,
    embarrassment: 0.2,
    wordplay: 0.3,
    physicality: 0.3,
    culturalDependency: 0.3,
    knowledgeDependency: 0.3,
    tensionBuild: 0.3,
    reliefPotential: 0.3,
    callbackStrength: 0.0,
    predictability: 0.3,
    cognitiveLoad: 0.3,
  }
}

/** 新規イベントの delivery 雛形（tempo のみ 0.5 が標準） */
export function blankDelivery(): Delivery {
  return {
    tempo: 0.5,
    pauseBefore: 0.3,
    pauseAfter: 0.4,
    volume: 0.5,
    emotionalIntensity: 0.5,
    facialExpression: 0.5,
    gesture: 0.4,
    confidence: 0.6,
  }
}

/**
 * 既存 ID 集合と衝突しないイベント ID を決定的に生成する（Math.random を使わない）。
 * `evt_uN` の N を未使用になるまで進める。
 */
export function makeEventId(existingIds: Iterable<string>): string {
  const set = new Set(existingIds)
  let n = set.size + 1
  let id = `evt_u${n}`
  while (set.has(id)) {
    n += 1
    id = `evt_u${n}`
  }
  return id
}

/**
 * 末尾に追加する新規イベントを作る。startTime は既存最終イベントの終了時刻に置く。
 */
export function makeBlankEvent(events: readonly ScriptEvent[], performerId: string | null): ScriptEvent {
  const lastEnd = events.reduce((max, e) => Math.max(max, e.startTime + e.duration), 0)
  return {
    id: makeEventId(events.map((e) => e.id)),
    startTime: lastEnd,
    duration: 4,
    performerId,
    text: '',
    eventType: 'joke',
    featureVector: blankFeatureVector(),
    delivery: blankDelivery(),
  }
}

/**
 * 既定の SimulationConfig（表示言語に対応するサンプル台本 + 既定プリセット）を作る。
 *
 * 台本は表示言語で決まる（DV27 解消。P2-4）。en の初回訪問で日本語台本が既定として
 * 開かれると、UI は英語・台本は日本語という不整合な初期状態になるため。
 * locale を省略した場合は `getActiveLocale()`（LocaleProvider が同期済みの現在言語。
 * Provider を描画しないテストでは既定の 'ja'）を使う。
 *
 * 言語トグルの切替時に既定へ作り直すことはしない（編集中の台本を失わせないため）。
 * 切替後も編集中の台本はそのまま残る。
 */
export function makeDefaultConfig(locale: Locale = getActiveLocale()): SimulationConfig {
  return {
    schemaVersion: 1,
    seed: DEFAULT_SEED,
    script: structuredClone(defaultScriptPresetForLocale(locale).script),
    audienceSpec: {
      typePresetId: DEFAULT_AUDIENCE_TYPE_PRESET_ID,
      regionPresetId: DEFAULT_REGION_PRESET_ID,
      size: DEFAULT_AUDIENCE_SIZE,
    },
    venuePresetId: DEFAULT_VENUE_PRESET_ID,
    tickSeconds: 0.25,
  }
}
