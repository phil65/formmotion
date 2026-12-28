/** Groups: a dashed frame with a name around some nodes. */
import { boxAround, grown, type Box, type Point, type Sides } from './box.js'
import type { Context } from './context.js'
import { isObj, list, type Obj } from './input.js'
import { knownNodes, roomOf, type DiagramNode, type Nodes } from './nodes.js'
import { textWidth } from './text.js'
import type { Arc } from './wires.js'

export interface Frame {
  name: string
  label: string
  el: string
  of: DiagramNode[]
  /** Filled in when the nodes have their places. */
  box: Box
  /** Its name stands at the right end of its upper edge: at the left a line runs through it. */
  right?: boolean
}

/** How far a frame reaches past its nodes: above them stands its name. */
export const FRAME: Sides = { left: 16, right: 16, top: 34, bottom: 16 }

/** Between an arc inside a frame and the frame. */
const ARC: Sides = { left: 8, right: 8, top: 8, bottom: 8 }

export function readGroups(d: Obj, nodes: Nodes, ctx: Context): Frame[] {
  const frames: Frame[] = []
  if (d.groups !== undefined && !isObj(d.groups)) ctx.err('groups: write a map, name: the nodes inside')
  for (const [name, v] of Object.entries(isObj(d.groups) ? d.groups : {})) {
    const where = `groups.${name}`
    const o: Obj = isObj(v) ? v : { of: v }
    ctx.checkKeys(o, ['of', 'label'], where)
    // a node named twice is in it once
    const of = [...new Set(knownNodes(list(o.of), nodes, where, ctx))]
    if (!of.length) {
      ctx.err(`${where}: say which nodes are inside, as "${name}: a, b"`)
      continue
    }
    const box = { x: 0, y: 0, w: 0, h: 0 }
    frames.push({ name, label: String(o.label ?? name), el: ctx.elId(`g-${name}`), of, box })
  }
  return frames
}

const meet = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

const EDGES = ['left', 'right', 'top', 'bottom'] as const

/** `box` with one edge moved out to that of `all`. */
function reaching(box: Box, all: Box, edge: (typeof EDGES)[number]): Box {
  if (edge === 'left') return { ...box, x: all.x, w: box.x + box.w - all.x }
  if (edge === 'right') return { ...box, w: all.x + all.w - box.x }
  if (edge === 'top') return { ...box, y: all.y, h: box.y + box.h - all.y }
  return { ...box, h: all.y + all.h - box.y }
}

/**
 * Puts each frame around its nodes with what reaches past them, around the arcs of the edges between them, and around
 * the frames that lie in it. `loose` are the frames that the layout knew nothing of (one that shares only some of its
 * nodes with another), the others have their place then: a loose frame holds what reaches past its nodes side by side,
 * and only where no node that is not in it comes under it.
 */
export function placeFrames(
  frames: Frame[],
  loose: Frame[] | undefined,
  nodes: Nodes,
  arcs: Arc[],
  { warn }: Context,
): void {
  const todo = loose ?? frames
  // of two frames around the same nodes the one written first is the outer one
  const within = (inner: Frame, outer: Frame) =>
    inner !== outer &&
    inner.of.every((n) => outer.of.includes(n)) &&
    (inner.of.length < outer.of.length || frames.indexOf(inner) > frames.indexOf(outer))
  const inwards = todo.toSorted((a, b) => a.of.length - b.of.length || frames.indexOf(b) - frames.indexOf(a))
  for (const frame of inwards) {
    const { of, box } = frame
    const inside = new Set(of.map((n) => n.id))
    const own = arcs.filter(({ edge }) => inside.has(edge.from) && inside.has(edge.to)).map((arc) => arc.room)
    const held = frames.filter((inner) => within(inner, frame)).map((inner) => inner.box)
    // an arc needs no name above it: the name stands beside it
    const around = (boxes: Box[]) => boxAround([grown(boxAround(boxes), FRAME), ...own.map((room) => grown(room, ARC))])
    const all = around([...of.map(roomOf), ...held])
    Object.assign(box, loose ? around(of) : all)
    if (loose) {
      const others = [...nodes.values()].filter((n) => !of.includes(n) && !meet(n, box))
      for (const edge of EDGES) {
        const tried = reaching(box, all, edge)
        if (!others.some((n) => meet(n, tried))) Object.assign(box, tried)
      }
    }
  }
  for (const { name, of, box } of todo) {
    for (const n of nodes.values())
      if (!of.includes(n) && meet(n, box))
        warn(
          `groups.${name}: its frame also covers "${n.id}", which is not in it; put its nodes next to each other in ranks`,
        )
  }
}

/** From the corner of a frame to its name, and how high the name is. */
export const NAME = { in: 12, down: 18, size: 12 }

/** Where the name of a frame stands, at the left of its upper edge or at the right. */
export function nameBox({ label, box }: Frame, right: boolean): Box {
  const w = textWidth(label, NAME.size) * 1.15
  const x = right ? box.x + box.w - NAME.in - w : box.x + NAME.in
  return { x: x - 4, y: box.y + NAME.down - NAME.size - 2, w: w + 8, h: NAME.size + 8 }
}

/** The name of a frame stands at the right where a line runs through it at the left and none does at the right. */
export function placeNames(frames: Frame[], lines: Point[][]): void {
  const hit = (box: Box) =>
    lines.some((line) => line.some(([x, y]) => x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h))
  for (const frame of frames) frame.right = hit(nameBox(frame, false)) && !hit(nameBox(frame, true))
}
