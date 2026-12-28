/** Where the nodes go. Each function writes into the boxes of the nodes it is given. */
import { NONE } from './box.js'
import type { Canvas } from './canvas.js'
import { edgeKey } from './edges.js'
import { FRAME, type Frame } from './groups.js'
import { hasCaptions, hasTitle, type Obj } from './input.js'
import type { DiagramNode } from './nodes.js'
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

function sizeNodes(diagram: Diagram): void {
  for (const n of diagram.nodes.values()) {
    n.h = n.sub ? 58 : 44
    n.w = Math.max(104, Math.ceil(Math.max(textWidth(n.label, 15, true), textWidth(n.sub, 12)) * 1.15) + 36)
    if (n.shape === 'circle') n.w = n.h = Math.max(n.w, n.h)
    n.past = pastOf(n, diagram)
  }
}

/** The room that the label of an edge from side to side needs between two nodes. */
const labelRoom = (label: string) => textWidth(label, 12) * 1.15 + 56

/** Behind a node of a row, before the next one: more when an edge between the two has a label. */
function gapAfter(n: DiagramNode, next: DiagramNode | undefined, { edges }: Diagram): number {
  if (!next) return 0
  const loops = n.past.right + next.past.left + 12
  const between = [edges.get(edgeKey(n.id, next.id)), edges.get(edgeKey(next.id, n.id))]
  return Math.max(ROW_NODE_GAP, loops, ...between.map((e) => (e?.label ? labelRoom(e.label) : 0)))
}

/** The room behind column `r`: more when the label of an edge to the next one needs it, or that of a loop. */
function gapBehind(r: number, { nodes, edges }: Diagram): number {
  // a loop behind this column and one before the next stand side by side
  const reach = (rank: number, side: 'left' | 'right') =>
    Math.max(0, ...[...nodes.values()].filter((n) => n.rank === rank).map((n) => n.past[side]))
  let gap = Math.max(COLUMN_GAP, reach(r, 'right') + reach(r + 1, 'left') + 24)
  for (const e of edges.values()) {
    const [a, b] = [nodes.get(e.from)!.rank, nodes.get(e.to)!.rank]
    if (e.label && Math.min(a, b) === r && Math.abs(a - b) === 1) gap = Math.max(gap, labelRoom(e.label))
  }
  return gap
}

function placeColumns(columns: DiagramNode[][], diagram: Diagram): void {
  for (const column of columns) {
    const w = Math.max(...column.map((n) => n.w))
    for (const n of column) if (n.shape !== 'circle') n.w = w
  }
  // the loop of the first one stands above all the others
  const above = (n: DiagramNode, i: number) => (i ? COLUMN_NODE_GAP + n.past.top : 0)
  const totals = columns.map((column) => column.reduce((sum, n, i) => sum + above(n, i) + n.h, 0))
  const tallest = Math.max(0, ...totals)
  let x = 0
  columns.forEach((column, r) => {
    const width = Math.max(...column.map((n) => n.w))
    let y = (tallest - totals[r]!) / 2
    for (const [i, n] of column.entries()) {
      y += above(n, i)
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
    for (const n of row) if (n.shape !== 'circle') n.h = h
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
    y += height + ROW_GAP + Math.max(0, ...(rows[r + 1] ?? []).map((n) => n.past.top))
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
  if (!size) return
  const all = [...nodes.values()]
  stretch(all, frames, 'x', size.width - 2 * PAD, across ? 1.9 : 1.6)
  const height = size.height - 2 * PAD - (hasTitle(d) ? 56 : 0) - (hasCaptions(d) ? 36 : 0)
  stretch(all, frames, 'y', height, across ? 1.6 : 1.9)
}
