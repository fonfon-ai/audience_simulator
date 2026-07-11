/** value を [min, max] に収める */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** value を [0, 1] に収める */
export function clamp01(value: number): number {
  return clamp(value, 0, 1)
}
