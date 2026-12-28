/** An edge from a node to itself: a small loop on a side that the other edges leave free. */
import { NONE, widest, type Point, type Sides } from './box.js'
import { isRound, type DiagramNode } from './nodes.js'
import type { Diagram } from './ranks.js'
import { insetAt, type Side } from './sides.js'
import { textWidth } from './text.js'

/** Half the width of its foot, how far it reaches out, and how far its curve is pulled for that. */
const FOOT = 11
const REACH = 28
const PULL = 36

/** Whether an edge goes from this node to another one of its rank: it takes the middle of the side the loop is on. */
const hasNeighbour = (n: DiagramNode, { nodes, edges }: Diagram) =>
  [...edges.values()].some(({ from, to }) => {
    const other = from === n.id ? to : to === n.id ? from : n.id
    return other !== n.id && nodes.get(other)!.rank === n.rank
  })

/**
 * The side of the node it stands on, and the side of the loop its label stands on. Edges between ranks leave the top
 * free when the ranks are columns, else the right side. On top it stands left of the middle.
 */
function placeOf(n: DiagramNode, diagram: Diagram): { on: 'top' | 'right'; label: 'left' | 'right' } {
  if (hasNeighbour(n, diagram)) return { on: 'top', label: 'left' }
  return { on: diagram.across ? 'top' : 'right', label: 'right' }
}

/** On the top of a node: from its left side to the middle of the loop. */
const footOf = (n: DiagramNode) => (isRound(n) ? n.w * 0.35 : 26)

/** How far the loop of a node with its label, and the shapes that hang on the node, reach past it. */
export const pastOf = (n: DiagramNode, diagram: Diagram): Sides => widest(loopPast(n, diagram), n.hung)

function loopPast(n: DiagramNode, diagram: Diagram): Sides {
  const loop = [...diagram.edges.values()].find((e) => e.from === n.id && e.to === n.id)
  if (!loop) return NONE
  const text = loop.label ? textWidth(loop.label, 12) * 1.15 + 12 : 0
  const { on, label } = placeOf(n, diagram)
  if (on === 'right') return { ...NONE, right: REACH + text }
  const free = label === 'left' ? footOf(n) : n.w - footOf(n)
  return { ...NONE, top: REACH, [label]: Math.max(0, FOOT + text - free) }
}

export interface Loop {
  start: Point
  end: Point
  /** The control points of its curve. */
  c1: Point
  c2: Point
  label: Point
  /** Where the label stands, seen from the loop. */
  side: Side
}

export function selfLoop(n: DiagramNode, diagram: Diagram): Loop {
  const { on, label: side } = placeOf(n, diagram)
  if (on === 'right') {
    const middle = n.y + n.h / 2
    const x = n.x + n.w - insetAt(n, 'right', FOOT)
    return {
      start: [x, middle - FOOT],
      end: [x, middle + FOOT],
      c1: [x + PULL, middle - FOOT - 8],
      c2: [x + PULL, middle + FOOT + 8],
      label: [n.x + n.w + REACH - 4, middle],
      side,
    }
  }
  const at = (along: number): Point => [n.x + along, n.y + insetAt(n, 'top', along - n.w / 2)]
  const [start, end] = [at(footOf(n) - FOOT), at(footOf(n) + FOOT)]
  const top = n.y - PULL
  const label: Point = side === 'left' ? [start[0] - 4, n.y - 14] : [end[0] + 4, n.y - 14]
  return { start, end, c1: [start[0] - 8, top], c2: [end[0] + 8, top], label, side }
}
