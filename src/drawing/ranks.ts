/** Which node stands in which column (`dir: right`) or row (`dir: down`). */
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

function givenRanks(given: unknown[], nodes: Nodes, ctx: Context): DiagramNode[][] {
  given.forEach((entry, i) => {
    if (!list(entry).length)
      ctx.err(`ranks[${i}] is empty: write the ids of one rank per entry, like ranks: [a, "b, c", d]`)
  })
  // A rank without nodes has no width: left in, everything after it would stand nowhere.
  const ranks = given
    .map((entry, i) => knownNodes(list(entry), nodes, `ranks[${i}]`, ctx))
    .filter((rank) => rank.length)
  const placed = new Set(ranks.flat())
  const left = [...nodes.values()].filter((n) => !placed.has(n))
  if (left.length) {
    ctx.warn(`ranks leaves out ${left.map((n) => n.id).join(', ')}: they got a rank of their own at the end`)
    ranks.push(left)
  }
  return ranks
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
  const pointedAt = new Set<string>()
  for (const { from, to } of edges.values()) {
    after.set(from, [...(after.get(from) ?? []), to])
    if (from !== to) pointedAt.add(to)
  }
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
  // as the edges name them: `nodes` lists only those with a look of their own, in any order
  const ids = [...new Set([...[...edges.values()].flatMap(({ from, to }) => [from, to]), ...nodes.keys()])]
  for (const id of [...ids.filter((id) => !pointedAt.has(id)), ...ids]) if (!state.has(id)) walk(id)
  // a node is left only when all it points at are: backwards, each comes behind those that point at it
  return { ids: left.toReversed(), before }
}

/** Each node one rank behind the last of those that point at it. */
function ranksFromEdges(nodes: Nodes, edges: Edges): DiagramNode[][] {
  const { ids, before } = orderOf(nodes, edges)
  const rankOf = new Map<string, number>()
  for (const id of ids) rankOf.set(id, Math.max(-1, ...(before.get(id) ?? []).map((from) => rankOf.get(from)!)) + 1)
  const ranks: DiagramNode[][] = []
  for (const n of nodes.values()) (ranks[rankOf.get(n.id)!] ??= []).push(n)
  return ranks.filter(Boolean)
}

/** The nodes by rank; each node is told its own. */
export function rankNodes(d: Obj, { nodes, edges }: Diagram, ctx: Context): DiagramNode[][] {
  let ranks: DiagramNode[][] = []
  if (d.ranks === undefined) ranks = ranksFromEdges(nodes, edges)
  else if (Array.isArray(d.ranks)) ranks = givenRanks(d.ranks, nodes, ctx)
  else ctx.err('ranks: write a list; each entry names the nodes of one column (dir: right) or row (dir: down)')
  ranks.forEach((row, r) => row.forEach((n) => (n.rank = r)))
  return ranks
}
