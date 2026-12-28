/** The way of each edge: a curve from box to box, the arrowheads, the place of the label. */
import { moved, wayTo, type Box, type Point } from './box.js'
import { nodesOn, roomsOf, type Rooms } from './curves.js'
import { arcCurve, arcsAround, type Blocked, type PlacedArc } from './detours.js'
import { edgeKey, type DiagramEdge } from './edges.js'
import type { Frame } from './groups.js'
import { clearLabels } from './labels.js'
import type { DiagramNode } from './nodes.js'
import { portsOf, type End } from './ports.js'
import type { Diagram } from './ranks.js'
import type { Line } from './reveal.js'
import { selfLoop } from './self-loops.js'
import { onSide, type Side } from './sides.js'
import { wireEl } from './targets.js'
import { short } from './text.js'

export interface Wire {
  edge: DiagramEdge
  /** Path data of the curve. */
  d: string
  /** Path data of the arrowheads; empty for a line. */
  head: string
  label: Point
  /** Where the label stands, seen from the line. */
  side: Side
  /** The label stands on the line, at its point: the layout kept the room for it. */
  on?: boolean
  /** Above or below a slanted line the label begins or ends at its point, on the side the line leaves free. */
  anchor?: 'start' | 'end'
  /** The room an edge takes that goes around nodes: more than the nodes themselves. */
  room?: Box
  /** Where it meets its two nodes. A loop has none. */
  ends?: [Point, Point]
}

/** From this slope on a label above the middle of a line would stand on it. */
const SLANTED = 0.25

/** How far each edge of an opposite pair is from the middle. */
const APART = 9

/** The sides an edge leaves and reaches: left and right, or top and bottom between nodes of one column or two rows. */
function sidesOf(a: DiagramNode, b: DiagramNode, across: boolean): [Side, Side] {
  if (across ? b.rank !== a.rank : b.rank === a.rank) {
    const forward = across ? b.rank > a.rank : b.x + b.w / 2 > a.x + a.w / 2
    return forward ? ['right', 'left'] : ['left', 'right']
  }
  const forward = across ? b.y + b.h / 2 > a.y + a.h / 2 : b.rank > a.rank
  return forward ? ['bottom', 'top'] : ['top', 'bottom']
}

const AWAY: Record<Side, Point> = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }

/** A triangle with its tip at `p`; `sign` -1 turns it around. */
export function arrowhead(p: Point, dir: Point, sign: number): string {
  const [x, y] = moved(p, dir, -9 * sign)
  const [px, py] = [-dir[1] * 4.5, dir[0] * 4.5]
  return `M${short(p[0])} ${short(p[1])}L${short(x + px)} ${short(y + py)}L${short(x - px)} ${short(y - py)}Z`
}

const curveText = (s: Point, ...others: Point[]) =>
  `M${short(s[0])} ${short(s[1])}C${others.map(([x, y]) => `${short(x)} ${short(y)}`).join(' ')}`

interface Course {
  start: Point
  end: Point
  /** Which way it leaves and arrives. */
  out: Point
  into: Point
}

/** The ends of the curve, which stops inside an arrowhead and not at its tip, and the heads. */
function endsOf(kind: string, { start, end, out, into }: Course): { s: Point; t: Point; head: string } {
  const [first, last] = [kind === '<>', kind !== '--']
  return {
    s: first ? moved(start, out, 8) : start,
    t: last ? moved(end, into, -8) : end,
    head: (last ? arrowhead(end, into, 1) : '') + (first ? arrowhead(start, out, -1) : ''),
  }
}

export function loopWire(edge: DiagramEdge, n: DiagramNode, diagram: Diagram): Wire {
  const { start, end, c1, c2, label, side } = selfLoop(n, diagram)
  const { s, t, head } = endsOf(edge.kind, { start, end, out: wayTo(start, c1), into: wayTo(c2, end) })
  return { edge, d: curveText(s, c1, c2, t), head, label, side }
}

const OFF: Record<Side, number> = { top: -APART, left: -APART, right: APART, bottom: APART }

/** Where the label of an edge stands: of two opposite ones each has it on its outer side. */
function labelSide(leaves: Side, paired: boolean): Side {
  if (leaves === 'top' || leaves === 'bottom') return paired && leaves === 'top' ? 'left' : 'right'
  return paired && leaves === 'left' ? 'bottom' : 'top'
}

/** A curve that leaves and arrives along `dir`; `bend` moves its middle that way. */
function curveBetween(s: Point, t: Point, dir: Point, bend: number): { c1: Point; c2: Point } {
  if (dir[0]) {
    const x = (s[0] + t[0]) / 2 + bend
    return { c1: [x, s[1]], c2: [x, t[1]] }
  }
  const y = (s[1] + t[1]) / 2 + bend
  return { c1: [s[0], y], c2: [t[0], y] }
}

const BACK: Record<Side, Point> = { left: [1, 0], right: [-1, 0], top: [0, 1], bottom: [0, -1] }

/** Around the nodes in its way: it leaves and arrives on the same side of both nodes. */
function arcWire(edge: DiagramEdge, { side, start, end, apex, label, room }: PlacedArc): Wire {
  const { s, t, head } = endsOf(edge.kind, { start, end, out: AWAY[side], into: BACK[side] })
  const [, c1, c2] = arcCurve(s, t, side, apex)
  return { edge, d: curveText(s, c1, c2, t), head, side, label, room, ends: [start, end] }
}

/** How far from the middle of the sides an edge begins and ends. */
interface Port {
  from: number
  to: number
}

/**
 * The straight way of an edge, or what is in it. `port` moves the ends of one that has no opposite edge; with `anyway`
 * it runs behind what is in it.
 */
function wireOf(edge: DiagramEdge, diagram: Diagram, rooms: Rooms, port?: Port, anyway = false): Wire | Blocked {
  const { nodes, edges, across } = diagram
  const [a, b] = [nodes.get(edge.from)!, nodes.get(edge.to)!]
  if (a === b) return loopWire(edge, a, diagram)
  const paired = edges.has(edgeKey(edge.to, edge.from))
  const [leaves, reaches] = sidesOf(a, b, across)
  const beside = labelSide(leaves, paired)
  const off = paired ? OFF[beside] : 0
  const [start, end] = [onSide(a, leaves, off || (port?.from ?? 0)), onSide(b, reaches, off || (port?.to ?? 0))]
  const dir = AWAY[leaves]
  const { s, t, head } = endsOf(edge.kind, { start, end, out: dir, into: dir })
  const [along, aside] = dir[0] ? [end[0] - start[0], end[1] - start[1]] : [end[1] - start[1], end[0] - start[0]]
  // two curves that go far to the side come as near to each other in the middle as they are apart at the ends
  const bend = off && along ? -off * Math.max(-1, Math.min(1, aside / along)) : 0
  const { c1, c2 } = curveBetween(s, t, dir, bend)
  const inWay = nodesOn([s, c1, c2, t], a, b, rooms)
  if (inWay.length && !anyway) return { edge, a, b, sideways: dir[0] !== 0, inWay }
  const d = curveText(s, c1, c2, t)
  if (dir[0]) {
    const label: Point = [(s[0] + 3 * c1[0] + 3 * c2[0] + t[0]) / 8, (s[1] + 3 * c1[1] + 3 * c2[1] + t[1]) / 8]
    // in its middle the curve is twice as steep as the straight line between its ends
    const slope = (2 * (t[1] - s[1])) / (t[0] - s[0] || 1)
    const falls = slope > 0 === (beside === 'top')
    const anchor = Math.abs(slope) > SLANTED && { anchor: falls ? ('start' as const) : ('end' as const) }
    return { edge, d, head, label, side: beside, ends: [start, end], ...anchor }
  }
  const label: Point = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2 + bend * 0.75]
  // its middle is nearly level
  const level = Math.abs(aside) > 0.75 * Math.abs(along)
  return { edge, d, head, label, side: level ? (bend > 0 ? 'bottom' : 'top') : beside, ends: [start, end] }
}

/** How wide an edge is drawn. */
export const WIRE_WIDTH = 1.6

export function lineOfWire(wires: Wire[], pathEl: string): Line | undefined {
  const wire = wires.find(({ edge }) => wireEl(edge) === pathEl)
  return wire && { d: wire.d, width: WIRE_WIDTH }
}

/** Both ends of the edges that go straight and alone between two nodes. */
function endsAtSides(straight: DiagramEdge[], { nodes, edges, across }: Diagram): End[] {
  return straight.flatMap((edge) => {
    if (edge.from === edge.to || edges.has(edgeKey(edge.to, edge.from))) return []
    const [a, b] = [nodes.get(edge.from)!, nodes.get(edge.to)!]
    const [leaves, reaches] = sidesOf(a, b, across)
    return [
      { edge, node: a, side: leaves, other: b, leaves: true },
      { edge, node: b, side: reaches, other: a, leaves: false },
    ]
  })
}

/** `frames`: those that have their places; the labels keep off their borders. */
export function drawWires(diagram: Diagram, frames: Frame[] = []): Wire[] {
  const rooms = roomsOf(diagram)
  const alone = [...diagram.edges.values()].map((e) => wireOf(e, diagram, rooms))
  const arcs = arcsAround(
    alone.filter((way) => 'inWay' in way),
    rooms,
  )
  // an arc that still runs behind nodes, where both its sides are full: the straight way, when fewer are in that
  const bare: Rooms = new Map([...diagram.nodes.values()].map((n) => [n, n]))
  const anyway = new Set<DiagramEdge>()
  for (const way of alone) {
    if (!('inWay' in way)) continue
    const arc = arcs.get(way.edge)!
    const behind = nodesOn(arcCurve(arc.start, arc.end, arc.side, arc.apex), way.a, way.b, bare).length
    const straight = behind ? wireOf(way.edge, diagram, bare) : way
    if (!('inWay' in straight) || straight.inWay.length < behind) anyway.add(way.edge)
  }
  const straight = alone.filter((way) => !('inWay' in way) || anyway.has(way.edge))
  const ports = portsOf(
    endsAtSides(
      straight.map((way) => way.edge),
      diagram,
    ),
  )
  const wires = alone.map((way): Wire => {
    const { edge } = way
    if ('inWay' in way && !anyway.has(edge)) return arcWire(edge, arcs.get(edge)!)
    // its own point at each end; at one end only, or in the middle, when the way from there would run behind a node
    const port = ports.get(edge)
    const tried = port ? [port, { from: port.from, to: 0 }, { from: 0, to: port.to }] : []
    for (const one of tried) {
      const moved = wireOf(edge, diagram, rooms, one)
      if (!('inWay' in moved)) return moved
    }
    if (!('inWay' in way)) return way
    // the straight way behind nodes: no point of its own that leads it behind more of them
    const behind = (one?: Port) => {
      const found = wireOf(edge, diagram, bare, one)
      return 'inWay' in found ? found.inWay.length : 0
    }
    const least = behind()
    return wireOf(
      edge,
      diagram,
      bare,
      tried.find((one) => behind(one) <= least),
      true,
    ) as Wire
  })
  clearLabels(wires, diagram, frames)
  return wires
}

/** An edge that goes around nodes, with the room it takes. */
export type Arc = Wire & { room: Box }
