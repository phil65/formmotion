/**
 * The other way to place a diagram: pele's layered layout. It orders the nodes of a rank so that few edges cross,
 * keeps long edges and labels clear of nodes, and gives every edge its way; here it is fed and read.
 */
import { boxAround, boxOfPoints, grown, NONE, type Box, type Point } from './box.js'
import type { Canvas } from './canvas.js'
import type { DiagramEdge } from './edges.js'
import { FRAME, holdRooms, type Frame } from './groups.js'
import { hasCaptions, hasTitle, type Obj } from './input.js'
import { PAD, sizeNodes } from './layout.js'
import { isRound, type DiagramNode } from './nodes.js'
import { ranksFromEdges, readingOrder, type Diagram } from './ranks.js'
import { pastOf } from './self-loops.js'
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
  /** The nodes by rank as a reader counts them (one behind the last that points at it), in the order they stand. */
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
  /** What all of it takes, as the drawing counts it: nodes with their loops, frames, edges and labels. */
  width: number
  height: number
}

/** What each edge and its label take. */
function roomsOf(cedges: CEdge[]): Box[] {
  return cedges.flatMap(({ route, labelX, labelY, labelW, labelH }) => {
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
}

/** Between a frame and what reaches past its nodes along the flow. */
const AIR = { left: 6, right: 6, top: 6, bottom: 6 }

const boxOf = ({ x, y }: CNode, w: number, h: number): Box => ({ x: x - w / 2, y: y - h / 2, w, h })

function place(list: DiagramNode[], frames: Frame[], { edges, across }: Diagram, seps: typeof SEPS): Placed {
  const at = new Map(list.map((n, i) => [n.id, i]))
  const parent = (of: DiagramNode[], self = false) => {
    const i = self ? frames.findIndex((frame) => frame.of === of) : frameAround(of, frames)
    return i < 0 ? -1 : list.length + i
  }
  const cnodes = list.map((n, i) => {
    // a loop or a note needs room beside its node: on both sides, so that the node stays in the middle of its place.
    // Only across the flow: along it the edges begin at the node
    const [wide, high] = across
      ? [0, 2 * Math.max(n.past.top, n.past.bottom)]
      : [2 * Math.max(n.past.left, n.past.right), 0]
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
  compoundLayout(cnodes, cedges, across ? 'LR' : 'TB', opt)
  const boxes = [
    ...list.map((n, i) => grown(boxOf(cnodes[i]!, n.w, n.h), n.past)),
    ...frames.map((_, i) => cnodes[list.length + i]!).map((c) => boxOf(c, c.w, c.h)),
    ...roomsOf(cedges),
  ]
  const all = boxes.length ? boxAround(boxes) : { w: 0, h: 0 }
  return { cnodes, cedges, width: all.w, height: all.h }
}

/**
 * The nodes that stand in one rank of the layout: those of one frame (or of none) that share most of their stretch
 * along the flow. A frame is laid out by itself, so its ranks are its own.
 */
function standingRanks(list: DiagramNode[], { cnodes }: Placed, across: boolean): DiagramNode[][] {
  const [along, length] = across ? (['x', 'w'] as const) : (['y', 'h'] as const)
  const startOf = (i: number) => cnodes[i]![along] - list[i]![length] / 2
  const levels = new Map<number, number[]>()
  list.forEach((_, i) => levels.set(cnodes[i]!.parent, [...(levels.get(cnodes[i]!.parent) ?? []), i]))
  const ranks: { start: number; end: number; row: number[] }[][] = []
  for (const level of levels.values()) {
    const found: (typeof ranks)[number] = []
    for (const i of level.toSorted((a, b) => startOf(a) - startOf(b))) {
      const [start, end] = [startOf(i), startOf(i) + list[i]![length]]
      const last = found.at(-1)
      // more than half of the shorter of the two lies in the other
      if (last && 2 * (Math.min(end, last.end) - start) > Math.min(end - start, last.end - last.start)) {
        last.row.push(i)
        last.end = Math.max(last.end, end)
      } else found.push({ start, end, row: [i] })
    }
    ranks.push(found)
  }
  return ranks.flat().map(({ row }) => row.map((i) => list[i]!))
}

/** The room there is for the diagram inside a drawing of this size; frames that come afterwards take some of it. */
function roomIn(d: Obj, size: Canvas, loose: boolean): Canvas {
  const frame = loose ? FRAME : NONE
  const height = size.height - 2 * PAD - (hasTitle(d) ? 56 : 0) - (hasCaptions(d) ? 36 : 0)
  return { width: size.width - 2 * PAD - frame.left - frame.right, height: height - frame.top - frame.bottom }
}

const GAPS = ['node', 'rank'] as const
const within = (gap: (typeof GAPS)[number], value: number) =>
  Math.max(LEAST * SEPS[gap], Math.min(MOST[gap] * SEPS[gap], value))

/**
 * The layout with the gaps that fill the room. How much a gap adds is read off a second layout with wider ones; a
 * gap also moves the other side a little, and not evenly, so what is then too much is taken back.
 */
function fitted(list: DiagramNode[], frames: Frame[], diagram: Diagram, room: Canvas): Placed {
  const twice = { node: 2 * SEPS.node, rank: 2 * SEPS.rank }
  const [first, wide] = [place(list, frames, diagram, SEPS), place(list, frames, diagram, twice)]
  // the gap between nodes counts across the flow, the one between ranks along it
  const sides = diagram.across ? (['height', 'width'] as const) : (['width', 'height'] as const)
  const perPx = GAPS.map((gap, i) => (wide[sides[i]!] - first[sides[i]!]) / SEPS[gap])
  const moved = (from: typeof SEPS, by: (i: number) => number): typeof SEPS => ({
    node: within('node', from.node + by(0)),
    rank: within('rank', from.rank + by(1)),
  })
  let seps = moved(SEPS, (i) => (perPx[i]! > 0 ? (room[sides[i]!] - first[sides[i]!]) / perPx[i]! : 0))
  let placed = place(list, frames, diagram, seps)
  const over = (i: number) => placed[sides[i]!] - room[sides[i]!]
  for (let round = 0; round < 4 && (over(0) > 0.01 || over(1) > 0.01); round++) {
    const next = moved(seps, (i) => (over(i) > 0.01 ? -over(i) / Math.max(1, perPx[i]!) : 0))
    if (next.node === seps.node && next.rank === seps.rank) break
    seps = next
    placed = place(list, frames, diagram, seps)
  }
  const fits = (p: Placed) => p.width <= room.width + 0.01 && p.height <= room.height + 0.01
  return !fits(placed) && fits(first) ? first : placed
}

/**
 * Places the nodes and the frames, and finds the way of each edge. `size` is what the drawing is asked to fill.
 */
export function layOutLayered(d: Obj, size: Canvas | undefined, diagram: Diagram, frames: Frame[]): Layered {
  const { nodes, edges, across } = diagram
  // in reading order: a circle is cut where its reader would say it ends, as the layout walks them in this order
  const list = readingOrder(nodes, edges).map((id) => nodes.get(id)!)
  const kept = nested(frames)
  // the ranks a reader counts: no edge stays inside one, so a loop finds its side free
  const ranks = ranksFromEdges(nodes, edges)
  ranks.forEach((row, r) => row.forEach((n) => (n.rank = r)))
  sizeNodes(diagram)
  // the nodes of a rank are as wide (or as high) as the largest of them, like in the other layout
  for (const row of standingRanks(list, place(list, kept, diagram, SEPS), across)) {
    const side = across ? 'w' : 'h'
    const most = Math.max(...row.map((n) => n[side]))
    for (const n of row) if (!isRound(n)) n[side] = most
  }
  for (const n of list) n.past = pastOf(n, diagram)
  const loose = frames.filter((frame) => !kept.includes(frame))
  const room = size && roomIn(d, size, loose.length > 0)
  const placed = room ? fitted(list, kept, diagram, room) : place(list, kept, diagram, SEPS)
  list.forEach((n, i) => Object.assign(n, { x: placed.cnodes[i]!.x - n.w / 2, y: placed.cnodes[i]!.y - n.h / 2 }))
  kept.forEach((frame, i) => {
    const c = placed.cnodes[list.length + i]!
    Object.assign(frame.box, boxOf(c, c.w, c.h))
  })
  holdRooms(kept, kept, nodes, AIR)
  const cross = across ? 'y' : 'x'
  const routes = new Map(
    [...edges.values()].map((e, i) => {
      const { route, labelX, labelY } = placed.cedges[i]!
      return [e, { route, label: [labelX, labelY] as Point }]
    }),
  )
  const anchor = list[0] && { node: list[0], at: [list[0].x, list[0].y] as Point }
  const standing = ranks.map((row) => row.toSorted((a, b) => a[cross] - b[cross]))
  return { ranks: standing, routes, rooms: roomsOf(placed.cedges), anchor, loose }
}
