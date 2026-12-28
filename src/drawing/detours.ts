/** An edge whose straight way would run behind other nodes goes around them in an arc. */
import { boxOfPoints, centreOf, grown, type Box, type Point } from './box.js'
import { boxesOn, NEAR, pointAt, pointsOn, type Curve, type Rooms } from './curves.js'
import type { DiagramEdge } from './edges.js'
import type { DiagramNode } from './nodes.js'
import { onSide, type Side } from './sides.js'
import { textWidth } from './text.js'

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
  a: DiagramNode
  b: DiagramNode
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

/** Between the feet of two arcs on one side of a node. */
const FOOT = 10

/**
 * Where it leaves and arrives: a quarter from the middle of the side, towards the other node. Where an arc to that
 * side stands already, it is a shorter one: this one stands nearer the middle, so that the two do not cross.
 */
function feetOf(side: Side, { a, b }: Blocked, placed: PlacedArc[]): [Point, Point] {
  const [k, size] = upright(side) ? ([0, 'w'] as const) : ([1, 'h'] as const)
  const way = (from: DiagramNode, to: DiagramNode) => Math.sign(centreOf(to)[k] - centreOf(from)[k]) || 1
  const foot = (n: DiagramNode, other: DiagramNode): Point => {
    const toward = way(n, other)
    const there = placed.filter(
      (arc) =>
        arc.side === side && ((arc.a === n && way(n, arc.b) === toward) || (arc.b === n && way(n, arc.a) === toward)),
    )
    return onSide(n, side, toward * Math.max(0, n[size] / 4 - FOOT * there.length))
  }
  return [foot(a, b), foot(b, a)]
}

/** How far an arc is from what it goes around. */
const LIFT = 16

/** An arc on one side that goes out past everything in `around`, and `more` px further. */
function arcOn(side: Side, [start, end]: [Point, Point], around: Box[], more = 0): Arc {
  const [k, out] = [1 - axisOf(side), OUT[side]]
  const reach = [start[k]! + out * NEAR.top, end[k]! + out * NEAR.top, ...around.map((box) => edgeOf(box, side))]
  return { side, start, end, apex: out * (Math.max(...reach.map((at) => out * at)) + LIFT + more) }
}

/** What an arc on one side has to do with. */
interface Beside {
  /** What it goes around in any case. */
  around: Box[]
  /** All the nodes but its own two. */
  nodes: Box[]
  /** How many arcs it crosses there. */
  crossed: number
}

/** Whether a node has its loop on this side. */
const loopOn = (n: DiagramNode, side: Side) => n.past[side] > 0

/**
 * The arc on one side: out past `around`, and further until no node is in its way: past those it meets, and higher
 * when it still cuts the corner of one. `blocked` counts the nodes that stay in its way whatever it does (one right
 * above its foot), the loops of its two nodes on that side, and `crossed`.
 */
function clearArc(side: Side, { a, b }: Blocked, feet: [Point, Point], { around, nodes, crossed }: Beside) {
  const loops = [a, b].filter((n) => loopOn(n, side)).length + crossed
  const past = [...around]
  let [higher, hits] = [0, 0]
  for (let round = 0; round < 8 && higher <= 3 * LIFT; round++) {
    const arc = arcOn(side, feet, past, higher)
    const hit = boxesOn(arcCurve(arc.start, arc.end, side, arc.apex), nodes)
    if (!hit.length) return { arc, blocked: loops }
    const more = hit.filter((box) => !past.includes(box))
    past.push(...more)
    if (!more.length) higher += LIFT
    hits = hit.length
  }
  // no height helps: the lowest one is as good as any
  return { arc: arcOn(side, feet, past), blocked: hits + loops }
}

/**
 * The arcs already there on one side, seen from a new one. Those `within` lie between its feet: it goes around them
 * and their labels. Those `across` begin between its feet and end outside, or the other way round: the two cross.
 */
function arcsBeside(side: Side, feet: [Point, Point], placed: PlacedArc[]): { within: Box[]; across: number } {
  const k = axisOf(side)
  const range = (points: Point[]) => [Math.min(...points.map((p) => p[k]!)), Math.max(...points.map((p) => p[k]!))]
  const [from, to] = range(feet) as [number, number]
  const within: Box[] = []
  let across = 0
  for (const arc of placed.filter((other) => other.side === side)) {
    const [first, last] = range([arc.start, arc.end]) as [number, number]
    // feet at one node are a little apart: that is still one place
    if (first >= from - 1 && last <= to + 1) within.push(arc.room)
    else if (first < to - 1 && last > from + 1 && !(first <= from + 1 && last >= to - 1)) across++
  }
  return { within, across }
}

function withRoom(arc: Arc, { edge, a, b }: Blocked): PlacedArc {
  const { side } = arc
  const curve = arcCurve(arc.start, arc.end, side, arc.apex)
  const [points, label] = [pointsOn(curve), pointAt(curve, 0.5)]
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
  return { ...arc, a, b, label, room: grown(boxOfPoints(xs, ys), { left: 4, right: 4, top: 4, bottom: 4 }) }
}

/**
 * One that leaves sideways goes above or below, one that leaves up or down goes beside. An edge back takes the first
 * side, one forward the second, so that the two of a pair part; the other side is taken when it is freer: when fewer
 * nodes stay in the way there, or fewer arcs are crossed.
 */
function arcFor(job: Blocked, rooms: Rooms, placed: PlacedArc[]): PlacedArc {
  const { a, b, sideways } = job
  const k = sideways ? 0 : 1
  const back = centreOf(b)[k] < centreOf(a)[k]
  const sides: Side[] = sideways ? ['top', 'bottom'] : ['right', 'left']
  const nodes = [...rooms].filter(([n]) => n !== a && n !== b).map(([, room]) => room)
  const inWay = job.inWay.map((n) => rooms.get(n)!)
  const [first, second] = (back ? sides : sides.toReversed()).map((side) => {
    const feet = feetOf(side, job, placed)
    const { within, across } = arcsBeside(side, feet, placed)
    return clearArc(side, job, feet, { around: [...inWay, ...within], nodes, crossed: across })
  })
  return withRoom((second!.blocked < first!.blocked ? second! : first!).arc, job)
}

/** The arcs for the edges whose straight way is blocked: the short ones first, the longer ones around them. */
export function arcsAround(blocked: Blocked[], rooms: Rooms): Map<DiagramEdge, PlacedArc> {
  const far = ({ a, b, sideways }: Blocked) => Math.abs(centreOf(b)[sideways ? 0 : 1] - centreOf(a)[sideways ? 0 : 1])
  const arcs = new Map<DiagramEdge, PlacedArc>()
  for (const job of blocked.toSorted((one, other) => far(one) - far(other)))
    arcs.set(job.edge, arcFor(job, rooms, [...arcs.values()]))
  return arcs
}
