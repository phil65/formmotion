/** The edges of a diagram, as they are written. A node that only an edge names is made here. */
import type { Context } from './context.js'
import { isObj, type Obj } from './input.js'
import { nearest } from './nearest.js'
import { addNode, type Nodes } from './nodes.js'
import { parseSpec } from './specs.js'

export interface DiagramEdge {
  from: string
  to: string
  /** `>`, `--` or `<>` */
  kind: string
  label?: string
  dashed: boolean
  color?: string
  el: string
}
/** By `from>to`. */
export type Edges = Map<string, DiagramEdge>

export const edgeKey = (from: string, to: string) => `${from}>${to}`

const KEYS = ['label', 'dashed', 'color']

interface Entry {
  spec: string
  fields: Obj
}

/** `a > b`, `a > b: label` as one text, or a map with the edge as its only key. */
function entryOf(entry: unknown, where: string, { err }: Context): Entry | undefined {
  if (!isObj(entry)) {
    const labelled = /^(.*?(?:<>|--|>).*?):\s+(.+)$/.exec(String(entry))
    return labelled ? { spec: labelled[1]!, fields: { label: labelled[2] } } : { spec: String(entry), fields: {} }
  }
  const keys = Object.keys(entry)
  if (keys.length !== 1) {
    err(`${where}: write one edge per entry, as "a > b" or "a > b: label"`)
    return undefined
  }
  const spec = keys[0]!
  const v = entry[spec]
  return { spec, fields: isObj(v) ? v : v === null || v === undefined ? {} : { label: v } }
}

export function readEdges(d: Obj, nodes: Nodes, ctx: Context): Edges {
  const edges: Edges = new Map()
  const declared = d.nodes !== undefined
  const needNode = (id: string, where: string) => {
    if (nodes.has(id)) return
    const hint = nearest(id, [...nodes.keys()])
    if (hint && declared)
      ctx.warn(`${where}: "${id}" is not in nodes and got a node of its own; did you mean "${hint}"?`)
    addNode(nodes, id, undefined, where, ctx)
  }
  if (d.edges !== undefined && !Array.isArray(d.edges)) ctx.err('edges: write a list, one "a > b" per line')
  for (const [i, given] of (Array.isArray(d.edges) ? d.edges : []).entries()) {
    const where = `edges[${i}]`
    const entry = entryOf(given, where, ctx)
    if (!entry) continue
    const { spec, fields } = entry
    ctx.checkKeys(fields, KEYS, where)
    for (const { from, to, kind } of parseSpec(spec, where, ctx).flat()) {
      needNode(from, where)
      needNode(to, where)
      const key = edgeKey(from, to)
      if (edges.has(key)) continue
      edges.set(key, {
        from,
        to,
        kind,
        label: fields.label === undefined ? undefined : String(fields.label),
        dashed: !!fields.dashed,
        color: fields.color,
        el: ctx.elId(`e-${from}-${to}`),
      })
    }
  }
  return edges
}
