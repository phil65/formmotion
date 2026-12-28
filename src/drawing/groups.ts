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

const EDGES = ['left', 'right', 'top', 'bottom'] as const
/** Between a frame and one inside it, when the outer one has to grow: above it the name of the outer one has room. */
const BETWEEN: Sides = { left: 8, right: 8, top: 26, bottom: 8 }
/** Above what a frame holds, so that its name stays free. */
const HEAD = 18

/** `box` with one edge moved out to that of `all`. */
function reaching(box: Box, all: Box, edge: (typeof EDGES)[number]): Box {
  if (edge === 'left') return { ...box, x: all.x, w: box.x + box.w - all.x }
  if (edge === 'right') return { ...box, w: all.x + all.w - box.x }
  if (edge === 'top') return { ...box, y: all.y, h: box.y + box.h - all.y }
  return { ...box, h: all.y + all.h - box.y }
}

const times = (pad: Sides, n: number): Sides => ({
  left: pad.left * n,
  right: pad.right * n,
  top: pad.top * n,
  bottom: pad.bottom * n,
})

/**
 * A frame that stands around its nodes also holds what reaches past them where the layout kept no room for it: along
 * the flow, the label of a loop or a note beside a node. `pad` is the room around those. Each side by itself, and only
 * where nothing else comes under it: no node that is not in the frame, no frame beside it, and the frames around it
 * can grow with it. `placed` are the frames that have their boxes, those of `frames` among them.
 */
export function holdRooms(frames: Frame[], placed: Frame[], nodes: Nodes, pad: Sides): void {
  const around = { ...pad, top: Math.max(pad.top, HEAD) }
  const isIn = (f: Frame, o: Frame) => f !== o && f.of.length < o.of.length && f.of.every((n) => o.of.includes(n))
  /** What a frame must not come over: where it is over one already, growing makes it no worse. */
  const inTheWay = (f: Frame): Box[] => [
    ...[...nodes.values()].filter((n) => !f.of.includes(n)),
    ...placed.filter((o) => o !== f && !o.of.some((n) => f.of.includes(n))).map((o) => o.box),
  ]
  const free = (f: Frame, to: Box) => !inTheWay(f).some((b) => !meet(b, f.box) && meet(b, to))
  for (const frame of frames.toSorted((a, b) => a.of.length - b.of.length)) {
    const { of, box } = frame
    const inner = placed.filter((f) => isIn(f, frame))
    const outer = placed.filter((o) => isIn(frame, o)).toSorted((a, b) => a.of.length - b.of.length)
    const rooms = of.filter((n) => Object.values(n.past).some((by) => by > 0)).map((n) => grown(roomOf(n), around))
    // the frames inside have grown where this one can follow; with its own rooms it may be stopped
    const least = boxAround([box, ...inner.map((f) => grown(f.box, BETWEEN))])
    const all = boxAround([least, ...rooms])
    for (const edge of EDGES) {
      const can = (tried: Box) =>
        free(frame, tried) &&
        outer.every((o, i) => free(o, reaching(o.box, boxAround([o.box, grown(tried, times(BETWEEN, i + 1))]), edge)))
      const tried = [all, least].map((to) => reaching(box, to, edge)).find(can)
      if (tried) Object.assign(box, tried)
    }
  }
}

/**
 * Puts each frame around its nodes, and around the arcs of the edges between them. `kept` says that the layout kept
 * room for what reaches past a node (written ranks): then a frame holds all of it. Else it holds it where nothing is in
 * the way; `placed` are the frames that have their boxes already.
 */
export function placeFrames(
  frames: Frame[],
  placed: Frame[],
  nodes: Nodes,
  arcs: Arc[],
  kept: boolean,
  { warn }: Context,
): void {
  const done = [...placed]
  for (const frame of frames) {
    const { name, of, box } = frame
    const inside = new Set(of.map((n) => n.id))
    const own = arcs.filter(({ edge }) => inside.has(edge.from) && inside.has(edge.to)).map((arc) => arc.room)
    Object.assign(box, grown(boxAround([...of.map(kept ? roomOf : (n: Box) => n), ...own]), FRAME))
    if (!done.includes(frame)) done.push(frame)
    if (!kept) holdRooms([frame], done, nodes, FRAME)
    for (const n of nodes.values())
      if (!of.includes(n) && meet(n, box))
        warn(
          `groups.${name}: its frame also covers "${n.id}", which is not in it; put its nodes next to each other in ranks`,
        )
  }
}
