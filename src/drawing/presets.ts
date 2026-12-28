/** `animate`: the steps or the motion that most diagrams want, written for the writer from the ranks and the edges. */
import type { Context } from './context.js'
import { edgeKey, type DiagramEdge } from './edges.js'
import { isObj, type Obj } from './input.js'
import type { DiagramNode } from './nodes.js'
import { isGap, type Diagram } from './ranks.js'
import { parseSpec } from './specs.js'

const HELP =
  'write animate: build (the diagram builds up in reading order), animate: flow (dots run along every edge) or animate: {walk: "a > b > c"} (a mark goes from node to node along the edges); every: seconds sets the pace'

type Way = 'build' | 'flow' | 'walk'
const WAYS: Way[] = ['build', 'flow', 'walk']
/** Seconds from one step to the next, or for a dot to run along an edge. */
const EVERY: Record<Way, number> = { build: 1.4, flow: 1.6, walk: 1.2 }

interface Asked {
  way: Way
  every: number
  /** The nodes of a walk, as written. */
  path?: string
}

function readAsked(given: unknown, { err, num, checkKeys }: Context): Asked | undefined {
  if (given === undefined || given === null || given === false) return undefined
  if (given === true) return { way: 'build', every: EVERY.build }
  if (given === 'build' || given === 'flow') return { way: given, every: EVERY[given] }
  const ways = isObj(given) ? WAYS.filter((way) => Object.hasOwn(given, way)) : []
  if (!isObj(given) || ways.length !== 1) return void err(`animate: ${HELP}`)
  checkKeys(given, [...WAYS, 'every'], 'animate')
  const way = ways[0]!
  const every = num(given.every, EVERY[way], 'animate.every')
  if (!(every > 0)) return void err(`animate.every: ${every} is no time; write seconds above 0, like every: 1.5`)
  if (way !== 'walk') return { way, every }
  if (typeof given.walk !== 'string') return void err(`animate.walk: write the nodes it visits, like walk: "a > b > c"`)
  return { way, every, path: given.walk }
}

const spec = ({ from, to }: DiagramEdge) => `${from} > ${to}`
const ids = (row: DiagramNode[]) => row.map((n) => n.id)

/** The ranks as `build` shows them: one of dots alone (a start marker) comes with the rank after it. */
function stagesOf(ranks: DiagramNode[][]): DiagramNode[][] {
  const stages: DiagramNode[][] = []
  let waiting: DiagramNode[] = []
  for (const row of ranks) {
    if (row.every((n) => n.shape === 'dot')) waiting = [...waiting, ...row]
    else {
      stages.push([...waiting, ...row])
      waiting = []
    }
  }
  if (waiting.length) stages.push([...(stages.pop() ?? []), ...waiting])
  return stages
}

/**
 * Rank after rank: the edges that lead there draw themselves, the nodes come and are marked, those before are done.
 * An edge inside a rank, or at one node, comes with the nodes; one that leads back is drawn when its rank is done.
 */
function buildSteps(ranks: DiagramNode[][], { edges }: Diagram, every: number): Obj[] {
  const stages = stagesOf(ranks)
  const stage = new Map(stages.flatMap((row, r) => row.map((n) => [n.id, r] as const)))
  const rankOf = (id: string) => stage.get(id)!
  const marked = (row: DiagramNode[]) => ids(row.filter((n) => n.shape !== 'dot'))
  const all = [...edges.values()]
  /** The edges to draw before rank `r` comes: those that lead there, and those back from the rank before. */
  const drawnAt = (r: number) => {
    const there = all.filter((e) => rankOf(e.to) === r && rankOf(e.from) < r)
    return [...there, ...all.filter((e) => rankOf(e.from) === r - 1 && rankOf(e.to) < r - 1)].map(spec)
  }
  const steps: Obj[] = stages.map((row, r) => {
    const inside = all.filter((e) => rankOf(e.from) === r && rankOf(e.to) === r)
    return {
      ...(drawnAt(r).length && { draw: drawnAt(r) }),
      show: [...ids(row), ...inside.map(spec)],
      mark: marked(row),
      ...(r > 0 && { done: marked(stages[r - 1]!) }),
      hold: every,
    }
  })
  if (!stages.length) return []
  const back = drawnAt(stages.length)
  return [...steps, { done: marked(stages.at(-1)!), ...(back.length ? { draw: back, hold: every } : { hold: 0 }) }]
}

/**
 * A dot on every edge, all the time; those of a later rank are behind, so that it looks like one stream, and those
 * that leave one rank side by side are spread over a round, so that they do not move as one.
 */
function flowMotion(ranks: DiagramNode[][], { nodes, edges }: Diagram, every: number): Obj[] {
  const rankOf = (e: DiagramEdge) => nodes.get(e.from)!.rank
  const moving = [...edges.values()].filter((e) => e.from !== e.to)
  const beside = (e: DiagramEdge) => moving.filter((other) => rankOf(other) === rankOf(e))
  return moving.map((e) => {
    const lane = beside(e)
    return { flow: spec(e), dur: every, delay: (rankOf(e) / ranks.length + lane.indexOf(e) / lane.length) * every }
  })
}

/** A dot runs from node to node; the node it leaves is marked while it is on its way. */
function walkSteps(path: string, { edges }: Diagram, every: number, ctx: Context): Obj[] {
  const links = parseSpec(path, 'animate.walk', ctx)
  if (links.some((link) => link.length !== 1)) {
    ctx.err(`animate.walk: "${path}" has a list in it; write one node after another, like walk: "a > b > c"`)
    return []
  }
  const hops = links.map((link) => link[0]!)
  const missing = hops.filter(({ from, to }) => !edges.has(edgeKey(from, to)) && !edges.has(edgeKey(to, from)))
  for (const { from, to } of missing)
    ctx.err(`animate.walk: there is no edge between "${from}" and "${to}"; a walk follows the edges of the diagram`)
  if (missing.length || !hops.length) return []
  const steps: Obj[] = hops.map(({ from, to }) => ({ flow: `${from} > ${to}`, mark: from, hold: every }))
  return [...steps, { mark: hops.at(-1)!.to, hold: every }]
}

/** The drawing with what `animate` asks for written out: steps for `build` and `walk`, motion for `flow`. */
export function withPreset(d: Obj, places: DiagramNode[][], diagram: Diagram, ctx: Context): Obj {
  const ranks = places.map((row) => row.filter((n) => !isGap(n)))
  const asked = readAsked(d.animate, ctx)
  if (!asked) return d
  const { way, every } = asked
  if (!diagram.nodes.size) {
    ctx.err('animate works on a diagram: it needs nodes and edges; shapes move with motion and steps')
    return d
  }
  if (way === 'flow') {
    const motion = flowMotion(ranks, diagram, every)
    // something else than a list there is told by the one who reads it
    return d.motion === undefined || Array.isArray(d.motion) ? { ...d, motion: [...(d.motion ?? []), ...motion] } : d
  }
  if (d.steps !== undefined) {
    ctx.err(`animate: ${way} writes the steps; leave out one of the two, animate or steps`)
    return d
  }
  const steps = way === 'walk' ? walkSteps(asked.path!, diagram, every, ctx) : buildSteps(ranks, diagram, every)
  return steps.length ? { ...d, steps } : d
}
