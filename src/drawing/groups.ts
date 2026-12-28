/** Groups: a dashed frame with a name around some nodes. */
import { boxAround, grown, type Box, type Sides } from './box.js'
import type { Context } from './context.js'
import { isObj, list, type Obj } from './input.js'
import { knownNodes, roomOf, type DiagramNode, type Nodes } from './nodes.js'
import type { Arc } from './wires.js'

export interface Frame {
  name: string
  label: string
  el: string
  of: DiagramNode[]
  /** Filled in when the nodes have their places. */
  box: Box
}

/** How far a frame reaches past its nodes: above them stands its name. */
export const FRAME: Sides = { left: 16, right: 16, top: 34, bottom: 16 }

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

/** Puts each frame around its nodes, and around the arcs of the edges between them. */
const EDGES = ['left', 'right', 'top', 'bottom'] as const
/** Between a frame and one inside it, when the outer one has to grow. */
const BETWEEN = 8

/**
 * A frame that the layout placed around its nodes also holds what reaches past them along the flow: the label of a
 * loop, a note beside a node. Each side by itself, and only where no node that is not in the frame comes under it.
 */
export function holdRooms(frames: Frame[], nodes: Nodes): void {
  const between = { left: BETWEEN, right: BETWEEN, top: BETWEEN, bottom: BETWEEN }
  for (const { of, box } of frames.toSorted((a, b) => a.of.length - b.of.length)) {
    const inner = frames.filter((f) => f.box !== box && f.of.length < of.length && f.of.every((n) => of.includes(n)))
    const all = boxAround([box, ...of.map(roomOf), ...inner.map((f) => grown(f.box, between))])
    const others = [...nodes.values()].filter((n) => !of.includes(n) && !meet(n, box))
    for (const edge of EDGES) {
      const tried =
        edge === 'left'
          ? { ...box, x: all.x, w: box.x + box.w - all.x }
          : edge === 'right'
            ? { ...box, w: all.x + all.w - box.x }
            : edge === 'top'
              ? { ...box, y: all.y, h: box.y + box.h - all.y }
              : { ...box, h: all.y + all.h - box.y }
      if (!others.some((n) => meet(n, tried))) Object.assign(box, tried)
    }
  }
}

export function placeFrames(frames: Frame[], nodes: Nodes, arcs: Arc[], { warn }: Context): void {
  for (const { name, of, box } of frames) {
    const inside = new Set(of.map((n) => n.id))
    const own = arcs.filter(({ edge }) => inside.has(edge.from) && inside.has(edge.to)).map((arc) => arc.room)
    Object.assign(box, grown(boxAround([...of.map(roomOf), ...own]), FRAME))
    for (const n of nodes.values())
      if (!of.includes(n) && meet(n, box))
        warn(
          `groups.${name}: its frame also covers "${n.id}", which is not in it; put its nodes next to each other in ranks`,
        )
  }
}
