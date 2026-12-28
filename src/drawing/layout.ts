/** Where the nodes go. Each function writes into the boxes of the nodes it is given. */
import type { Canvas } from './canvas.js'
import { hasCaptions, hasTitle, type Obj } from './input.js'
import type { DiagramNode, Nodes } from './nodes.js'
import type { Diagram } from './ranks.js'
import { textWidth } from './text.js'

/** Room between the diagram and the edge of the drawing. */
export const PAD = 32
/** Between two columns, and between the nodes of one. */
const COLUMN_GAP = 84
const COLUMN_NODE_GAP = 20
/** Between two rows, and between the nodes of one. */
const ROW_GAP = 64
const ROW_NODE_GAP = 28

function sizeNodes(nodes: Nodes): void {
  for (const n of nodes.values()) {
    n.h = n.sub ? 58 : 44
    n.w = Math.max(104, Math.ceil(Math.max(textWidth(n.label, 15, true), textWidth(n.sub, 12)) * 1.15) + 36)
    if (n.shape === 'circle') n.w = n.h = Math.max(n.w, n.h)
  }
}

/** The room behind column `r`: more when the label of an edge to the next one needs it. */
function gapBehind(r: number, { nodes, edges }: Diagram): number {
  let gap = COLUMN_GAP
  for (const e of edges.values()) {
    const [a, b] = [nodes.get(e.from)!.rank, nodes.get(e.to)!.rank]
    if (e.label && Math.min(a, b) === r && Math.abs(a - b) === 1)
      gap = Math.max(gap, textWidth(e.label, 12) * 1.15 + 56)
  }
  return gap
}

function placeColumns(columns: DiagramNode[][], diagram: Diagram): void {
  for (const column of columns) {
    const w = Math.max(...column.map((n) => n.w))
    for (const n of column) if (n.shape !== 'circle') n.w = w
  }
  const totals = columns.map(
    (column) => column.reduce((sum, n) => sum + n.h, 0) + COLUMN_NODE_GAP * (column.length - 1),
  )
  const tallest = Math.max(0, ...totals)
  let x = 0
  columns.forEach((column, r) => {
    const width = Math.max(...column.map((n) => n.w))
    let y = (tallest - totals[r]!) / 2
    for (const n of column) {
      n.x = x + (width - n.w) / 2
      n.y = y
      y += n.h + COLUMN_NODE_GAP
    }
    x += width + gapBehind(r, diagram)
  })
}

function placeRows(rows: DiagramNode[][]): void {
  for (const row of rows) {
    const h = Math.max(...row.map((n) => n.h))
    for (const n of row) if (n.shape !== 'circle') n.h = h
  }
  const totals = rows.map((row) => row.reduce((sum, n) => sum + n.w, 0) + ROW_NODE_GAP * (row.length - 1))
  const widest = Math.max(0, ...totals)
  let y = 0
  rows.forEach((row, r) => {
    const height = Math.max(...row.map((n) => n.h))
    let x = (widest - totals[r]!) / 2
    for (const n of row) {
      n.x = x
      n.y = y + (height - n.h) / 2
      x += n.w + ROW_NODE_GAP
    }
    y += height + ROW_GAP
  })
}

/** Spreads the nodes over the room there is, at most `most` times as far apart; they keep their size. */
function stretch(nodes: DiagramNode[], pos: 'x' | 'y', ext: 'w' | 'h', room: number, most: number): void {
  const start = Math.min(...nodes.map((n) => n[pos]))
  const last = Math.max(...nodes.map((n) => n[pos]))
  const span = Math.max(...nodes.map((n) => n[pos] + n[ext])) - start
  const tail = Math.max(...nodes.filter((n) => n[pos] === last).map((n) => n[ext]))
  if (last === start || room <= span) return
  const k = Math.min(most, (room - tail) / (span - tail))
  for (const n of nodes) n[pos] = start + (n[pos] - start) * k
}

/** `size` is what the drawing is asked to fill. */
export function layOut(d: Obj, size: Canvas | undefined, ranks: DiagramNode[][], diagram: Diagram): void {
  const { nodes, across } = diagram
  sizeNodes(nodes)
  if (across) placeColumns(ranks, diagram)
  else placeRows(ranks)
  if (!size || nodes.size <= 1) return
  const all = [...nodes.values()]
  stretch(all, 'x', 'w', size.width - 2 * PAD, across ? 1.9 : 1.6)
  const height = size.height - 2 * PAD - (hasTitle(d) ? 56 : 0) - (hasCaptions(d) ? 36 : 0)
  stretch(all, 'y', 'h', height, across ? 1.6 : 1.9)
}
