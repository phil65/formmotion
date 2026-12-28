/** Where the nodes go. Each function writes into the boxes of the nodes it is given. */
import type { Sides } from './box.js'
import type { Canvas } from './canvas.js'
import { edgeKey } from './edges.js'
import { FRAME, type Frame } from './groups.js'
import { hasCaptions, hasTitle, type Obj } from './input.js'
import { DOT, isRound, type DiagramNode } from './nodes.js'
import { isGap, type Diagram } from './ranks.js'
import { pastOf } from './self-loops.js'
import { textWidth } from './text.js'

/** Room between the diagram and the edge of the drawing. */
export const PAD = 32
/** Between two columns, and between the nodes of one. */
const COLUMN_GAP = 84
const COLUMN_NODE_GAP = 20
/** Between two rows, and between the nodes of one. */
const ROW_GAP = 64
const ROW_NODE_GAP = 28
/** Where the size asked for is smaller than that: the least between two columns, and between two rows. */
const TIGHT = { column: 48, row: 40 }
/** Which way the gaps are at their least: the size leaves no more room that way. */
interface Tight {
  x: boolean
  y: boolean
}
/** Next to a dot: room for a short arrow between two of one column, and less between two columns or rows. */
const DOT_NODE_GAP = 36
const DOT_GAP = 44
const dots = (nodes: DiagramNode[]) => nodes.length > 0 && nodes.every((n) => n.shape === 'dot')
/** Between two frames, or a frame and a node: in one rank, and from rank to rank. */
const FRAME_GAP = 12
const FRAME_RANK_GAP = 24

/** What the frames around the nodes take of the room between them. */
interface Framing {
  /** Between two nodes that stand next to each other in a rank: the frames around only one of the two. */
  between(first: DiagramNode, second: DiagramNode): number
  /** Past a node towards the next rank on that side: the frames that end with its rank. */
  ends(n: DiagramNode, side: keyof Sides): number
  /** Past a node on each side, if every frame around it ended there. */
  around(n: DiagramNode): Sides
}

function framingOf(frames: Frame[], placed: DiagramNode[][], across: boolean): Framing {
  const [flow, aside] = across ? (['left', 'right'] as const) : (['top', 'bottom'] as const)
  const [before, after] = across ? (['top', 'bottom'] as const) : (['left', 'right'] as const)
  const ranks = new Map(frames.map((frame) => [frame, frame.of.map((n) => n.rank)]))
  const total = (found: Frame[], side: keyof Sides) => found.length * FRAME[side]
  // an empty place lies in a frame that has nodes on both sides of it in its rank
  const around = new Map<DiagramNode, Frame[]>()
  for (const rank of placed)
    rank.forEach((n, i) => {
      if (!isGap(n)) return
      const [first, second] = [rank.slice(0, i), rank.slice(i + 1)]
      const holds = ({ of }: Frame) => first.some((m) => of.includes(m)) && second.some((m) => of.includes(m))
      around.set(n, frames.filter(holds))
    })
  const has = (frame: Frame, n: DiagramNode) => frame.of.includes(n) || !!around.get(n)?.includes(frame)
  const only = (n: DiagramNode, other: DiagramNode) => frames.filter((frame) => has(frame, n) && !has(frame, other))
  return {
    between: (first, second) => total(only(first, second), after) + total(only(second, first), before),
    ends(n, side) {
      const last = side === flow ? Math.min : side === aside ? Math.max : undefined
      return total(
        frames.filter((frame) => frame.of.includes(n) && last?.(...ranks.get(frame)!) === n.rank),
        side,
      )
    },
    around(n) {
      const count = frames.filter(({ of }) => of.includes(n)).length
      return {
        left: count * FRAME.left,
        right: count * FRAME.right,
        top: count * FRAME.top,
        bottom: count * FRAME.bottom,
      }
    },
  }
}

export function sizeNodes(diagram: Diagram): void {
  for (const n of diagram.nodes.values()) {
    n.h = n.sub ? 58 : 44
    n.w = Math.max(104, Math.ceil(Math.max(textWidth(n.label, 15, true), textWidth(n.sub, 12)) * 1.15) + 36)
    if (n.shape === 'circle') n.w = n.h = Math.max(n.w, n.h)
    if (n.shape === 'dot') n.w = n.h = DOT
    n.past = pastOf(n, diagram)
  }
}

/** The room that the label of an edge from side to side needs between two nodes; `tight` is the label and a little. */
const labelRoom = (label: string, tight: boolean) => textWidth(label, 12) * 1.15 + (tight ? 24 : 56)

/** Before a node of a row, behind the one before it: more when an edge between the two has a label. */
function gapBefore(next: DiagramNode, n: DiagramNode, { edges }: Diagram, framing: Framing, tight: boolean): number {
  // a frame around one of the two holds its loop and its note, and still ends before the other
  const frames = framing.between(n, next)
  const taken = n.past.right + next.past.left + frames + FRAME_GAP
  const between = [edges.get(edgeKey(n.id, next.id)), edges.get(edgeKey(next.id, n.id))]
  const least = dots([n]) || dots([next]) ? DOT_NODE_GAP : ROW_NODE_GAP
  return Math.max(least, taken, ...between.map((e) => (e?.label ? labelRoom(e.label, tight) + frames : 0)))
}

/** The room behind column `r`: more when the label of an edge to the next one needs it, or that of a loop. */
function gapBehind(r: number, { nodes, edges }: Diagram, framing: Framing, tight: boolean): number {
  // a loop behind this column and one before the next stand side by side, and so do the frames that end there
  const of = (rank: number) => [...nodes.values()].filter((n) => n.rank === rank)
  const reach = (rank: number, side: 'left' | 'right') =>
    Math.max(0, ...of(rank).map((n) => n.past[side] + framing.ends(n, side)))
  const least = dots(of(r)) || dots(of(r + 1)) ? DOT_GAP : tight ? TIGHT.column : COLUMN_GAP
  let gap = Math.max(least, reach(r, 'right') + reach(r + 1, 'left') + FRAME_RANK_GAP)
  for (const e of edges.values()) {
    const [from, to] = [nodes.get(e.from)!, nodes.get(e.to)!]
    if (!e.label || Math.min(from.rank, to.rank) !== r || Math.abs(from.rank - to.rank) !== 1) continue
    const [first, second] = from.rank < to.rank ? [from, to] : [to, from]
    gap = Math.max(gap, labelRoom(e.label, tight) + framing.ends(first, 'right') + framing.ends(second, 'left'))
  }
  return gap
}

/**
 * Where the nodes of each rank begin across it: one after the other with the gap before each, each rank in the middle
 * of the longest. The ranks with the most places are a grid, when there are two of them or more: the places with the
 * same number stand in line.
 */
function placesIn(
  ranks: DiagramNode[][],
  ext: 'w' | 'h',
  gap: (n: DiagramNode, i: number, rank: DiagramNode[]) => number,
): Map<DiagramNode, number> {
  const places = new Map<DiagramNode, number>()
  const length = Math.max(0, ...ranks.map((rank) => rank.length))
  const full = ranks.filter((rank) => rank.length === length)
  const grid = full.length > 1 && length > 1 ? full : []
  let end = 0
  for (let i = 0; grid.length && i < length; i++) {
    end += Math.max(...grid.map((rank) => gap(rank[i]!, i, rank)))
    const most = Math.max(...grid.map((rank) => rank[i]![ext]))
    for (const rank of grid) places.set(rank[i]!, end + (most - rank[i]![ext]) / 2)
    end += most
  }
  const rest = ranks.filter((rank) => !grid.includes(rank))
  const totals = rest.map((rank) => rank.reduce((sum, n, i) => sum + gap(n, i, rank) + n[ext], 0))
  const longest = Math.max(end, ...totals)
  // the grid itself, when a shorter rank needs more than it
  for (const rank of grid) for (const n of rank) places.set(n, places.get(n)! + (longest - end) / 2)
  rest.forEach((rank, r) => {
    let at = (longest - totals[r]!) / 2
    for (const [i, n] of rank.entries()) {
      at += gap(n, i, rank)
      places.set(n, at)
      at += n[ext]
    }
  })
  return places
}

function placeColumns(columns: DiagramNode[][], diagram: Diagram, framing: Framing, tight: Tight): void {
  for (const column of columns) {
    // a circle is as wide as it is high: the others do not grow with it
    const w = Math.max(0, ...column.filter((n) => !isRound(n)).map((n) => n.w))
    for (const n of column) if (!isRound(n)) n.w = w
  }
  // the loop of the first one stands above all the others
  const above = (n: DiagramNode, i: number, column: DiagramNode[]) => {
    if (!i) return 0
    const before = column[i - 1]!
    const [taken, frames] = [n.past.top + before.past.bottom, framing.between(before, n)]
    const least = dots([n]) || dots([before]) ? DOT_NODE_GAP : COLUMN_NODE_GAP
    return Math.max(least + taken, frames && taken + frames + FRAME_GAP)
  }
  const places = placesIn(columns, 'h', above)
  let x = 0
  columns.forEach((column, r) => {
    const width = Math.max(...column.map((n) => n.w))
    for (const n of column) {
      n.x = x + (width - n.w) / 2
      n.y = places.get(n)!
    }
    x += width + gapBehind(r, diagram, framing, tight.x)
  })
}

function placeRows(rows: DiagramNode[][], diagram: Diagram, framing: Framing, tight: Tight): void {
  for (const row of rows) {
    const h = Math.max(0, ...row.filter((n) => !isRound(n)).map((n) => n.h))
    for (const n of row) if (!isRound(n)) n.h = h
  }
  const before = (n: DiagramNode, i: number, row: DiagramNode[]) =>
    i ? gapBefore(n, row[i - 1]!, diagram, framing, tight.x) : 0
  const places = placesIn(rows, 'w', before)
  const reach = (row: DiagramNode[], side: 'top' | 'bottom', frames: boolean) =>
    Math.max(0, ...row.map((n) => n.past[side] + (frames ? framing.ends(n, side) : 0)))
  let y = 0
  rows.forEach((row, r) => {
    const height = Math.max(...row.map((n) => n.h))
    for (const n of row) {
      n.x = places.get(n)!
      n.y = y + (height - n.h) / 2
    }
    // the loops above the next row stand between the two, and the frames that end there
    const next = rows[r + 1] ?? []
    const gap = dots(row) || dots(next) ? DOT_GAP : tight.y ? TIGHT.row : ROW_GAP
    y +=
      height +
      Math.max(
        gap + reach(next, 'top', false) + reach(row, 'bottom', false),
        reach(next, 'top', true) + reach(row, 'bottom', true) + FRAME_RANK_GAP,
      )
  })
}

/** One node on the way from left to right, or from top to bottom. */
interface Stop {
  at: number
  /** How far it and its frames reach, before `at` and after it. */
  before: number
  after: number
}

/** How many times as far apart the stops can be, at most `most`, so that all of them fit into the room. */
function spreadOf(stops: Stop[], room: number, most: number): number {
  let spread = most
  for (const a of stops)
    for (const b of stops) if (b.at > a.at) spread = Math.min(spread, (room - a.before - b.after) / (b.at - a.at))
  return Math.max(1, spread)
}

/** The nodes as stops along one direction, each with its frames, its loop and what hangs on it. */
function stopsOf(nodes: DiagramNode[], framing: Framing, pos: 'x' | 'y'): Stop[] {
  const [ext, before, after] = pos === 'x' ? (['w', 'left', 'right'] as const) : (['h', 'top', 'bottom'] as const)
  return nodes.map((n) => {
    const past = framing.around(n)
    const half = n[ext] / 2
    return {
      at: n[pos] + half,
      before: half + past[before] + n.past[before],
      after: half + past[after] + n.past[after],
    }
  })
}

/** From the first thing to the last one along that direction. */
function reachOf(stops: Stop[]): number {
  return (
    Math.max(...stops.map((stop) => stop.at + stop.after)) - Math.min(...stops.map((stop) => stop.at - stop.before))
  )
}

/** Spreads the nodes over the room there is; they keep their size, and their middles stay in line. */
function stretch(nodes: DiagramNode[], framing: Framing, pos: 'x' | 'y', room: number, most: number): void {
  const ext = pos === 'x' ? 'w' : 'h'
  const middle = (n: DiagramNode) => n[pos] + n[ext] / 2
  const spread = spreadOf(stopsOf(nodes, framing, pos), room, most)
  if (spread <= 1) return
  const start = Math.min(...nodes.map((n) => n[pos]))
  for (const n of nodes) n[pos] = middle(n) * spread - n[ext] / 2
  const moved = Math.min(...nodes.map((n) => n[pos]))
  for (const n of nodes) n[pos] += start - moved
}

/**
 * A dot with one edge stands in line with the node at the other end of it (a start marker right before its state),
 * when that one is in another rank and no node of its own rank is there. Alone in the rank next to it, it also
 * stays near, however far the ranks were spread.
 */
function alignDots({ nodes, edges, across }: Diagram, framing: Framing): void {
  const [pos, ext, along, length] = across ? (['y', 'h', 'x', 'w'] as const) : (['x', 'w', 'y', 'h'] as const)
  const [upright, level] = [
    ['top', 'bottom'],
    ['left', 'right'],
  ] as const
  const [sides, flow] = across ? [upright, level] : [level, upright]
  for (const dot of nodes.values()) {
    if (dot.shape !== 'dot') continue
    const ends = [...edges.values()].filter((e) => e.from === dot.id || e.to === dot.id)
    const other = ends.length === 1 ? nodes.get(ends[0]!.from === dot.id ? ends[0]!.to : ends[0]!.from)! : dot
    if (other.rank === dot.rank) continue
    const at = other[pos] + (other[ext] - dot[ext]) / 2
    const mates = [...nodes.values()].filter((n) => n !== dot && n.rank === dot.rank)
    // what hangs on the dot or on the others keeps its room
    const gap = (first: DiagramNode, second: DiagramNode, [before, after]: readonly [keyof Sides, keyof Sides]) =>
      first.past[after] + second.past[before]
    // the frames that end between the dot and its node
    const far = (first: DiagramNode, second: DiagramNode) => {
      const frames = framing.ends(first, flow[1]) + framing.ends(second, flow[0])
      return Math.max(DOT_GAP, frames && frames + FRAME_GAP) + gap(first, second, flow)
    }
    const free = mates.every(
      (n) =>
        at + dot[ext] + DOT_NODE_GAP + gap(dot, n, sides) <= n[pos] ||
        n[pos] + n[ext] + DOT_NODE_GAP + gap(n, dot, sides) <= at,
    )
    if (free) dot[pos] = at
    if (mates.length || Math.abs(other.rank - dot.rank) !== 1) continue
    dot[along] =
      dot.rank < other.rank
        ? other[along] - far(dot, other) - dot[length]
        : other[along] + other[length] + far(other, dot)
  }
}

/**
 * `size` is what the drawing is asked to fill: the nodes are spread over it, and where they need more than it has, the
 * gaps that way are at their least.
 */
export function layOut(
  d: Obj,
  size: Canvas | undefined,
  ranks: DiagramNode[][],
  frames: Frame[],
  diagram: Diagram,
): void {
  const { nodes, across } = diagram
  sizeNodes(diagram)
  const framing = framingOf(frames, ranks, across)
  const place = (tight: Tight) =>
    across ? placeColumns(ranks, diagram, framing, tight) : placeRows(ranks, diagram, framing, tight)
  place({ x: false, y: false })
  if (!size || !nodes.size) return alignDots(diagram, framing)
  const all = [...nodes.values()]
  const room = {
    x: size.width - 2 * PAD,
    y: size.height - 2 * PAD - (hasTitle(d) ? 56 : 0) - (hasCaptions(d) ? 36 : 0),
  }
  const short = (pos: 'x' | 'y') => reachOf(stopsOf(all, framing, pos)) > room[pos] + 0.01
  const tight = { x: short('x'), y: short('y') }
  if (tight.x || tight.y) place(tight)
  stretch(all, framing, 'x', room.x, across ? 1.9 : 1.6)
  stretch(all, framing, 'y', room.y, across ? 1.6 : 1.9)
  alignDots(diagram, framing)
}
