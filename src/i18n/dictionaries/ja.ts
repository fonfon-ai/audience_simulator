/**
 * 日本語辞書の集約（docs/ui_design.md §6）。ドメインごとに ja/*.ts へ分割し、ここで束ねる。
 * 'en' を追加する場合は同じ形の en.ts を作り、index.ts の dictionaries に足す
 * （手順の詳細は docs/i18n.md）。
 */
import { common } from './ja/common'
import { setup } from './ja/setup'
import { results } from './ja/results'
import { monteCarlo } from './ja/monteCarlo'
import { simulation } from './ja/simulation'
import { about } from './ja/about'
import { schemas } from './ja/schemas'

export const ja = { common, setup, results, monteCarlo, simulation, about, schemas } as const
