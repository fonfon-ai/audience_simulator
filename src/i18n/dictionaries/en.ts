/**
 * English dictionary aggregate (docs/ui_design.md §6, docs/i18n.md §6)。
 *
 * `typeof ja` で型注釈することで、ja 辞書とのキー構造の完全一致（欠落・余剰の両方）が
 * コンパイル時に強制される。各 en/*.ts も同様に ja/*.ts の対応する型で注釈しているため、
 * ドメイン単位でも同じ保証が効く。
 */
import type { ja } from './ja'
import { common } from './en/common'
import { setup } from './en/setup'
import { results } from './en/results'
import { monteCarlo } from './en/monteCarlo'
import { simulation } from './en/simulation'
import { about } from './en/about'
import { schemas } from './en/schemas'
import { presets } from './en/presets'

export const en: typeof ja = {
  common,
  setup,
  results,
  monteCarlo,
  simulation,
  about,
  schemas,
  presets,
}
