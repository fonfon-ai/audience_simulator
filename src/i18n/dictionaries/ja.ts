/**
 * 日本語辞書の集約（docs/ui_design.md §6）。ドメインごとに ja/*.ts へ分割し、ここで束ねる。
 * この ja 辞書の型（`typeof ja` = `Dictionary`）が全ロケール辞書の正となり、en.ts は
 * `const en: typeof ja` として型注釈することでキーの欠落・余剰がコンパイルエラーになる
 * （docs/i18n.md §6 手順 1）。そのため各 ja/*.ts では `as const` を使わない
 * （リテラル型で固定すると en が同一文字列を要求されてしまうため）。
 */
import { common } from './ja/common'
import { setup } from './ja/setup'
import { results } from './ja/results'
import { monteCarlo } from './ja/monteCarlo'
import { simulation } from './ja/simulation'
import { about } from './ja/about'
import { schemas } from './ja/schemas'
import { presets } from './ja/presets'

export const ja = { common, setup, results, monteCarlo, simulation, about, schemas, presets }
