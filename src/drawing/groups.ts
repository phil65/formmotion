/** Groups: a dashed frame with a name around some nodes. */
import { boxAround, grown, type Box, type Sides } from './box.js'
import type { Context } from './context.js'
import { isObj, list, type Obj } from './input.js'
import { knownNodes, roomOf, type DiagramNode, type Nodes } from './nodes.js'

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
    const of = knownNodes(list(o.of), nodes, where, ctx)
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

/** Puts each frame around its nodes. */
export function placeFrames(frames: Frame[], nodes: Nodes, { warn }: Context): void {
  for (const { name, of, box } of frames) {
    Object.assign(box, grown(boxAround(of.map(roomOf)), FRAME))
    for (const n of nodes.values())
      if (!of.includes(n) && meet(n, box))
        warn(
          `groups.${name}: its frame also covers "${n.id}", which is not in it; put its nodes next to each other in ranks`,
        )
  }
}
