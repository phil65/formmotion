/** Curves and what is in their way. */
import { boxOfPoints, grown, type Box, type Point } from './box.js'
import { roomOf, type DiagramNode } from './nodes.js'
import type { Diagram } from './ranks.js'

/** A curve by its ends and the two points that pull it. */
export type Curve = [Point, Point, Point, Point]

export function pointAt([s, c1, c2, t]: Curve, u: number): Point {
  const v = 1 - u
  const at = (k: 0 | 1) => v * v * v * s[k] + 3 * v * v * u * c1[k] + 3 * v * u * u * c2[k] + u * u * u * t[k]
  return [at(0), at(1)]
}

/** Points along the curve, near enough to each other that no node fits between two: the smallest is 44 px high. */
export function pointsOn(curve: Curve): Point[] {
  const far = curve.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - curve[i]![0], p[1] - curve[i]![1]), 0)
  const steps = Math.min(2000, Math.max(24, Math.ceil(far / 12)))
  return Array.from({ length: steps + 1 }, (_, i) => pointAt(curve, i / steps))
}

/** How near a line may come to a node. */
export const NEAR = { left: 6, right: 6, top: 6, bottom: 6 }

const within = ([x, y]: Point, b: Box) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h
const apart = (a: Box, b: Box) => a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h

/** The boxes that the curve runs through. A curve stays between its four points: most boxes are far from those. */
export function boxesOn(curve: Curve, boxes: Box[]): Box[] {
  const around = boxOfPoints(
    curve.map((p) => p[0]),
    curve.map((p) => p[1]),
  )
  const near = boxes.filter((box) => !apart(box, around))
  if (!near.length) return near
  const points = pointsOn(curve)
  return near.filter((box) => points.some((p) => within(p, box)))
}

/** Each node with its loop and the room a line keeps from it. */
export type Rooms = Map<DiagramNode, Box>
export const roomsOf = ({ nodes }: Diagram): Rooms =>
  new Map([...nodes.values()].map((n) => [n, grown(roomOf(n), NEAR)]))

/** The nodes that the curve of an edge from `a` to `b` runs behind, or closer to than it should. */
export function nodesOn(curve: Curve, a: DiagramNode, b: DiagramNode, rooms: Rooms): DiagramNode[] {
  const nodes = new Map([...rooms].map(([n, room]) => [room, n]))
  return boxesOn(curve, [...rooms.values()])
    .map((room) => nodes.get(room)!)
    .filter((n) => n !== a && n !== b)
}
