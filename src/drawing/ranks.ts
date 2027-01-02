/** Which node stands in which column (`dir: right`) or row (`dir: down`). */
import { NONE } from './box.js'
import type { Context } from './context.js'
import type { Edges } from './edges.js'
import { list, type Obj } from './input.js'
import { knownNodes, type DiagramNode, type Nodes } from './nodes.js'

export interface Diagram {
  nodes: Nodes
  edges: Edges
  /** The ranks are columns, side by side; otherwise rows, one below the other. */
  across: boolean
}

export function readDirection(d: Obj, { err }: Context): boolean {
  if (d.dir !== undefined && !['right', 'down'].includes(d.dir)) err(`dir: "${d.dir}" is neither right nor down`)
  return (d.dir ?? 'right') !== 'down'
}

/** In a rank that is written out: a place that stays empty, as large as a node, so that the others stand in line. */
const GAP = '_'
export const isGap = ({ shape }: DiagramNode) => shape === 'gap'
const gap = (): DiagramNode => ({
  ...{ id: GAP, el: '', label: '', shape: 'gap', double: false, rank: 0, past: NONE, hung: NONE },
  ...{ x: 0, y: 0, w: 104, h: 44 },
})

/** The ranks with each dot that they leave out before the one node it has an edge with: a start marker. */
function withDots(ranks: DiagramNode[][], left: DiagramNode[], { nodes, edges }: Diagram): DiagramNode[] {
  const rest: DiagramNode[] = []
  for (const dot of left) {
    const ends = [...edges.values()].filter((e) => e.from === dot.id || e.to === dot.id)
    const other = ends.length === 1 ? nodes.get(ends[0]!.from === dot.id ? ends[0]!.to : ends[0]!.from) : undefined
    const row = other && ranks.find((rank) => rank.includes(other))
    if (dot.shape !== 'dot' || !row) rest.push(dot)
    else if (row === ranks[0]) ranks.unshift([dot])
    else row.splice(row.indexOf(other!), 0, dot)
  }
  return rest
}

function givenRanks(given: unknown[], diagram: Diagram, ctx: Context): DiagramNode[][] {
  const { nodes } = diagram
  given.forEach((entry, i) => {
    if (!list(entry).length)
      ctx.err(`ranks[${i}] is empty: write the ids of one rank per entry, like ranks: [a, "b, c", d]`)
  })
  const seen = new Map<string, number>()
  const placeOf = (id: string, i: number) => {
    if (id === GAP && !nodes.has(GAP)) return [gap()]
    const found = knownNodes([id], nodes, `ranks[${i}]`, ctx)
    if (!found.length) return []
    const first = seen.get(id)
    if (first !== undefined) {
      ctx.err(`ranks[${i}]: "${id}" is in ranks[${first}] already; each node stands in one rank`)
      return []
    }
    seen.set(id, i)
    return found
  }
  // A rank without nodes has no width: left in, everything after it would stand nowhere.
  const ranks = given
    .map((entry, i) => list(entry).flatMap((id) => placeOf(id, i)))
    .filter((rank) => rank.some((n) => !isGap(n)))
  const placed = new Set(ranks.flat())
  const left = withDots(
    ranks,
    [...nodes.values()].filter((n) => !placed.has(n)),
    diagram,
  )
  if (left.length) {
    ctx.warn(`ranks leaves out ${left.map((n) => n.id).join(', ')}: they got a rank of their own at the end`)
    ranks.push(left)
  }
  return ranks
}

/**
 * The nodes in the order a reader meets them: first those that nothing points at, then the others, each group as
 * the edges name them (`nodes` lists only those with a look of their own, in any order). The layout walks them in
 * this order, so a circle is cut where its reader would say it ends.
 */
export function readingOrder(nodes: Nodes, edges: Edges): string[] {
  const pointedAt = new Set([...edges.values()].filter(({ from, to }) => from !== to).map(({ to }) => to))
  const ids = [...new Set([...[...edges.values()].flatMap(({ from, to }) => [from, to]), ...nodes.keys()])]
  return [...new Set([...ids.filter((id) => !pointedAt.has(id)), ...ids])]
}

/** The nodes from first to last, and for each those that point at it. */
interface Order {
  ids: string[]
  before: Map<string, string[]>
}

/**
 * An order in which each node comes behind those that point at it. The edges that close a circle do not count: the
 * ones that lead back to a node the walk came through. The walk begins where nothing points at, then goes on in the
 * order the edges name the nodes, so a circle is cut where its reader would say it ends. No call calls itself here: a
 * chain can be as long as it likes.
 */
function orderOf(nodes: Nodes, edges: Edges): Order {
  const after = new Map<string, string[]>()
  for (const { from, to } of edges.values()) after.set(from, [...(after.get(from) ?? []), to])
  const before = new Map<string, string[]>()
  const state = new Map<string, 'open' | 'done'>()
  const left: string[] = []
  const walk = (first: string): void => {
    // each node on the way with the number of its edges that are looked at
    const way: [string, number][] = [[first, 0]]
    state.set(first, 'open')
    while (way.length) {
      const here = way.at(-1)!
      const [id, looked] = here
      const to = after.get(id)?.[looked]
      here[1]++
      if (to === undefined) {
        state.set(id, 'done')
        left.push(id)
        way.pop()
      } else if (state.get(to) !== 'open') {
        before.set(to, [...(before.get(to) ?? []), id])
        if (!state.has(to)) {
          state.set(to, 'open')
          way.push([to, 0])
        }
      }
    }
  }
  for (const id of readingOrder(nodes, edges)) if (!state.has(id)) walk(id)
  // a node is left only when all it points at are: backwards, each comes behind those that point at it
  return { ids: left.toReversed(), before }
}

/**
 * Each node one rank behind the last of those that point at it: the ranks a reader counts. Where the layered layout
 * puts a node is its own matter.
 */
export function ranksFromEdges(nodes: Nodes, edges: Edges): DiagramNode[][] {
  const { ids, before } = orderOf(nodes, edges)
  const rankOf = new Map<string, number>()
  for (const id of ids) rankOf.set(id, Math.max(-1, ...(before.get(id) ?? []).map((from) => rankOf.get(from)!)) + 1)
  const ranks: DiagramNode[][] = []
  for (const n of nodes.values()) (ranks[rankOf.get(n.id)!] ??= []).push(n)
  return ranks.filter(Boolean)
}

/** The nodes by rank, as `ranks` writes them; each node is told its own. */
export function rankNodes(d: Obj, diagram: Diagram, ctx: Context): DiagramNode[][] {
  let ranks: DiagramNode[][] = []
  if (Array.isArray(d.ranks)) ranks = givenRanks(d.ranks, diagram, ctx)
  else if (d.ranks !== undefined)
    ctx.err('ranks: write a list; each entry names the nodes of one column (dir: right) or row (dir: down)')
  ranks.forEach((row, r) => row.forEach((n) => (n.rank = r)))
  return ranks
}
