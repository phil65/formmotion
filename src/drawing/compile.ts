/** From the data of a drawing to one animated SVG (CSS and SMIL, no script). */
import { placeOnCanvas, readSize } from './canvas.js'
import { idMaker, type Context } from './context.js'
import { readEdges } from './edges.js'
import { placeFrames, readGroups } from './groups.js'
import { isObj } from './input.js'
import { layOutLayered } from './layered.js'
import { layOut } from './layout.js'
import { newMessages } from './messages.js'
import { marchingPaths, playMotion, type Playing } from './motion.js'
import { readNodes } from './nodes.js'
import { playSteps } from './play-steps.js'
import { withPreset } from './presets.js'
import { rankNodes, readDirection, type Diagram } from './ranks.js'
import { drawShapes } from './shapes.js'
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
  'layout',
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
  // a trial: pele's layout places the diagram, unless the ranks are written out
  if (d.layout !== undefined && d.layout !== 'layered') err('layout: the only one to ask for is "layered"')
  const early = d.layout === 'layered' && d.ranks === undefined && nodes.size ? readGroups(d, nodes, ctx) : undefined
  const layered = early && layOutLayered(d, size, diagram, early)
  const ranks = layered?.ranks ?? rankNodes(d, diagram, ctx)
  // what `animate` asks for is written out here: from now on it is steps and motion like any other
  const full = withPreset(d, ranks, diagram, ctx)
  const frames = early ?? readGroups(full, nodes, ctx)
  if (!layered) layOut(full, size, ranks, frames, diagram)
  // the arcs of long edges need room: frames and the drawing grow by it
  const arcs = layered ? [] : arcsOf(diagram)
  placeFrames(layered?.loose ?? frames, nodes, arcs, ctx)
  const rooms = layered ? [layered.room] : arcs.map((arc) => arc.room)
  const canvas = placeOnCanvas(full, size, { nodes, frames, rooms }, ctx)
  const wires = layered ? wiresOfRoutes(diagram, layered) : drawWires(diagram)

  const targets = diagramTargets(nodes, frames, ctx.paint)
  const shapes = drawShapes(full, canvas, targets, ctx)

  const sheet = new Sheet(ctx.elId)
  const lineOf = (pathEl: string) => shapes.lines.get(pathEl) ?? lineOfWire(wires, pathEl)
  const quiet = { ...ctx, err: () => {}, warn: () => {} }
  const marching = marchingPaths(full, finderOf(targets, edges, quiet))
  const stage: Stage = {
    ...ctx,
    find: finderOf(targets, edges, ctx),
    opacityOf: opacitiesOf(targets),
    lineOf,
    marching,
    sheet,
  }
  const timeline = readSteps(full, stage)
  const steps = timeline && playSteps(full, timeline, diagram, frames, canvas, stage)
  const motion = playMotion(full, stage)

  if (errors.length) return { errors, warnings }
  const svg = writeSvg(full, { theme, canvas, diagram, frames, wires, shapes, sheet })
  return { svg, errors, warnings, ...canvas, ...(steps ?? motion) }
}
