/** An edge whose straight way would run behind other nodes goes around them in an arc. */
import { boxOfPoints, centreOf, grown, type Box, type Point } from './box.js'
import type { DiagramEdge } from './edges.js'
import { roomOf, type DiagramNode } from './nodes.js'
import type { Diagram } from './ranks.js'
import { onSide, type Side } from './sides.js'
import { textWidth } from './text.js'

/** A curve by its ends and the two points that pull it. */
export type Curve = [Point, Point, Point, Point]

const STEPS = 24

function pointsOn([s, c1, c2, t]: Curve): Point[] {
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const [u, v] = [i / STEPS, 1 - i / STEPS]
    const at = (k: 0 | 1) => v * v * v * s[k] + 3 * v * v * u * c1[k] + 3 * v * u * u * c2[k] + u * u * u * t[k]
    return [at(0), at(1)]
  })
}

/** How near a line may come to a node. */
const NEAR = { left: 6, right: 6, top: 6, bottom: 6 }

const within = ([x, y]: Point, b: Box) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h

const boxesOn = (curve: Curve, boxes: Box[]): Box[] => {
  const points = pointsOn(curve)
  return boxes.filter((box) => points.some((p) => within(p, box)))
}

/** A node with its loop and the room a line keeps from it. */
const roomAround = (n: DiagramNode): Box => grown(roomOf(n), NEAR)

/** The nodes among `others` that the curve runs behind, or closer to than it should. */
export function nodesOn(curve: Curve, others: DiagramNode[]): DiagramNode[] {
  const points = pointsOn(curve)
  return others.filter((n) => points.some((p) => within(p, roomAround(n))))
}

/** An edge whose straight way is blocked. */
export interface Blocked {
  edge: DiagramEdge
  a: DiagramNode
  b: DiagramNode
  /** It would leave to the left or right: its arc goes above or below. Else beside. */
  sideways: boolean
  inWay: DiagramNode[]
}

export interface Arc {
  /** The side of both nodes it stands on. */
  side: Side
  start: Point
  end: Point
  /** How far out it goes: y for one above or below, x for one beside. */
  apex: number
}

/** An arc with its label (at the apex, outside) and the room the two take. */
export interface PlacedArc extends Arc {
  label: Point
  room: Box
}

const OUT: Record<Side, -1 | 1> = { top: -1, left: -1, bottom: 1, right: 1 }
const upright = (side: Side) => side === 'top' || side === 'bottom'
/** Along which axis its two feet are apart: 0 is x. */
const axisOf = (side: Side) => (upright(side) ? 0 : 1)

/** The curve of an arc between two points on the same side of their nodes; its middle is at the apex. */
export function arcCurve(s: Point, t: Point, side: Side, apex: number): Curve {
  const k = 1 - axisOf(side)
  const pull = (8 * apex - s[k]! - t[k]!) / 6
  return upright(side) ? [s, [s[0], pull], [t[0], pull], t] : [s, [pull, s[1]], [pull, t[1]], t]
}

/** How far the side of a box is out. */
function edgeOf(b: Box, side: Side): number {
  if (upright(side)) return side === 'top' ? b.y : b.y + b.h
  return side === 'left' ? b.x : b.x + b.w
}

/** Where it leaves and arrives: a quarter from the middle of the side, towards the other node. */
function feetOf(side: Side, a: DiagramNode, b: DiagramNode): [Point, Point] {
  const [k, size] = upright(side) ? ([0, 'w'] as const) : ([1, 'h'] as const)
  const toward = Math.sign(centreOf(b)[k] - centreOf(a)[k]) || 1
  return [onSide(a, side, (toward * a[size]) / 4), onSide(b, side, (-toward * b[size]) / 4)]
}

/** How far an arc is from what it goes around. */
const LIFT = 16

/** An arc on one side that goes out past everything in `around`. */
function arcOn(side: Side, a: DiagramNode, b: DiagramNode, around: Box[]): Arc {
  const [start, end] = feetOf(side, a, b)
  const [k, out] = [1 - axisOf(side), OUT[side]]
  const reach = [start[k]! + out * NEAR.top, end[k]! + out * NEAR.top, ...around.map((box) => edgeOf(box, side))]
  return { side, start, end, apex: out * (Math.max(...reach.map((at) => out * at)) + LIFT) }
}

/** Whether a node has its loop on this side. */
const loopOn = (n: DiagramNode, side: Side) => n.past[side] > 0

/**
 * The arc on one side: out past `around`, and further until no node is in its way. `blocked` counts the nodes that
 * still are (one right above its foot stays there) and the loops of its two nodes on that side.
 */
function clearArc(side: Side, { a, b }: Blocked, around: Box[], nodes: Box[]): { arc: Arc; blocked: number } {
  const past = [...around]
  for (let round = 0; ; round++) {
    const arc = arcOn(side, a, b, past)
    const hit = boxesOn(arcCurve(arc.start, arc.end, side, arc.apex), nodes)
    const more = hit.filter((box) => !past.includes(box))
    if (!more.length || round === 6) return { arc, blocked: hit.length + [a, b].filter((n) => loopOn(n, side)).length }
    past.push(...more)
  }
}

/** The arcs already there on this side that lie between the feet of a new one: it goes around them and their labels. */
function arcsWithin(side: Side, { a, b }: Blocked, placed: PlacedArc[]): Box[] {
  const k = axisOf(side)
  const range = (points: Point[]) => [Math.min(...points.map((p) => p[k]!)), Math.max(...points.map((p) => p[k]!))]
  const [from, to] = range(feetOf(side, a, b))
  return placed
    .filter((arc) => arc.side === side)
    .filter((arc) => {
      const [first, last] = range([arc.start, arc.end])
      return first! >= from! - 1 && last! <= to! + 1
    })
    .map((arc) => arc.room)
}

function withRoom(arc: Arc, edge: DiagramEdge): PlacedArc {
  const { side } = arc
  const points = pointsOn(arcCurve(arc.start, arc.end, side, arc.apex))
  const label = points[STEPS / 2]!
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  if (edge.label) {
    const [w, out] = [textWidth(edge.label, 12) * 1.15, OUT[side]]
    if (upright(side)) {
      xs.push(label[0] - w / 2, label[0] + w / 2)
      ys.push(label[1] + out * 22)
    } else {
      xs.push(label[0] + out * (w + 10))
      ys.push(label[1] - 10, label[1] + 10)
    }
  }
  return { ...arc, label, room: grown(boxOfPoints(xs, ys), { left: 4, right: 4, top: 4, bottom: 4 }) }
}

/**
 * One that leaves sideways goes above or below, one that leaves up or down goes beside. An edge back takes the first
 * side, one forward the second, so that the two of a pair part; the other side is taken when it is freer.
 */
function arcFor(job: Blocked, rooms: Map<DiagramNode, Box>, placed: PlacedArc[]): PlacedArc {
  const { a, b, sideways } = job
  const k = sideways ? 0 : 1
  const back = centreOf(b)[k] < centreOf(a)[k]
  const sides: Side[] = sideways ? ['top', 'bottom'] : ['right', 'left']
  const nodes = [...rooms].filter(([n]) => n !== a && n !== b).map(([, room]) => room)
  const inWay = job.inWay.map((n) => rooms.get(n)!)
  const [first, second] = (back ? sides : sides.toReversed()).map((side) =>
    clearArc(side, job, [...inWay, ...arcsWithin(side, job, placed)], nodes),
  )
  return withRoom((second!.blocked < first!.blocked ? second! : first!).arc, job.edge)
}

/** The arcs for the edges whose straight way is blocked: the short ones first, the longer ones around them. */
export function arcsAround(blocked: Blocked[], { nodes }: Diagram): Map<DiagramEdge, PlacedArc> {
  const rooms = new Map([...nodes.values()].map((n) => [n, roomAround(n)]))
  const far = ({ a, b, sideways }: Blocked) => Math.abs(centreOf(b)[sideways ? 0 : 1] - centreOf(a)[sideways ? 0 : 1])
  const arcs = new Map<DiagramEdge, PlacedArc>()
  for (const job of blocked.toSorted((one, other) => far(one) - far(other)))
    arcs.set(job.edge, arcFor(job, rooms, [...arcs.values()]))
  return arcs
}
