/**
 * 観客エージェント集団の生成（implementation_plan.md S4）。
 *
 * 決定性の保証:
 * - 生成は agent index ごとの独立ストリーム（RNG_STREAMS.generationAgent）で行う。
 *   **観客人数を変えても既存 index の agent の traits は変わらない**（テストで固定）
 * - traits のサンプリング順序は sampleTraits の実装順で固定。フィールドを
 *   追加する場合は必ず末尾に追加し、既存の順序を変えないこと（数列が壊れる）
 * - 座席は row-major（前列から順）で決定的に充填する（docs/assumptions.md A20。
 *   列数は ceil(sqrt(capacity)) で導出）
 * - socialNeighbors は同 row±1・col±1 の最大 8 席（A18）から空席を除外した
 *   agent id（A20）
 */
import type {
  AudienceAgent,
  AudiencePreset,
  AudiencePresetParams,
  AudienceTraits,
  ComedyFormat,
  HumorPreferences,
  Performer,
  VenueTraits,
} from '../models/types'
import {
  AGE_BANDS,
  COMEDY_FORMATS,
  GENDERS,
  HUMOR_PREFERENCE_KEYS,
} from '../models/types'
import type { Rng } from '../rng/rng'
import { createRng, RNG_STREAMS } from '../rng/rng'
import { createInitialAudienceState } from './initialState'
import { sampleCategory, sampleNormal } from './sampling'

export interface GenerateAudienceInput {
  seed: number
  preset: AudiencePreset
  /** 観客人数。0〜300（A4 / A10）かつ venue.capacity 以下（A20） */
  size: number
  /** 台本の演者。performerFamiliarity（A19）と初期 performerTrust の対象 */
  performers: readonly Performer[]
  /** 座席グリッドの導出元（capacity を使用。A20） */
  venue: VenueTraits
}

/** 座席グリッドの列数（A20 実装 note: ceil(sqrt(capacity))） */
export function seatColumns(capacity: number): number {
  return Math.max(1, Math.ceil(Math.sqrt(capacity)))
}

/** agent id（docs/domain_model.md §0: `agt_` プレフィックス。index 昇順で採番） */
export function agentIdOf(index: number): string {
  return `agt_${String(index).padStart(3, '0')}`
}

export function generateAudience(input: GenerateAudienceInput): AudienceAgent[] {
  const { seed, preset, size, performers, venue } = input
  if (!Number.isInteger(size) || size < 0 || size > 300) {
    throw new Error(`観客人数は 0〜300 の整数である必要があります: ${String(size)}`)
  }
  if (size > venue.capacity) {
    throw new Error(
      `観客人数（${size}）が会場の capacity（${venue.capacity}）を超えています（docs/assumptions.md A20）`,
    )
  }

  const cols = seatColumns(venue.capacity)
  const agents: AudienceAgent[] = []
  for (let index = 0; index < size; index++) {
    // agent index ごとに独立したサブシード（人数変更に対する不変性）
    const rng = createRng(seed, RNG_STREAMS.generationAgent(index))
    const traits = sampleTraits(rng, preset.paramDistributions, performers)
    agents.push({
      id: agentIdOf(index),
      traits,
      state: createInitialAudienceState(traits, performers),
      seat: { row: Math.floor(index / cols), col: index % cols },
      socialNeighbors: neighborIds(index, cols, size),
    })
  }
  return agents
}

/**
 * traits を分布からサンプルする。
 * サンプリング順序（= 乱数消費順）は以下で固定。追加は必ず末尾:
 * ageBand → gender → comedyExposure → performerFamiliarity（performers の並び順）
 * → genrePreferences（COMEDY_FORMATS 順）→ humorPreferences（HUMOR_PREFERENCE_KEYS 順）
 * → knowledgeProfile（general, subculture, wordSense）→ comprehensionSpeed →
 * noveltySeeking → empathy → conformity → expressiveness → inhibition →
 * offenseSensitivity → fatigueSensitivity → attentionStability
 */
function sampleTraits(
  rng: Rng,
  params: AudiencePresetParams,
  performers: readonly Performer[],
): AudienceTraits {
  const ageBand = sampleCategory(rng, AGE_BANDS, params.ageBand)
  const gender = sampleCategory(rng, GENDERS, params.gender)
  const comedyExposure = sampleNormal(rng, params.comedyExposure)

  // A19: プリセットは単一分布を持ち、台本の performer ごとに個別サンプルする
  const performerFamiliarity: Record<string, number> = {}
  for (const performer of performers) {
    performerFamiliarity[performer.id] = sampleNormal(rng, params.performerFamiliarity)
  }

  const genrePreferences = {} as Record<ComedyFormat, number>
  for (const format of COMEDY_FORMATS) {
    genrePreferences[format] = sampleNormal(rng, params.genrePreferences[format])
  }

  const humorPreferences = {} as HumorPreferences
  for (const key of HUMOR_PREFERENCE_KEYS) {
    humorPreferences[key] = sampleNormal(rng, params.humorPreferences[key])
  }

  const knowledgeProfile = {
    general: sampleNormal(rng, params.knowledgeProfile.general),
    subculture: sampleNormal(rng, params.knowledgeProfile.subculture),
    wordSense: sampleNormal(rng, params.knowledgeProfile.wordSense),
  }

  return {
    ageBand,
    gender,
    comedyExposure,
    performerFamiliarity,
    genrePreferences,
    humorPreferences,
    knowledgeProfile,
    comprehensionSpeed: sampleNormal(rng, params.comprehensionSpeed),
    noveltySeeking: sampleNormal(rng, params.noveltySeeking),
    empathy: sampleNormal(rng, params.empathy),
    conformity: sampleNormal(rng, params.conformity),
    expressiveness: sampleNormal(rng, params.expressiveness),
    inhibition: sampleNormal(rng, params.inhibition),
    offenseSensitivity: sampleNormal(rng, params.offenseSensitivity),
    fatigueSensitivity: sampleNormal(rng, params.fatigueSensitivity),
    attentionStability: sampleNormal(rng, params.attentionStability),
  }
}

/** 同 row±1・col±1 の最大 8 席（A18）。自分自身と空席（index >= size）を除外（A20） */
function neighborIds(index: number, cols: number, size: number): string[] {
  const row = Math.floor(index / cols)
  const col = index % cols
  const neighbors: string[] = []
  for (let r = row - 1; r <= row + 1; r++) {
    for (let c = col - 1; c <= col + 1; c++) {
      if (r < 0 || c < 0 || c >= cols) continue
      const seatIndex = r * cols + c
      if (seatIndex === index || seatIndex >= size) continue
      neighbors.push(agentIdOf(seatIndex))
    }
  }
  return neighbors
}
