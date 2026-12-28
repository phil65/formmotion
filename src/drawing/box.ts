/** Boxes: where something is and how much room it takes. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export type Point = [number, number]
/** How far something reaches past a box on each side. */
export interface Sides {
  left: number
  right: number
  top: number
  bottom: number
}

export const moved = ([x, y]: Point, [dx, dy]: Point, by: number): Point => [x + dx * by, y + dy * by]

/** Which way it is from one point to another, as a step of length 1. */
export function wayTo([x, y]: Point, [tx, ty]: Point): Point {
  const far = Math.hypot(tx - x, ty - y) || 1
  return [(tx - x) / far, (ty - y) / far]
}

export const centreOf = (b: Box): Point => [b.x + b.w / 2, b.y + b.h / 2]

export const NONE: Sides = { left: 0, right: 0, top: 0, bottom: 0 }

/** On each side the larger of the two. */
export const widest = (a: Sides, b: Sides): Sides => ({
  left: Math.max(a.left, b.left),
  right: Math.max(a.right, b.right),
  top: Math.max(a.top, b.top),
  bottom: Math.max(a.bottom, b.bottom),
})

export const grown = ({ x, y, w, h }: Box, { left, right, top, bottom }: Sides): Box => ({
  x: x - left,
  y: y - top,
  w: w + left + right,
  h: h + top + bottom,
})

export function boxOfPoints(xs: number[], ys: number[]): Box {
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

export function boxAround(boxes: Box[]): Box {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))]
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}
