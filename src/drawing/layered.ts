/**
 * The other way to place a diagram: pele's layered layout. It orders the nodes of a rank so that few edges cross,
 * keeps long edges and labels clear of nodes, and gives every edge its way; here it is fed and read.
 */
import { boxOfPoints, type Box, type Point } from './box.js'
import type { Canvas } from './canvas.js'
import type { DiagramEdge } from './edges.js'
import { FRAME, type Frame } from './groups.js'
import { hasCaptions, hasTitle, type Obj } from './input.js'
import { PAD, sizeNodes } from './layout.js'
import { isRound, type DiagramNode } from './nodes.js'
import { readingOrder, type Diagram } from './ranks.js'
import { textWidth } from './text.js'
import { cnode, compoundLayout, type CEdge, type CNode } from '../vendor/pele/compound.js'

/** Between the nodes of a rank and between two ranks; a `size` spreads them or brings them nearer, this far. */
const SEPS = { node: 28, rank: 56 }
const MOST = { node: 2.6, rank: 4 }
const LEAST = 0.6
/** The room the label of an edge gets on its line. */
const labelBox = (label: string): [number, number] => [textWidth(label, 12) * 1.15 + 12, 20]

/** The way of one edge, as the layout gives it. */
export interface Route {
  /** x, y and the axis the edge arrives along (0 down, 1 sideways), point after point. */
  route: number[]
  label: Point
}

export interface Layered {
  /** The nodes by rank, in the order they stand. */
  ranks: DiagramNode[][]
  routes: Map<DiagramEdge, Route>
  /** What the edges and their labels take, where the nodes stand now. */
  rooms: Box[]
  /** A node and where it stood when the routes were made: they move with it. */
  anchor?: { node: DiagramNode; at: Point }
  /** The frames that the layout did not place: one that shares only some of its nodes with another. */
  loose: Frame[]
}

/** How much of a side the edges may share out: none of the round ends. */
function spanOf(n: DiagramNode, across: boolean): number {
  const side = across ? n.h : n.w
  if (isRound(n)) return 0
  return Math.max(0, n.shape === 'pill' ? (across ? 0 : n.w - n.h) : side - 20)
}

/** The frames that lie inside each other or apart: these the layout keeps together, each with its nodes only. */
function nested(frames: Frame[]): Frame[] {
  const kept: Frame[] = []
  for (const frame of frames) {
    const fits = kept.every((other) => {
      const shared = frame.of.filter((n) => other.of.includes(n)).length
      const within = shared === frame.of.length || shared === other.of.length
      return !shared || (within && frame.of.length !== other.of.length)
    })
    if (fits) kept.push(frame)
  }
  return kept
}

/** The smallest of the frames that holds all of `of`, and more than that. */
function frameAround(of: DiagramNode[], frames: Frame[]): number {
  let best = -1
  frames.forEach((frame, i) => {
    if (frame.of.length <= of.length || !of.every((n) => frame.of.includes(n))) return
    if (best < 0 || frame.of.length < frames[best]!.of.length) best = i
  })
  return best
}

interface Placed {
  /** The nodes first, then the frames. */
  cnodes: CNode[]
  cedges: CEdge[]
  width: number
  height: number
}

function place(list: DiagramNode[], frames: Frame[], { edges, across }: Diagram, seps: typeof SEPS): Placed {
  const at = new Map(list.map((n, i) => [n.id, i]))
  const parent = (of: DiagramNode[], self = false) => {
    const i = self ? frames.findIndex((frame) => frame.of === of) : frameAround(of, frames)
    return i < 0 ? -1 : list.length + i
  }
  const cnodes = list.map((n, i) => {
    // a loop needs room beside its node: on both sides, so that the node stays in the middle of its place
    const [wide, high] = across ? [0, 2 * n.past.top] : [2 * Math.max(n.past.left, n.past.right), 0]
    const inside = frames.filter((frame) => frame.of.includes(n)).toSorted((a, b) => a.of.length - b.of.length)[0]
    return { ...cnode(n.w + wide, n.h + high, inside ? parent(inside.of, true) : -1), seq: i, span: spanOf(n, across) }
  })
  for (const frame of frames) {
    const pads = { padX: FRAME.left, padTop: FRAME.top, padBottom: FRAME.bottom }
    const minW = textWidth(frame.label, 12) * 1.15 + 2 * FRAME.left
    const seq = Math.min(...frame.of.map((n) => at.get(n.id)!))
    cnodes.push({ ...cnode(0, 0, parent(frame.of)), isGroup: true, ...pads, minW, seq })
  }
  const cedges: CEdge[] = [...edges.values()].map((e) => {
    const [labelW, labelH] = e.label && e.from !== e.to ? labelBox(e.label) : [0, 0]
    return { src: at.get(e.from)!, dst: at.get(e.to)!, minlen: 1, labelW, labelH, route: [], labelX: 0, labelY: 0 }
  })
  const opt = { nodeSep: seps.node, edgeSep: 16, rankSep: seps.rank, portSep: 20, headRoom: 8 }
  return { cnodes, cedges, ...compoundLayout(cnodes, cedges, across ? 'LR' : 'TB', opt) }
}

/** The nodes by where they stand along the flow: one rank is all that share most of their stretch of it. */
function ranksOf(list: DiagramNode[], { cnodes }: Placed, across: boolean): DiagramNode[][] {
  const [along, cross, length] = across ? (['x', 'y', 'w'] as const) : (['y', 'x', 'h'] as const)
  const startOf = (i: number) => cnodes[i]![along] - list[i]![length] / 2
  const ranks: { start: number; end: number; row: number[] }[] = []
  for (const i of list.map((_, k) => k).toSorted((a, b) => startOf(a) - startOf(b))) {
    const [start, end] = [startOf(i), startOf(i) + list[i]![length]]
    const last = ranks.at(-1)
    // more than half of the shorter of the two lies in the other
    if (last && 2 * (Math.min(end, last.end) - start) > Math.min(end - start, last.end - last.start)) {
      last.row.push(i)
      last.end = Math.max(last.end, end)
    } else ranks.push({ start, end, row: [i] })
  }
  return ranks.map(({ row }) => row.toSorted((a, b) => cnodes[a]![cross] - cnodes[b]![cross]).map((i) => list[i]!))
}

/** The room there is for the diagram inside a drawing of this size. */
function roomIn(d: Obj, size: Canvas): Canvas {
  const height = size.height - 2 * PAD - (hasTitle(d) ? 56 : 0) - (hasCaptions(d) ? 36 : 0)
  return { width: size.width - 2 * PAD, height }
}

/** The gaps that fill the room: how much a gap adds is read off a second layout with wider ones. */
function sepsFor(list: DiagramNode[], frames: Frame[], diagram: Diagram, room: Canvas): typeof SEPS {
  const twice = { node: 2 * SEPS.node, rank: 2 * SEPS.rank }
  const [first, wide] = [place(list, frames, diagram, SEPS), place(list, frames, diagram, twice)]
  const sides = diagram.across ? (['height', 'width'] as const) : (['width', 'height'] as const)
  const [node, rank] = (['node', 'rank'] as const).map((gap, i) => {
    const perPx = (wide[sides[i]!] - first[sides[i]!]) / SEPS[gap]
    const more = perPx > 0 ? (room[sides[i]!] - first[sides[i]!]) / perPx : 0
    return Math.max(LEAST * SEPS[gap], Math.min(MOST[gap] * SEPS[gap], SEPS[gap] + more))
  })
  return { node: node!, rank: rank! }
}

/**
 * Places the nodes and the frames, and finds the way of each edge. `size` is what the drawing is asked to fill.
 */
export function layOutLayered(d: Obj, size: Canvas | undefined, diagram: Diagram, frames: Frame[]): Layered {
  const { nodes, edges, across } = diagram
  // in reading order: a circle is cut where its reader would say it ends, as the layout walks them in this order
  const list = readingOrder(nodes, edges).map((id) => nodes.get(id)!)
  const kept = nested(frames)
  sizeNodes(diagram)
  // the nodes of a rank are as wide (or as high) as the largest of them, like in the other layout
  for (const row of ranksOf(list, place(list, kept, diagram, SEPS), across)) {
    const side = across ? 'w' : 'h'
    const most = Math.max(...row.map((n) => n[side]))
    for (const n of row) if (!isRound(n)) n[side] = most
  }
  const placed = place(list, kept, diagram, size ? sepsFor(list, kept, diagram, roomIn(d, size)) : SEPS)
  list.forEach((n, i) => {
    n.x = placed.cnodes[i]!.x - n.w / 2
    n.y = placed.cnodes[i]!.y - n.h / 2
  })
  kept.forEach((frame, i) => {
    const { x, y, w, h } = placed.cnodes[list.length + i]!
    Object.assign(frame.box, { x: x - w / 2, y: y - h / 2, w, h })
  })
  const ranks = ranksOf(list, placed, across)
  ranks.forEach((row, r) => row.forEach((n) => (n.rank = r)))
  const routes = new Map(
    [...edges.values()].map((e, i) => {
      const { route, labelX, labelY } = placed.cedges[i]!
      return [e, { route, label: [labelX, labelY] as Point }]
    }),
  )
  const rooms = placed.cedges.flatMap(({ route, labelX, labelY, labelW, labelH }) => {
    if (!route.length) return []
    const points = Array.from({ length: route.length / 3 }, (_, k): Point => [route[3 * k]!, route[3 * k + 1]!])
    const label: Point[] = [-1, 1].map((sign) => [labelX + (sign * labelW) / 2, labelY + (sign * labelH) / 2])
    const all = labelW ? [...points, ...label] : points
    return [
      boxOfPoints(
        all.map(([x]) => x),
        all.map(([, y]) => y),
      ),
    ]
  })
  const loose = frames.filter((frame) => !kept.includes(frame))
  const anchor = list[0] && { node: list[0], at: [list[0].x, list[0].y] as Point }
  return { ranks, routes, rooms, anchor, loose }
}
