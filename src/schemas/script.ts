/**
 * Script（台本）の zod スキーマと整合性ルール（docs/domain_model.md §1 / §7）。
 *
 * 整合性ルール（§7、スキーマ検証で強制）:
 * 1. events[].performerId は performers に存在（silence 除く）
 * 2. targetEventIds の各 ID は存在し、かつ startTime が自イベントより前
 * 3. startTime + duration <= durationSeconds
 * 4. 0〜1 指定の全数値は範囲内（範囲外はエラー、丸めない）→ unitInterval
 * 5. audienceSpec.size は 0〜300 → simulationConfig.ts
 * 6. ID は各コレクション内で一意
 * 7. 同一 performer の時間重複は警告（エラーにしない）→ validate.ts の warning
 * 8. performerId の null は eventType='silence' の場合のみ許可（DV3 裁定）
 *
 * 検証成功時、events は (startTime, id) 昇順に正規化して返す
 * （docs/domain_model.md §1「startTime 昇順に正規化して保持」、
 * docs/simulation_model.md §1 の評価順規約と同一キー）。
 *
 * 未知キーは strictObject で拒否する（入力タイプミスの早期検出。
 * 将来フォーマット変更時は schemaVersion で移行判断する）。
 */
import { z } from 'zod'
import { idString, unitInterval } from './common'
import { activeDict } from '../i18n/activeLocale'

export const comedyFormatSchema = z.enum(['manzai', 'conte', 'pin', 'rakugo', 'other'])

export const eventTypeSchema = z.enum([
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
])

/** コンテンツ特徴 17 次元。すべて 0〜1（docs/domain_model.md §1） */
export const featureVectorSchema = z.strictObject({
  incongruity: unitInterval,
  surprise: unitInterval,
  comprehensibility: unitInterval,
  novelty: unitInterval,
  relatability: unitInterval,
  absurdity: unitInterval,
  aggression: unitInterval,
  embarrassment: unitInterval,
  wordplay: unitInterval,
  physicality: unitInterval,
  culturalDependency: unitInterval,
  knowledgeDependency: unitInterval,
  tensionBuild: unitInterval,
  reliefPotential: unitInterval,
  callbackStrength: unitInterval,
  predictability: unitInterval,
  cognitiveLoad: unitInterval,
})

/** 演技特徴 8 次元。すべて 0〜1（tempo のみ 0.5 が「標準」） */
export const deliverySchema = z.strictObject({
  tempo: unitInterval,
  pauseBefore: unitInterval,
  pauseAfter: unitInterval,
  volume: unitInterval,
  emotionalIntensity: unitInterval,
  facialExpression: unitInterval,
  gesture: unitInterval,
  confidence: unitInterval,
})

export const performerSchema = z.strictObject({
  id: idString,
  // 文字列長の上限は巨大ファイル対策の仮置き（validation_plan §2「巨大ファイル」）
  name: z.string().min(1).max(100),
  role: z.enum(['boke', 'tsukkomi', 'solo', 'other']).optional(),
  basePopularity: unitInterval,
})

export const claudeLineRoleSchema = z.enum(['setup', 'boke', 'tsukkomi', 'reaction', 'intro_outro', 'other'])

export const claudeLineScoreSchema = z.strictObject({
  role: claudeLineRoleSchema,
  laugh: z.number().min(0).max(10),
})

export const scriptEventSchema = z.strictObject({
  id: idString,
  startTime: z.number().min(0),
  duration: z.number().positive(),
  /** silence のみ null 許容（整合性ルール 1 + 8 は scriptSchema 側で検証） */
  performerId: idString.nullable(),
  // 上限は巨大ファイル対策の仮置き
  text: z.string().max(2000),
  eventType: eventTypeSchema,
  // 要素数上限は巨大ファイル対策の仮置き（callback 等の参照は通常数件）
  targetEventIds: z.array(idString).max(20).optional(),
  featureVector: featureVectorSchema,
  delivery: deliverySchema,
  // 1.0.0（DV46）。群衆エンジンの claude 入力の型だけが使う
  claude: claudeLineScoreSchema.optional(),
  // 1.3.0（DV49）。台本チェックツールの LightGBM の確率。M-1 アンサンブルだけが使う
  lgbm: z.number().min(0).max(1).optional(),
})

/** MVP の規模上限（docs/assumptions.md A4: イベント ≤ 200、台本 ≤ 15 分、演者 1〜4 人） */
export const SCRIPT_LIMITS = {
  maxEvents: 200,
  maxDurationSeconds: 900,
  maxPerformers: 4,
} as const

/** 構造（型・範囲・上限）のみのスキーマ。整合性ルールは checkScriptIntegrity で検証する */
const scriptShapeSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: idString,
  title: z.string().min(1).max(200),
  format: comedyFormatSchema,
  durationSeconds: z.number().positive().max(SCRIPT_LIMITS.maxDurationSeconds),
  performers: z.array(performerSchema).min(1).max(SCRIPT_LIMITS.maxPerformers),
  events: z.array(scriptEventSchema).max(SCRIPT_LIMITS.maxEvents),
  metadata: z
    .strictObject({
      author: z.string().max(200).optional(),
      description: z.string().max(500).optional(),
      /** 'ja' 既定（既定値の適用は UI 側。ここでは形式のみ検証） */
      language: z.string().max(20).optional(),
      createdAt: z.iso.datetime({ offset: true, local: true }).optional(),
    })
    .optional(),
})

/**
 * 整合性ルール検証の入力に必要な部分だけの緩いスキーマ。
 * 他フィールド（title 等）に型エラーがあっても、この部分が正しければ
 * 整合性ルール違反を同時に列挙できる（validate.ts のフォールバックで使用）。
 */
export const scriptIntegrityPartsSchema = z.object({
  durationSeconds: z.number().positive().max(SCRIPT_LIMITS.maxDurationSeconds),
  performers: z.array(performerSchema).min(1).max(SCRIPT_LIMITS.maxPerformers),
  events: z.array(scriptEventSchema).max(SCRIPT_LIMITS.maxEvents),
})

export interface IntegrityIssue {
  path: (string | number)[]
  message: string
}

/** 整合性ルール 1・2・3・6・8 の検証（path は入力 JSON 上の位置） */
export function checkScriptIntegrity(
  script: z.infer<typeof scriptIntegrityPartsSchema>,
): IntegrityIssue[] {
  const issues: IntegrityIssue[] = []

  const m = activeDict().schemas.script

  // ルール 6: ID は各コレクション内で一意
  const performerIds = new Set<string>()
  script.performers.forEach((performer, i) => {
    if (performerIds.has(performer.id)) {
      issues.push({
        path: ['performers', i, 'id'],
        message: m.duplicatePerformerId(performer.id),
      })
    }
    performerIds.add(performer.id)
  })

  const eventIds = new Set<string>()
  script.events.forEach((event, i) => {
    if (eventIds.has(event.id)) {
      issues.push({
        path: ['events', i, 'id'],
        message: m.duplicateEventId(event.id),
      })
    }
    eventIds.add(event.id)
  })

  const eventById = new Map(script.events.map((event) => [event.id, event]))

  script.events.forEach((event, i) => {
    // ルール 8（DV3）: null は silence のみ / ルール 1: performers に存在
    if (event.performerId === null) {
      if (event.eventType !== 'silence') {
        issues.push({
          path: ['events', i, 'performerId'],
          message: m.performerIdNullNotSilence(event.eventType),
        })
      }
    } else if (!performerIds.has(event.performerId)) {
      issues.push({
        path: ['events', i, 'performerId'],
        message: m.performerIdNotFound(event.performerId),
      })
    }

    // ルール 3: イベントは台本の長さに収まる
    if (event.startTime + event.duration > script.durationSeconds) {
      issues.push({
        path: ['events', i, 'duration'],
        message: m.eventExceedsDuration(event.startTime + event.duration, script.durationSeconds),
      })
    }

    // ルール 2: 参照先は存在し、かつ自イベントより前に開始する
    event.targetEventIds?.forEach((targetId, j) => {
      const target = eventById.get(targetId)
      if (target === undefined) {
        issues.push({
          path: ['events', i, 'targetEventIds', j],
          message: m.targetNotFound(targetId),
        })
      } else if (target.startTime >= event.startTime) {
        issues.push({
          path: ['events', i, 'targetEventIds', j],
          message: m.targetNotEarlier(targetId, target.startTime, event.startTime),
        })
      }
    })
  })

  return issues
}

export const scriptSchema = scriptShapeSchema
  .superRefine((script, ctx) => {
    for (const issue of checkScriptIntegrity(script)) {
      ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message })
    }
  })
  // 正規化: (startTime, id) 昇順（docs/simulation_model.md §1 の評価順と同一キー）
  .transform((script) => ({
    ...script,
    events: [...script.events].sort(
      (a, b) => a.startTime - b.startTime || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    ),
  }))
