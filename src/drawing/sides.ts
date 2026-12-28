/** Where the outline of a node is, away from the middle of one of its sides. */
import { centreOf, type Point } from './box.js'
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

/** On the outline of a node, `off` from the middle of one side. */
export function onSide(n: DiagramNode, side: Side, off: number): Point {
  const [[x, y], inset] = [centreOf(n), insetAt(n, side, off)]
  if (side === 'left') return [n.x + inset, y + off]
  if (side === 'right') return [n.x + n.w - inset, y + off]
  return [x + off, side === 'top' ? n.y + inset : n.y + n.h - inset]
}
