/** From the data of a drawing to one animated SVG (CSS and SMIL, no script). */
import { anchorsOf, hangs } from './anchors.js'
import { boxAround, widest, type Box, type Sides } from './box.js'
import { placeOnCanvas, readSize, type Canvas } from './canvas.js'
import { idMaker, type Context } from './context.js'
import { readEdges } from './edges.js'
import { placeFrames, readGroups } from './groups.js'
import { isObj } from './input.js'
import { layOutLayered } from './layered.js'
import { layOut } from './layout.js'
import { newMessages, type Messages } from './messages.js'
import { marchingPaths, playMotion, type Playing } from './motion.js'
import { readNodes, roomOf, type DiagramNode, type Nodes } from './nodes.js'
import { playSteps } from './play-steps.js'
import { withPreset } from './presets.js'
import { rankNodes, readDirection, type Diagram } from './ranks.js'
import { drawShapes, type Hung } from './shapes.js'
import { Sheet, type Stage } from './sheet.js'
import { readSteps } from './steps.js'
import { diagramTargets, finderOf, opacitiesOf } from './targets.js'
import { readTheme } from './theme.js'
import { wiresOfRoutes } from './route-wires.js'
import { arcsOf, drawWires, lineOfWire } from './wires.js'
import { writeSvg } from './write.js'

const KEYS = [
  'version',
  'title',
  'size',
  'theme',
  'accent',
  'dir',
  'ranks',
  'nodes',
  'edges',
  'groups',
  'shapes',
  'motion',
  'steps',
  'animate',
  'loop',
  'end',
]

export interface Result extends Partial<Playing> {
  svg?: string
  errors: string[]
  warnings: string[]
  width?: number
  height?: number
}

/** How far the shapes that hang on nodes reach past all the rest; nothing when they stay inside. */
function reachPast(hung: Box[], rest: Box[]): Sides | undefined {
  if (!hung.length || !rest.length) return undefined
  const [inner, outer] = [boxAround(rest), boxAround([...rest, ...hung])]
  const past = {
    left: inner.x - outer.x,
    right: outer.x + outer.w - inner.x - inner.w,
    top: inner.y - outer.y,
    bottom: outer.y + outer.h - inner.y - inner.h,
  }
  return Object.values(past).some((by) => by > 0.5) ? past : undefined
}

/** What reaches this little past a node needs no room: the gaps between nodes and the edge of a frame have it. */
const FREE = 12
/** Around what needs room. */
const AIR = 6

/**
 * Gives each node the room that the shapes hanging on it alone need beside it. Says whether a node needs more than it
 * had, so that the nodes are placed once more.
 */
function keepRoom(hung: Hung[], nodes: Nodes): boolean {
  const isNode = new Set<Box>(nodes.values())
  let more = false
  for (const { box, on } of hung) {
    if (on.length !== 1 || !isNode.has(on[0]!.box)) continue
    const n = on[0]!.box as DiagramNode
    const reach = [n.x - box.x, box.x + box.w - n.x - n.w, n.y - box.y, box.y + box.h - n.y - n.h]
    const [left, right, top, bottom] = reach.map((by) => (by > FREE ? Math.ceil(by) + AIR : 0)) as [
      number,
      number,
      number,
      number,
    ]
    const room = widest(n.hung, { left, right, top, bottom })
    more ||= Object.entries(room).some(([side, by]) => by > n.hung[side as keyof Sides])
    n.hung = room
  }
  return more
}

/**
 * The stages in order. Each says what is wrong and goes on, so that one call finds as much as it can. The order counts:
 * ids, keyframes and messages come out in the order in which they are made.
 */
export function compile(d: unknown): Result {
  const messages = newMessages()
  const { errors, warnings, err } = messages
  if (!isObj(d)) {
    err('the drawing is a map with keys like title, nodes, edges, shapes, motion, steps')
    return { errors, warnings }
  }
  messages.checkKeys(d, KEYS, 'top level')
  if (d.version !== 0) err('write "version: 0" at the top: this format is a trial')
  const theme = readTheme(d, messages)
  const ctx: Context = { ...messages, paint: theme.paint, elId: idMaker(d) }

  const nodes = readNodes(d, ctx)
  const edges = readEdges(d, nodes, ctx)
  const diagram: Diagram = { nodes, edges, across: readDirection(d, ctx) }
  const size = readSize(d, ctx)
  // the layered layout places the diagram, unless its ranks are written out: then the nodes stand as written
  const early = d.ranks === undefined && nodes.size ? readGroups(d, nodes, ctx) : undefined
  let layered = early && layOutLayered(d, size, diagram, early)
  const ranks = layered?.ranks ?? rankNodes(d, diagram, ctx)
  // what `animate` asks for is written out here: from now on it is steps and motion like any other
  const full = withPreset(d, ranks, diagram, ctx)
  const frames = early ?? readGroups(full, nodes, ctx)
  const anchors = anchorsOf(nodes, frames)
  const hanging = Array.isArray(full.shapes) && full.shapes.some(hangs)
  /** The rest of the placing, for a drawing of this size: the frames, and what needs room besides nodes and frames. */
  const arrange = (asked: Canvas | undefined, again: boolean, say: Messages) => {
    if (again && early) layered = layOutLayered(d, asked, diagram, early)
    if (!layered) layOut(full, asked, ranks, frames, diagram)
    // the arcs of long edges need room: frames and the drawing grow by it
    const arcs = layered ? [] : arcsOf(diagram)
    placeFrames(layered?.loose ?? frames, nodes, arcs, { ...ctx, ...say })
    const rooms = layered?.rooms ?? arcs.map((arc) => arc.room)
    // the shapes that hang on nodes too: they are drawn once here, only to see how far they reach
    const unseen = { ...newMessages(), paint: ctx.paint, elId: idMaker(d) }
    const hung = hanging ? drawShapes(full, { width: 0, height: 0 }, new Map(), anchors, unseen).hung : []
    return { rooms, hung }
  }
  // each placing says what it finds; only what the last one says counts
  let said = newMessages()
  const again = (asked: Canvas | undefined) => arrange(asked, true, (said = newMessages()))
  let placed = arrange(size, false, said)
  // what hangs on one node needs room beside it: with that the nodes are placed once more
  if (keepRoom(placed.hung, nodes)) placed = again(size)
  // where the others reach past the diagram, a size has that much less room for it: once more
  const reach = placed.hung.map((h) => h.box)
  const past =
    size && reachPast(reach, [...[...nodes.values()].map(roomOf), ...frames.map((f) => f.box), ...placed.rooms])
  if (size && past)
    placed = again({ width: size.width - past.left - past.right, height: size.height - past.top - past.bottom })
  said.errors.forEach(ctx.err)
  said.warnings.forEach(ctx.warn)
  const rooms = [...placed.rooms, ...placed.hung.map((h) => h.box)]
  const canvas = placeOnCanvas(full, size, { nodes, frames, rooms }, ctx)
  const wires = layered ? wiresOfRoutes(diagram, layered) : drawWires(diagram)

  const targets = diagramTargets(nodes, frames, ctx.paint)
  const shapes = drawShapes(full, canvas, targets, anchors, ctx)

  const sheet = new Sheet(ctx.elId)
  const lineOf = (pathEl: string) => shapes.lines.get(pathEl) ?? lineOfWire(wires, pathEl)
  const quiet = { ...ctx, err: () => {}, warn: () => {} }
  const marching = marchingPaths(full, finderOf(targets, edges, quiet))
  const stage: Stage = {
    ...ctx,
    find: finderOf(targets, edges, ctx),
    opacityOf: opacitiesOf(targets, shapes.followers),
    lineOf,
    marching,
    sheet,
  }
  const timeline = readSteps(full, stage)
  const steps = timeline && playSteps(full, timeline, diagram, frames, shapes.followers, canvas, stage)
  const motion = playMotion(full, stage)

  if (errors.length) return { errors, warnings }
  const svg = writeSvg(full, { theme, canvas, diagram, frames, wires, shapes, sheet })
  return { svg, errors, warnings, ...canvas, ...(steps ?? motion) }
}
