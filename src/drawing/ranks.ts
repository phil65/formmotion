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

/** Each node one rank behind the last of those that point at it; an edge that closes a circle does not count. */
function ranksFromEdges(nodes: Nodes, edges: Edges): DiagramNode[][] {
  const before = new Map<string, string[]>()
  for (const e of edges.values()) before.set(e.to, [...(before.get(e.to) ?? []), e.from])
  const known = new Map<string, number>()
  const open = new Set<string>()
  const rankOf = (id: string): number => {
    if (known.has(id)) return known.get(id)!
    if (open.has(id)) return -1
    open.add(id)
    const rank = Math.max(-1, ...(before.get(id) ?? []).map(rankOf)) + 1
    open.delete(id)
    known.set(id, rank)
    return rank
  }
  const ranks: DiagramNode[][] = []
  for (const n of nodes.values()) (ranks[rankOf(n.id)] ??= []).push(n)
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
