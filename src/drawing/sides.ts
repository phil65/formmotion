/** Where the outline of a node is, away from the middle of one of its sides. */
import type { DiagramNode } from './nodes.js'

export type Side = 'left' | 'right' | 'top' | 'bottom'

/** How far inside its box the outline is, `off` from the middle of a side: 0 but at the round ends of pills and circles. */
export function insetAt({ shape, w, h }: DiagramNode, side: Side, off: number): number {
  if (shape === 'box') return 0
  const r = h / 2
  const straight = side === 'top' || side === 'bottom' ? w / 2 - r : 0
  const past = Math.min(r, Math.max(0, Math.abs(off) - straight))
  return r - Math.sqrt(r * r - past * past)
}
