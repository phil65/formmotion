/** From the data of a drawing to one animated SVG (CSS and SMIL, no script). */
import { anchorsOf, hangs, type Meetings } from './anchors.js'
import { widest, type Box, type Sides } from './box.js'
import { overflow, placeOnCanvas, readSize, type Canvas, type Content } from './canvas.js'
import { readLoop } from './clock.js'
import { idMaker, type Context } from './context.js'
import { readEdges } from './edges.js'
import { placeFrames, placeNames, readGroups } from './groups.js'
import { isObj } from './input.js'
import { layOutLayered } from './layered.js'
import { layOut, LOOSE } from './layout.js'
import { Looks } from './looks.js'
import { newMessages, type Messages } from './messages.js'
import { marchingPaths, playMotion, type Playing } from './motion.js'
import { pointsAlong } from './path.js'
import { readNodes, type DiagramNode, type Nodes } from './nodes.js'
import { playSteps } from './play-steps.js'
import { withPreset } from './presets.js'
import { rankNodes, readDirection, type Diagram } from './ranks.js'
import { drawShapes, type Hung } from './shapes.js'
import { Sheet, type Stage } from './sheet.js'
import { readSteps } from './steps.js'
import { readCaption } from './style.js'
import { diagramTargets, finderOf, opacitiesOf } from './targets.js'
import { readTheme } from './theme.js'
import { wiresOfRoutes } from './route-wires.js'
import { drawWires, lineOfWire, type Arc, type Wire } from './wires.js'
import { writeSvg } from './write.js'

const KEYS = [
  'version',
  'title',
  'size',
  'theme',
  'accent',
  'background',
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
  'fade',
  'caption',
]

export interface Result extends Partial<Playing> {
  svg?: string
  errors: string[]
  warnings: string[]
  width?: number
  height?: number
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
  for (const { box, on, whole } of hung) {
    if (!whole || on.length !== 1 || !isNode.has(on[0]!.box)) continue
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
  const named = readTheme(d, messages)
  const elId = idMaker(d)
  const looks = new Looks(elId, named.paint, err, !named.auto)
  const theme = { ...named, paint: looks.paint }
  const ctx: Context = { ...messages, paint: looks.paint, elId, looks }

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
  // where the edges meet the nodes, as they stand: a text on a node keeps off them
  const meetings: Meetings = { at: new Map(), straight: !!early }
  const meet = (wires: Wire[]) => {
    meetings.at.clear()
    for (const { edge, ends } of wires)
      ends?.forEach((p, i) => {
        const n = nodes.get(i ? edge.to : edge.from)!
        meetings.at.set(n, [...(meetings.at.get(n) ?? []), p])
      })
  }
  const anchors = anchorsOf(nodes, frames, meetings)
  const hanging = Array.isArray(full.shapes) && full.shapes.some(hangs)
  // the gaps between written ranks are at their least that way, once the size has turned out smaller than the diagram
  let tight = LOOSE
  /** The rest of the placing, for a drawing of this size: the frames, and what needs room besides nodes and frames. */
  const arrange = (asked: Canvas | undefined, again: boolean, say: Messages) => {
    if (again && early) layered = layOutLayered(d, asked, diagram, early)
    if (!layered) layOut(full, asked, ranks, frames, diagram, tight)
    // the arcs of long edges need room: frames and the drawing grow by it
    const drawn = layered ? wiresOfRoutes(diagram, layered) : drawWires(diagram)
    const arcs = layered ? [] : drawn.filter((wire): wire is Arc => !!wire.room)
    meet(drawn)
    placeFrames(frames, layered?.loose, nodes, arcs, { ...ctx, ...say })
    const rooms = layered?.rooms ?? arcs.map((arc) => arc.room)
    // the shapes that hang on nodes too: they are drawn once here, only to see how far they reach
    const ids = idMaker(d)
    const tried = new Looks(ids, named.paint, () => {}, false)
    const unseen = { ...newMessages(), paint: tried.paint, elId: ids, looks: tried }
    const hung = hanging ? drawShapes(full, { width: 0, height: 0 }, new Map(), anchors, unseen).hung : []
    return { rooms, hung }
  }
  // each placing says what it finds; only what the last one says counts
  let said = newMessages()
  const again = (asked: Canvas | undefined) => arrange(asked, true, (said = newMessages()))
  let placed = arrange(size, false, said)
  // what hangs on one node needs room beside it: with that the nodes are placed once more
  if (keepRoom(placed.hung, nodes)) placed = again(size)
  // the nodes were spread over the size; what stands around them (arcs, frames, shapes on frames) may then need more
  // than it has: once more with that much less to spread over
  const content = (): Content => ({ nodes, frames, rooms: [...placed.rooms, ...placed.hung.map((h) => h.box)] })
  // the overflow doesn't shrink evenly with the size, so a few times; and when it stays, the nodes stand as they would
  // without a size, where that fits
  const isOver = () => {
    const over = size && overflow(full, size, content())
    return over && (over.width > 0.01 || over.height > 0.01) ? over : undefined
  }
  const fit = () => {
    let asked = size
    for (let round = 0, over = isOver(); asked && over && round < 3; round++, over = isOver()) {
      asked = { width: Math.max(1, asked.width - over.width), height: Math.max(1, asked.height - over.height) }
      placed = again(asked)
    }
    if (!isOver()) return
    placed = again(undefined)
    if (isOver()) placed = again(asked)
  }
  fit()
  // still more than the size has: the same with the gaps at their least that way, when that takes something off it
  // (it does not when a title or one rank is what needs the room)
  const over = isOver()
  if (over && !layered) {
    tight = { x: over.width > 0.01, y: over.height > 0.01 }
    placed = again(size)
    fit()
    const still = isOver()
    if (still && still.width > over.width - 0.01 && still.height > over.height - 0.01) {
      tight = LOOSE
      placed = again(size)
      fit()
    }
  }
  said.errors.forEach(ctx.err)
  said.warnings.forEach(ctx.warn)
  const canvas = placeOnCanvas(full, size, content(), ctx)
  const wires = layered ? wiresOfRoutes(diagram, layered) : drawWires(diagram, frames)
  meet(wires)
  if (frames.length)
    placeNames(
      frames,
      wires.map((wire) => pointsAlong(wire.d)),
    )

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
    round: readLoop(full, ctx),
    sheet,
  }
  const timeline = readSteps(full, stage)
  const steps = timeline && playSteps(full, timeline, diagram, frames, shapes.followers, shapes.parents, canvas, stage)
  const motion = playMotion(full, stage)
  const caption = readCaption(full, ctx)

  if (errors.length) return { errors, warnings }
  const svg = writeSvg(full, { theme, canvas, diagram, frames, wires, shapes, sheet, looks, caption })
  // the card's fill is read only there
  if (errors.length) return { errors, warnings }
  return { svg, errors, warnings, ...canvas, ...(steps ?? motion) }
}
