/** The way of each edge: a curve from box to box, the arrowheads, the place of the label. */
import { centreOf, type Point } from './box.js'
import type { DiagramEdge } from './edges.js'
import type { DiagramNode } from './nodes.js'
import type { Diagram } from './ranks.js'
import type { Line } from './reveal.js'
import { wireEl } from './targets.js'
import { short } from './text.js'

export interface Wire {
  edge: DiagramEdge
  /** Path data of the curve. */
  d: string
  /** Path data of the arrowheads; empty for a line. */
  head: string
  label: Point
  /** It goes up or down: its label stands beside it, not above. */
  upright: boolean
}

interface Ends {
  start: Point
  end: Point
  /** Which way it leaves and arrives: one of the four directions, of length 1. */
  dir: Point
}

/** From side to side, or from top to bottom between nodes of one column or of two rows. */
function endsOf(a: DiagramNode, b: DiagramNode, across: boolean): Ends {
  const [[ax, ay], [bx, by]] = [centreOf(a), centreOf(b)]
  if (across ? b.rank !== a.rank : b.rank === a.rank) {
    const forward = across ? b.rank > a.rank : bx > ax
    return {
      dir: [forward ? 1 : -1, 0],
      start: [forward ? a.x + a.w : a.x, ay],
      end: [forward ? b.x : b.x + b.w, by],
    }
  }
  const forward = across ? by > ay : b.rank > a.rank
  return {
    dir: [0, forward ? 1 : -1],
    start: [ax, forward ? a.y + a.h : a.y],
    end: [bx, forward ? b.y : b.y + b.h],
  }
}

/** A triangle with its tip at `p`; `sign` -1 turns it around. */
function arrowhead(p: Point, dir: Point, sign: number): string {
  const [x, y] = [p[0] - dir[0] * 9 * sign, p[1] - dir[1] * 9 * sign]
  const [px, py] = [-dir[1] * 4.5, dir[0] * 4.5]
  return `M${short(p[0])} ${short(p[1])}L${short(x + px)} ${short(y + py)}L${short(x - px)} ${short(y - py)}Z`
}

function wireOf(edge: DiagramEdge, { nodes, across }: Diagram): Wire {
  const { start, end, dir } = endsOf(nodes.get(edge.from)!, nodes.get(edge.to)!, across)
  const upright = dir[1] !== 0
  // the curve stops inside the arrowhead, not at its tip
  const s: Point = edge.kind === '<>' ? [start[0] + dir[0] * 8, start[1] + dir[1] * 8] : start
  const t: Point = edge.kind !== '--' ? [end[0] - dir[0] * 8, end[1] - dir[1] * 8] : end
  const k = dir[0] ? (t[0] - s[0]) / 2 : (t[1] - s[1]) / 2
  const c1: Point = dir[0] ? [s[0] + k, s[1]] : [s[0], s[1] + k]
  const c2: Point = dir[0] ? [t[0] - k, t[1]] : [t[0], t[1] - k]
  const curve = [c1, c2, t].map(([x, y]) => `${short(x)} ${short(y)}`).join(' ')
  const head = edge.kind === '--' ? '' : arrowhead(end, dir, 1) + (edge.kind === '<>' ? arrowhead(start, dir, -1) : '')
  return {
    edge,
    d: `M${short(s[0])} ${short(s[1])}C${curve}`,
    head,
    upright,
    label: upright
      ? [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2]
      : [(s[0] + 3 * c1[0] + 3 * c2[0] + t[0]) / 8, (s[1] + 3 * c1[1] + 3 * c2[1] + t[1]) / 8],
  }
}

/** How wide an edge is drawn. */
export const WIRE_WIDTH = 1.6

export function lineOfWire(wires: Wire[], pathEl: string): Line | undefined {
  const wire = wires.find(({ edge }) => wireEl(edge) === pathEl)
  return wire && { d: wire.d, width: WIRE_WIDTH }
}

export const drawWires = (diagram: Diagram): Wire[] => [...diagram.edges.values()].map((e) => wireOf(e, diagram))
