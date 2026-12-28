/** The edges of a diagram that pele's layout placed: each route becomes a curve with its arrowheads and label. */
import type { Point } from './box.js'
import type { Layered } from './layered.js'
import type { Diagram } from './ranks.js'
import { arrowhead, loopWire, type Wire } from './wires.js'
import { routePath } from '../vendor/pele/route.js'

/** How far inside an arrowhead the line stops. */
const TRIM = 8

export function wiresOfRoutes(diagram: Diagram, { routes, anchor }: Layered): Wire[] {
  const { nodes, edges } = diagram
  // the routes were made before the diagram was moved to its place in the drawing
  const [dx, dy] = anchor ? [anchor.node.x - anchor.at[0], anchor.node.y - anchor.at[1]] : [0, 0]
  return [...edges.values()].map((edge) => {
    if (edge.from === edge.to) return loopWire(edge, nodes.get(edge.from)!, diagram)
    const { route, label } = routes.get(edge)!
    const moved = route.map((v, i) => (i % 3 === 0 ? v + dx : i % 3 === 1 ? v + dy : v))
    const [atStart, atEnd] = [edge.kind === '<>', edge.kind !== '--']
    const path = routePath(moved, undefined, atStart ? TRIM : 0, atEnd ? TRIM : 0)
    const head =
      (atEnd ? arrowhead([path.ex, path.ey], [path.edx, path.edy], 1) : '') +
      (atStart ? arrowhead([path.sx, path.sy], [path.sdx, path.sdy], 1) : '')
    const at: Point = [label[0] + dx, label[1] + dy]
    const ends: [Point, Point] = [
      [path.sx, path.sy],
      [path.ex, path.ey],
    ]
    return { edge, d: path.d, head, label: at, side: 'top', on: true, ends }
  })
}
