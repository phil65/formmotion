/** Groups: a dashed frame with a name around some nodes. */
import type { Box } from './box.js'
import type { Context } from './context.js'
import { isObj, list, type Obj } from './input.js'
import { knownNodes, type DiagramNode, type Nodes } from './nodes.js'

export interface Frame {
  name: string
  label: string
  el: string
  of: DiagramNode[]
  box: Box
}

/** The corners of the frame: 16 past the nodes, and 34 above them for its name. */
function cornersAround(of: DiagramNode[]) {
  const [x1, y1] = [Math.min(...of.map((n) => n.x)) - 16, Math.min(...of.map((n) => n.y)) - 34]
  const [x2, y2] = [Math.max(...of.map((n) => n.x + n.w)) + 16, Math.max(...of.map((n) => n.y + n.h)) + 16]
  return { x1, y1, x2, y2 }
}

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
    const { x1, y1, x2, y2 } = cornersAround(of)
    const box = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
    frames.push({ name, label: String(o.label ?? name), el: ctx.elId(`g-${name}`), of, box })
    for (const n of nodes.values())
      if (!of.includes(n) && n.x < x2 && n.x + n.w > x1 && n.y < y2 && n.y + n.h > y1)
        ctx.warn(
          `${where}: its frame also covers "${n.id}", which is not in it; put its nodes next to each other in ranks`,
        )
  }
  return frames
}
