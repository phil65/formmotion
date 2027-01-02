/** Who is meant: what motion and steps can name, and how a name finds it. */
import type { Box } from './box.js'
import type { Context } from './context.js'
import { edgeKey, type DiagramEdge, type Edges } from './edges.js'
import type { Frame } from './groups.js'
import { list } from './input.js'
import { didYouMean } from './nearest.js'
import { nodeColours, type Nodes } from './nodes.js'
import { isSpec, parseSpec, type Hop } from './specs.js'
import type { Paint } from './theme.js'

export interface Target {
  kind: 'node' | 'edge' | 'shape' | 'frame'
  el: string
  /** The element that turns, grows and moves, when that is not `el` itself: the one around its `origin`. */
  tfEl?: string
  box?: Box
  /** The element whose border `mark` and `done` colour: only nodes have one. */
  strokeEl?: string
  /** The path that can be drawn and that dots run along. */
  pathEl?: string
  /** What comes when that is drawn: the arrowheads, and the label of an edge. */
  headEl?: string
  dashed?: boolean
  /** After how many px its own dashes repeat, when it has some. */
  period?: number
  /** The colours it has at the start. */
  base?: { fill: string; stroke: string }
  /** Its own opacity, when somebody gave it one. */
  opacity?: string
  /** The degrees it is turned by, where the turn is around its element: what moves it counts in that turned frame. */
  turn?: number
}
/** By the id somebody wrote. The order counts: patterns and messages follow it. */
export type Targets = Map<string, Target>

/** The nodes and frames; shapes add themselves when they are drawn, edges are found by their ends. */
export function diagramTargets(nodes: Nodes, frames: Frame[], paint: Paint): Targets {
  const targets: Targets = new Map()
  for (const n of nodes.values()) {
    const { fill, stroke } = nodeColours(n)
    const base = { fill: paint(fill ?? 'panel'), stroke: paint(stroke ?? 'line') }
    targets.set(n.id, { kind: 'node', el: n.el, box: n, strokeEl: `${n.el}r`, base })
  }
  for (const frame of frames)
    if (!targets.has(frame.name)) targets.set(frame.name, { kind: 'frame', el: frame.el, box: frame.box })
  return targets
}

/** How opaque an element is while it is there. `others` are elements that nobody can name. */
export function opacitiesOf(targets: Targets, others: { el: string; opacity?: string }[] = []): (el: string) => string {
  const own = new Map([...others, ...targets.values()].map(({ el, opacity }) => [el, opacity]))
  return (el) => own.get(el) ?? '1'
}

export const wireEl = (edge: DiagramEdge) => `${edge.el}p`

export interface Finder {
  /** The edge between two nodes; `reverse` when it was written the other way round. */
  edge: (hop: Hop, where: string) => { edge: DiagramEdge; reverse: boolean } | undefined
  /** All that a name, a list, a pattern or an edge stands for; an error for each that is nothing. */
  pick: (v: unknown, where: string) => Target[]
}

/** Whether `text` matches `pattern` where `*` stands for any sequence of characters. */
function matchesPattern(pattern: string, text: string): boolean {
  let p = 0
  let t = 0
  let star = -1
  let match = 0
  while (t < text.length) {
    if (p < pattern.length && pattern[p] === '*') {
      star = p++
      match = t
    } else if (p < pattern.length && pattern[p] === text[t]) {
      p++
      t++
    } else if (star !== -1) {
      p = star + 1
      t = ++match
    } else return false
  }
  while (p < pattern.length && pattern[p] === '*') p++
  return p === pattern.length
}

export function finderOf(targets: Targets, edges: Edges, ctx: Context): Finder {
  const { err } = ctx
  const edge: Finder['edge'] = ({ from, to }, where) => {
    const forward = edges.get(edgeKey(from, to))
    if (forward) return { edge: forward, reverse: false }
    const back = edges.get(edgeKey(to, from))
    if (back) return { edge: back, reverse: true }
    const known = [...edges.values()].map((e) => `${e.from} > ${e.to}`).join(', ')
    err(`${where}: there is no edge between "${from}" and "${to}"; edges: ${known || 'none'}`)
    return undefined
  }
  const byEdge = (spec: string, where: string): Target[] =>
    parseSpec(spec, where, ctx)
      .flat()
      .flatMap((hop) => {
        const found = edge(hop, where)?.edge
        return found
          ? {
              kind: 'edge',
              el: found.el,
              pathEl: wireEl(found),
              headEl: `${found.el}h`,
              dashed: found.dashed,
              ...(found.dashed && { period: 10 }),
            }
          : []
      })
  const byPattern = (text: string, where: string): Target[] => {
    const hits = [...targets].filter(([id]) => matchesPattern(text, id)).map(([, target]) => target)
    if (!hits.length)
      err(`${where}: nothing has an id like "${text}"; ids: ${[...targets.keys()].join(', ') || 'none'}`)
    return hits
  }
  const byId = (id: string, where: string): Target[] => {
    const target = targets.get(id)
    if (target) return [target]
    const known = [...targets.keys()]
    err(
      `${where}: nothing is called "${id}"${didYouMean(id, known)} Ids: ${known.join(', ') || 'none (give a shape an id)'}`,
    )
    return []
  }
  return {
    edge,
    pick: (v, where) => {
      const names = Array.isArray(v) ? v.map(String) : isSpec(String(v)) ? [String(v)] : list(v)
      return names.flatMap((name) =>
        isSpec(name) ? byEdge(name, where) : name.includes('*') ? byPattern(name, where) : byId(name, where),
      )
    },
  }
}
