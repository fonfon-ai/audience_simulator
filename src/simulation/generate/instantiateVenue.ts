/**
 * VenuePreset から会場の traits と初期 VenueState を実体化する
 * （implementation_plan.md S4）。
 */
import type { VenuePreset, VenueState, VenueTraits } from '../models/types'
import { INITIAL_VENUE_STATE } from './initialState'

export interface InstantiatedVenue {
  traits: VenueTraits
  state: VenueState
}

/**
 * 初期状態の優先順位: preset.initialState > INITIAL_VENUE_STATE。
 * roomWarmth のみ既定値を traits.baselineWarmth とする
 * （docs/domain_model.md §3 VenueTraits.baselineWarmth の意図）。
 */
export function instantiateVenue(preset: VenuePreset): InstantiatedVenue {
  return {
    traits: { ...preset.traits },
    state: {
      ...INITIAL_VENUE_STATE,
      roomWarmth: preset.traits.baselineWarmth,
      ...preset.initialState,
    },
  }
}
