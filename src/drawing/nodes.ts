/** The nodes of a diagram, as they are written. */
import { grown, NONE, type Box, type Sides } from './box.js'
import type { Context } from './context.js'
import { isObj, type Obj } from './input.js'
import { softOf } from './looks.js'
import { didYouMean } from './nearest.js'
import { tinted } from './theme.js'

/** The box and the rank are filled in by the layout. */
export interface DiagramNode extends Box {
  id: string
  el: string
  label: string
  sub?: string
  color?: unknown
  /** Its own fill, where the tint of its colour would be. */
  fill?: unknown
  /** A second outline inside the first. */
  double: boolean
  /** A shadow below it: true, or how soft it is in px. */
  shadow?: unknown
  shape: string
  rank: number
  /** How far its loop and what hangs on it reach past it. */
  past: Sides
  /** The room that shapes hanging on it need beside it; known once they were drawn for the first time. */
  hung: Sides
}
export type Nodes = Map<string, DiagramNode>

const KEYS = ['label', 'sub', 'color', 'fill', 'border', 'shape', 'shadow']
const SHAPES = ['box', 'pill', 'circle', 'dot']
/** The side of a dot: a small filled circle without a label. */
export const DOT = 14

/** Round ones keep their own size in a column or row. */
export const isRound = ({ shape }: DiagramNode) => shape === 'circle' || shape === 'dot'

/** `label`, `label | second line` or a map. */
function fieldsOf(v: unknown): Obj {
  if (isObj(v)) return v
  if (v === undefined || v === null) return {}
  const [label, sub] = String(v)
    .split('|')
    .map((s) => s.trim())
  return { label, ...(sub ? { sub } : {}) }
}

/** The colours somebody gave a node: its `color` is the outline and, as a tint, the fill; `fill` is a fill of its own. */
export function nodeColours({ color, fill, shape }: DiagramNode): { fill?: unknown; stroke?: unknown } {
  if (shape === 'dot') return { fill: fill ?? color ?? 'text', stroke: fill ?? color ?? 'text' }
  return { stroke: color, fill: fill ?? (color === undefined ? undefined : tinted(color)) }
}

/** The box of a node and its loop. */
export const roomOf = (n: DiagramNode): Box => grown(n, n.past)

export function addNode(nodes: Nodes, id: string, v: unknown, where: string, ctx: Context): void {
  const o = fieldsOf(v)
  ctx.checkKeys(o, KEYS, where)
  const shape = o.shape ?? 'box'
  if (!SHAPES.includes(shape)) ctx.err(`${where}: shape "${shape}" is none of ${SHAPES.join(', ')}`)
  if (o.border !== undefined && o.border !== 'double')
    ctx.err(`${where}: border "${o.border}" is not known; there is border: double, a second outline inside the first`)
  softOf({ shadow: o.shadow }, where, ctx.err)
  if (typeof o.color === 'object' && o.color !== null)
    ctx.err(
      `${where}: color is one colour, for the outline; one that runs into another is a fill: {down: [blue, black]}`,
    )
  if (shape === 'dot')
    for (const key of ['label', 'sub', 'border', 'shadow'])
      if (o[key] !== undefined)
        ctx.err(
          `${where}: a dot is a small filled circle and has no ${key}; write an edge to it with a label, or another shape`,
        )
  nodes.set(id, {
    id,
    el: ctx.elId(id, ['r']),
    label: String(o.label ?? id),
    sub: o.sub === undefined ? undefined : String(o.sub),
    color: o.color,
    fill: o.fill,
    double: o.border === 'double',
    shadow: o.shadow,
    shape,
    rank: 0,
    past: NONE,
    hung: NONE,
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
