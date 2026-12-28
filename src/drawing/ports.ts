/** Where on a side of a node an edge begins or ends, when edges both come and go there. */
import { centreOf } from './box.js'
import type { DiagramEdge } from './edges.js'
import type { DiagramNode } from './nodes.js'
import type { Side } from './sides.js'

/** One end of an edge at a side of a node. */
export interface End {
  edge: DiagramEdge
  node: DiagramNode
  side: Side
  /** The node at its other end. */
  other: DiagramNode
  leaves: boolean
}

/** How far from the middle of a side: at the start of the edge, and at its end. */
export type Ports = Map<DiagramEdge, { from: number; to: number }>

/** Each of two groups that are both off the straight line, and one that makes room for a straight one. */
const APART = 9
const ASIDE = 16
/** What stays free before the corner of a node. */
const CORNER = 10

/**
 * Edges that leave a side share its middle (a fan), and so do edges that arrive. Where some leave and some arrive,
 * an arrowhead would stand on the start of another edge: the two groups get a point each. One that runs straight
 * to its other node keeps the middle.
 */
export function portsOf(ends: End[]): Ports {
  const ports: Ports = new Map()
  const sides = new Map<string, End[]>()
  for (const end of ends) {
    const key = `${end.node.id}\n${end.side}`
    sides.set(key, [...(sides.get(key) ?? []), end])
  }
  for (const here of sides.values()) {
    const { node, side } = here[0]!
    const axis = side === 'left' || side === 'right' ? 1 : 0
    const most = Math.max(0, (axis ? node.h : node.w) / 2 - CORNER)
    const away = (end: End) => centreOf(end.other)[axis] - centreOf(node)[axis]
    const groups = [here.filter((end) => end.leaves), here.filter((end) => !end.leaves)]
    if (groups.some((group) => !group.length)) continue
    const mean = groups.map((group) => group.reduce((sum, end) => sum + away(end), 0) / group.length)
    const straight = groups.map((group) => group.some((end) => Math.abs(away(end)) < 1))
    if (straight[0] && straight[1]) continue
    const first = mean[0]! <= mean[1]! ? 0 : 1
    groups.forEach((group, g) => {
      const sign = g === first ? -1 : 1
      const off = straight[g] ? 0 : sign * Math.min(most, straight[1 - g] ? ASIDE : APART)
      for (const { edge, leaves } of group) {
        const port = ports.get(edge) ?? { from: 0, to: 0 }
        ports.set(edge, { ...port, [leaves ? 'from' : 'to']: off })
      }
    })
  }
  return ports
}
