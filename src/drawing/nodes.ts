/** The nodes of a diagram, as they are written. */
import { grown, NONE, type Box, type Sides } from './box.js'
import type { Context } from './context.js'
import { isObj, type Obj } from './input.js'
import { didYouMean } from './nearest.js'

/** The box and the rank are filled in by the layout. */
export interface DiagramNode extends Box {
  id: string
  el: string
  label: string
  sub?: string
  color?: string
  shape: string
  rank: number
  /** How far its loop reaches past it. */
  past: Sides
}
export type Nodes = Map<string, DiagramNode>

const KEYS = ['label', 'sub', 'color', 'shape']
const SHAPES = ['box', 'pill', 'circle']

/** `label`, `label | second line` or a map. */
function fieldsOf(v: unknown): Obj {
  if (isObj(v)) return v
  if (v === undefined || v === null) return {}
  const [label, sub] = String(v)
    .split('|')
    .map((s) => s.trim())
  return { label, ...(sub ? { sub } : {}) }
}

/** The box of a node and its loop. */
export const roomOf = (n: DiagramNode): Box => grown(n, n.past)

export function addNode(nodes: Nodes, id: string, v: unknown, where: string, ctx: Context): void {
  const o = fieldsOf(v)
  ctx.checkKeys(o, KEYS, where)
  const shape = o.shape ?? 'box'
  if (!SHAPES.includes(shape)) ctx.err(`${where}: shape "${shape}" is none of box, pill, circle`)
  nodes.set(id, {
    id,
    el: ctx.elId(id, ['r']),
    label: String(o.label ?? id),
    sub: o.sub === undefined ? undefined : String(o.sub),
    color: o.color,
    shape,
    rank: 0,
    past: NONE,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  })
}

export function readNodes(d: Obj, ctx: Context): Nodes {
  const nodes: Nodes = new Map()
  if (d.nodes === undefined) return nodes
  if (!isObj(d.nodes)) ctx.err('nodes: write a map, id: label')
  else for (const [id, v] of Object.entries(d.nodes)) addNode(nodes, id, v, `nodes.${id}`, ctx)
  return nodes
}

/** The nodes among these ids, in their order; an error for each of the others. */
export const knownNodes = (ids: string[], nodes: Nodes, where: string, { err }: Context): DiagramNode[] =>
  ids.flatMap((id) => {
    const node = nodes.get(id)
    if (node) return node
    const known = [...nodes.keys()]
    err(`${where}: there is no node "${id}"${didYouMean(id, known)} Nodes: ${known.join(', ')}`)
    return []
  })
