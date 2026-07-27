/**
 * config → PlaybackCore（Worker 境界を跨ぐ重い実行結果）の変換。
 *
 * `buildPlaybackModelFromConfig`（playback.ts、非 Worker 経路）と**同じ
 * `resolveBuildInput()` を通す**ことで、プリセット解決・係数解決の手順が経路によって
 * 食い違わないことを構造的に保証する（I2 の前提。DV25）。
 */
import { resolveBuildInput, runPlaybackCore, type PlaybackCore } from '../playback'
import type { SimulationConfig } from '../models/types'

export type BuildCoreResult = { ok: true; core: PlaybackCore } | { ok: false; error: string }

export function buildPlaybackCoreFromConfig(config: SimulationConfig): BuildCoreResult {
  const resolved = resolveBuildInput(config)
  if (!resolved.ok) return { ok: false, error: resolved.error }
  try {
    return { ok: true, core: runPlaybackCore(resolved.input) }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
