/** Where the nodes go. Each function writes into the boxes of the nodes it is given. */
import { NONE, type Sides } from './box.js'
import type { Canvas } from './canvas.js'
import { edgeKey } from './edges.js'
import { FRAME, type Frame } from './groups.js'
import { hasCaptions, hasTitle, type Obj } from './input.js'
import { DOT, isRound, type DiagramNode } from './nodes.js'
import type { Diagram } from './ranks.js'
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
/** Next to a dot: room for a short arrow between two of one column, and less between two columns or rows. */
const DOT_NODE_GAP = 36
const DOT_GAP = 44
const dots = (nodes: DiagramNode[]) => nodes.length > 0 && nodes.every((n) => n.shape === 'dot')

export function sizeNodes(diagram: Diagram): void {
  for (const n of diagram.nodes.values()) {
    n.h = n.sub ? 58 : 44
    n.w = Math.max(104, Math.ceil(Math.max(textWidth(n.label, 15, true), textWidth(n.sub, 12)) * 1.15) + 36)
    if (n.shape === 'circle') n.w = n.h = Math.max(n.w, n.h)
    if (n.shape === 'dot') n.w = n.h = DOT
    n.past = pastOf(n, diagram)
  }
}

/** The room that the label of an edge from side to side needs between two nodes. */
const labelRoom = (label: string) => textWidth(label, 12) * 1.15 + 56

/** Behind a node of a row, before the next one: more when an edge between the two has a label. */
function gapAfter(n: DiagramNode, next: DiagramNode | undefined, { edges }: Diagram): number {
  if (!next) return 0
  const loops = n.past.right + next.past.left + 12
  // a frame around one of the two holds its note and still ends before the other
  const notes = n.hung.right + next.hung.left + FRAME.left + 8
  const between = [edges.get(edgeKey(n.id, next.id)), edges.get(edgeKey(next.id, n.id))]
  const least = dots([n]) || dots([next]) ? DOT_NODE_GAP : ROW_NODE_GAP
  return Math.max(least, loops, notes, ...between.map((e) => (e?.label ? labelRoom(e.label) : 0)))
}

/** The room behind column `r`: more when the label of an edge to the next one needs it, or that of a loop. */
function gapBehind(r: number, { nodes, edges }: Diagram): number {
  // a loop behind this column and one before the next stand side by side
  const of = (rank: number) => [...nodes.values()].filter((n) => n.rank === rank)
  const reach = (rank: number, side: 'left' | 'right') => Math.max(0, ...of(rank).map((n) => n.past[side]))
  const least = dots(of(r)) || dots(of(r + 1)) ? DOT_GAP : COLUMN_GAP
  let gap = Math.max(least, reach(r, 'right') + reach(r + 1, 'left') + 24)
  for (const e of edges.values()) {
    const [a, b] = [nodes.get(e.from)!.rank, nodes.get(e.to)!.rank]
    if (e.label && Math.min(a, b) === r && Math.abs(a - b) === 1) gap = Math.max(gap, labelRoom(e.label))
  }
  return gap
}

function placeColumns(columns: DiagramNode[][], diagram: Diagram): void {
  for (const column of columns) {
    const w = Math.max(...column.map((n) => n.w))
    for (const n of column) if (!isRound(n)) n.w = w
  }
  // the loop of the first one stands above all the others
  const above = (n: DiagramNode, i: number, column: DiagramNode[]) => {
    if (!i) return 0
    const before = column[i - 1]!
    return (dots([n]) || dots([before]) ? DOT_NODE_GAP : COLUMN_NODE_GAP) + n.past.top + before.past.bottom
  }
  const totals = columns.map((column) => column.reduce((sum, n, i) => sum + above(n, i, column) + n.h, 0))
  const tallest = Math.max(0, ...totals)
  let x = 0
  columns.forEach((column, r) => {
    const width = Math.max(...column.map((n) => n.w))
    let y = (tallest - totals[r]!) / 2
    for (const [i, n] of column.entries()) {
      y += above(n, i, column)
      n.x = x + (width - n.w) / 2
      n.y = y
      y += n.h
    }
    x += width + gapBehind(r, diagram)
  })
}

function placeRows(rows: DiagramNode[][], diagram: Diagram): void {
  for (const row of rows) {
    const h = Math.max(...row.map((n) => n.h))
    for (const n of row) if (!isRound(n)) n.h = h
  }
  const totals = rows.map((row) => row.reduce((sum, n, i) => sum + n.w + gapAfter(n, row[i + 1], diagram), 0))
  const widest = Math.max(0, ...totals)
  let y = 0
  rows.forEach((row, r) => {
    const height = Math.max(...row.map((n) => n.h))
    let x = (widest - totals[r]!) / 2
    for (const [i, n] of row.entries()) {
      n.x = x
      n.y = y + (height - n.h) / 2
      x += n.w + gapAfter(n, row[i + 1], diagram)
    }
    // the loops above the next row stand between the two
    const gap = dots(row) || dots(rows[r + 1] ?? []) ? DOT_GAP : ROW_GAP
    y +=
      height +
      gap +
      Math.max(0, ...(rows[r + 1] ?? []).map((n) => n.past.top)) +
      Math.max(0, ...row.map((n) => n.past.bottom))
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

/** Spreads the nodes over the room there is; they keep their size, and their middles stay in line. */
function stretch(nodes: DiagramNode[], frames: Frame[], pos: 'x' | 'y', room: number, most: number): void {
  const [ext, before, after] = pos === 'x' ? (['w', 'left', 'right'] as const) : (['h', 'top', 'bottom'] as const)
  const framed = new Set(frames.flatMap((frame) => frame.of))
  const middle = (n: DiagramNode) => n[pos] + n[ext] / 2
  const stops = nodes.map((n) => {
    const past = framed.has(n) ? FRAME : NONE
    const half = n[ext] / 2
    return { at: middle(n), before: half + past[before] + n.past[before], after: half + past[after] + n.past[after] }
  })
  const spread = spreadOf(stops, room, most)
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
function alignDots({ nodes, edges, across }: Diagram): void {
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
    const free = mates.every(
      (n) =>
        at + dot[ext] + DOT_NODE_GAP + gap(dot, n, sides) <= n[pos] ||
        n[pos] + n[ext] + DOT_NODE_GAP + gap(n, dot, sides) <= at,
    )
    if (free) dot[pos] = at
    if (mates.length || Math.abs(other.rank - dot.rank) !== 1) continue
    dot[along] =
      dot.rank < other.rank
        ? other[along] - DOT_GAP - gap(dot, other, flow) - dot[length]
        : other[along] + other[length] + DOT_GAP + gap(other, dot, flow)
  }
}

/** `size` is what the drawing is asked to fill. */
export function layOut(
  d: Obj,
  size: Canvas | undefined,
  ranks: DiagramNode[][],
  frames: Frame[],
  diagram: Diagram,
): void {
  const { nodes, across } = diagram
  sizeNodes(diagram)
  if (across) placeColumns(ranks, diagram)
  else placeRows(ranks, diagram)
  if (!size) return alignDots(diagram)
  const all = [...nodes.values()]
  stretch(all, frames, 'x', size.width - 2 * PAD, across ? 1.9 : 1.6)
  const height = size.height - 2 * PAD - (hasTitle(d) ? 56 : 0) - (hasCaptions(d) ? 36 : 0)
  stretch(all, frames, 'y', height, across ? 1.6 : 1.9)
  alignDots(diagram)
}
