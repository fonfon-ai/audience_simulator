/**
 * 性能ベンチ（product_spec §6 非機能要件の実測）。
 * 300人 × 200イベントの単発 run が主スレッドで 1000ms 未満か、および規模スケールを測る。
 *   実行: npx vite-node scripts/bench.mts
 * 一時計測用（コミット対象。CI では実行しない）。
 */
import { performance } from 'node:perf_hooks'
import { runSimulation, type RunSimulationInput } from '../src/simulation/runSimulation'
import { findAudiencePreset } from '../src/simulation/presets/audiencePresets'
import { findVenuePreset } from '../src/simulation/presets/venuePresets'
import { SCRIPT_PRESET_RUSUBAN } from '../src/simulation/presets/scriptPresets'
import { defaultCoefficients } from '../src/simulation/models/coefficients'
import type { Script, ScriptEvent } from '../src/simulation/models/types'

const audience = findAudiencePreset('aud_general_theater')
const venue = findVenuePreset('ven_large_hall')
if (!audience || !venue) throw new Error('preset missing')

const perfs = SCRIPT_PRESET_RUSUBAN.script.performers
const template = SCRIPT_PRESET_RUSUBAN.script.events.find((e) => e.performerId !== null) as ScriptEvent

/** N イベントの合成台本（1run 性能の計測用。3秒間隔で配置） */
function makeScript(nEvents: number): Script {
  const events: ScriptEvent[] = []
  for (let i = 0; i < nEvents; i++) {
    events.push({
      ...template,
      id: `evt_bench_${i}`,
      startTime: i * 3,
      duration: 2,
      performerId: perfs[i % perfs.length]!.id,
      featureVector: { ...template.featureVector },
      delivery: { ...template.delivery },
    })
  }
  return {
    schemaVersion: 1,
    id: 'scr_bench',
    title: 'bench',
    format: 'manzai',
    durationSeconds: nEvents * 3 + 5,
    performers: perfs,
    events,
  }
}

function bench(label: string, size: number, nEvents: number, iters: number): void {
  const script = makeScript(nEvents)
  const input: RunSimulationInput = {
    seed: 12345,
    script,
    audiencePreset: audience!,
    audienceSize: size,
    venuePreset: venue!,
    coeff: defaultCoefficients,
  }
  // warmup
  runSimulation(input)
  const times: number[] = []
  for (let i = 0; i < iters; i++) {
    const t0 = performance.now()
    runSimulation({ ...input, seed: 12345 + i })
    times.push(performance.now() - t0)
  }
  times.sort((a, b) => a - b)
  const median = times[Math.floor(times.length / 2)]!
  const min = times[0]!
  const max = times[times.length - 1]!
  console.log(
    `${label.padEnd(28)} size=${String(size).padStart(3)} events=${String(nEvents).padStart(3)} ` +
      `| median ${median.toFixed(1)}ms  min ${min.toFixed(1)}ms  max ${max.toFixed(1)}ms  (n=${iters})`,
  )
}

console.log(`node ${process.version}  model=${defaultCoefficients ? 'default' : '?'}`)
console.log('--- single-run performance (product_spec §6: 300x200 < 1000ms) ---')
bench('上限 300人 × 200イベント', 300, 200, 15)
bench('中規模 100人 × 100イベント', 100, 100, 15)
bench('サンプル規模 60人 × 20イベント', 60, 20, 20)
bench('サンプル規模 300人 × 20イベント', 300, 20, 20)
bench('最小 5人 × 10イベント', 5, 10, 20)
