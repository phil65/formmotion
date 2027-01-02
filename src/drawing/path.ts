/** Path data read into absolute points: for the box around them, to turn them, and to see where they begin and end. */
import { boxOfPoints, type Box, type Point } from './box.js'
import { short } from './text.js'

/** `M`, `L`, `C`, `Q` with their points, or `Z`. The other commands are made into these. */
export interface Segment {
  cmd: 'M' | 'L' | 'C' | 'Q' | 'Z'
  points: Point[]
  /** A piece of an arc: its control points may lie outside the arc. */
  arc?: boolean
}

/** How many numbers one round of a command takes. */
const ARGS = new Map(Object.entries({ M: 2, L: 2, T: 2, C: 6, S: 4, Q: 4, H: 1, V: 1, A: 7, Z: 0 }))
const COMMAND = /([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi
const NUMBER = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?`
const GAP = String.raw`[\s,]*`
const NUMBERS = new RegExp(NUMBER, 'gi')
/** The two flags of an arc may stand without a space: `0 01.5.5`. */
const ARC = new RegExp(
  [...Array(3).fill(`(${NUMBER})`), '([01])', '([01])', `(${NUMBER})`, `(${NUMBER})`].join(GAP),
  'gi',
)

/** The numbers after a command; nothing when they are not such as it needs. */
function argsOf(cmd: string, text: string): number[] | undefined {
  const pattern = cmd === 'A' ? ARC : NUMBERS
  if (text.replace(pattern, '').replace(/[\s,]/g, '') !== '') return undefined
  const args = [...text.matchAll(pattern)].flatMap((found) => (cmd === 'A' ? found.slice(1) : found[0])).map(Number)
  const per = ARGS.get(cmd)!
  return (per ? args.length > 0 && args.length % per === 0 : !args.length) ? args : undefined
}

/** An arc as curves of a quarter turn at most, each with its control points and its end. */
function curvesOfArc(from: Point, args: number[], to: Point): Point[][] {
  const [rx, ry] = [Math.abs(args[0]!), Math.abs(args[1]!)]
  if (!rx || !ry || (from[0] === to[0] && from[1] === to[1])) return [[from, to, to]]
  const [cos, sin] = [Math.cos((args[2]! * Math.PI) / 180), Math.sin((args[2]! * Math.PI) / 180)]
  // the ellipse as a circle of radius 1; it grows when it is too small to reach from one end to the other
  const flat = ([x, y]: Point): Point => [(x * cos + y * sin) / rx, (y * cos - x * sin) / ry]
  const [[ax, ay], [bx, by]] = [flat(from), flat(to)]
  const half = Math.hypot(bx - ax, by - ay) / 2
  const r = Math.max(1, half)
  const off = Math.sqrt(Math.max(0, r * r - half * half)) * (args[3] === args[4] ? -1 : 1)
  const [cx, cy] = [(ax + bx) / 2 - ((by - ay) / 2 / half) * off, (ay + by) / 2 + ((bx - ax) / 2 / half) * off]
  const start = Math.atan2(ay - cy, ax - cx)
  let turn = Math.atan2(by - cy, bx - cx) - start
  if (args[4] && turn < 0) turn += 2 * Math.PI
  if (!args[4] && turn > 0) turn -= 2 * Math.PI
  const count = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-6))
  const step = turn / count
  const pull = (4 / 3) * Math.tan(step / 4)
  /** A point at an angle, moved along the circle's direction there. */
  const at = (angle: number, along: number): Point => {
    const x = (cx + r * (Math.cos(angle) - along * Math.sin(angle))) * rx
    const y = (cy + r * (Math.sin(angle) + along * Math.cos(angle))) * ry
    return [x * cos - y * sin, x * sin + y * cos]
  }
  return Array.from({ length: count }, (_, i) => {
    const [a, b] = [start + i * step, start + (i + 1) * step]
    return [at(a, pull), at(b, -pull), i === count - 1 ? to : at(b, 0)]
  })
}

const mirrored = ([x, y]: Point, [cx, cy]: Point): Point => [2 * cx - x, 2 * cy - y]

/** One round of a command; `from` is what its numbers count from, `last` the segment before. */
function drawnBy(cmd: string, args: number[], from: Point, here: Point, last: Segment | undefined): Segment[] {
  const [ox, oy] = from
  if (cmd === 'H') return [{ cmd: 'L', points: [[args[0]! + ox, here[1]]] }]
  if (cmd === 'V') return [{ cmd: 'L', points: [[here[0], args[0]! + oy]] }]
  if (cmd === 'A')
    return curvesOfArc(here, args, [args[5]! + ox, args[6]! + oy]).map((points) => ({ cmd: 'C', points, arc: true }))
  const points = Array.from({ length: args.length / 2 }, (_, k): Point => [args[2 * k]! + ox, args[2 * k + 1]! + oy])
  if (cmd !== 'S' && cmd !== 'T') return [{ cmd: cmd as Segment['cmd'], points }]
  const curve = cmd === 'S' ? 'C' : 'Q'
  const goesOn = last?.cmd === curve && !last.arc
  return [{ cmd: curve, points: [goesOn ? mirrored(last.points.at(-2)!, here) : here, ...points] }]
}

/** The segments of path data; nothing when they can't be read. */
export function segmentsOf(d: unknown): Segment[] | undefined {
  if (!/^\s*M/i.test(String(d))) return undefined
  const all: Segment[] = []
  let here: Point = [0, 0]
  let begin = here
  for (const [, letter, rest] of String(d).matchAll(COMMAND)) {
    const cmd = letter!.toUpperCase()
    const args = argsOf(cmd, rest!)
    if (!args) return undefined
    if (cmd === 'Z') {
      all.push({ cmd, points: [] })
      here = begin
    }
    const per = ARGS.get(cmd)!
    for (let i = 0; i < args.length; i += per) {
      const from: Point = letter === cmd ? [0, 0] : here
      // more points after an M are lines
      all.push(...drawnBy(cmd === 'M' && i ? 'L' : cmd, args.slice(i, i + per), from, here, all.at(-1)))
      here = all.at(-1)!.points.at(-1)!
      if (cmd === 'M' && !i) begin = here
    }
  }
  return all
}

const boxOf = (points: Point[]): Box | undefined =>
  points.length
    ? boxOfPoints(
        points.map(([x]) => x),
        points.map(([, y]) => y),
      )
    : undefined

/** The box around the points of a path, control points included; of an arc only its ends count. */
export const boxOfSegments = (segments: Segment[]): Box | undefined =>
  boxOf(segments.flatMap(({ points, arc }) => (arc ? points.slice(-1) : points)))

/** The box around the whole of it, arcs too. */
export const hullOfSegments = (segments: Segment[]): Box | undefined => boxOf(segments.flatMap(({ points }) => points))

export function turnPoint([x, y]: Point, degrees: number, [cx, cy]: Point): Point {
  const angle = (degrees * Math.PI) / 180
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  return [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos]
}

export const pathText = (segments: Segment[]): string =>
  segments.map(({ cmd, points }) => cmd + points.map(([x, y]) => `${short(x)} ${short(y)}`).join(' ')).join('')

const at = (points: Point[], u: number): Point => {
  if (points.length === 1) return points[0]!
  const [a, b] = [at(points.slice(0, -1), u), at(points.slice(1), u)]
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
}

const MAX_SEGMENT_SAMPLES = 2000
const MAX_PATH_SAMPLES = 10_000

/** Points along a path, at most about `step` apart. */
export function pointsAlong(d: string, step = 6): Point[] {
  const out: Point[] = []
  let here: Point = [0, 0]
  let begin: Point = [0, 0]
  for (const { cmd, points } of segmentsOf(d) ?? []) {
    if (out.length >= MAX_PATH_SAMPLES) break
    if (cmd === 'Z') {
      if (here[0] !== begin[0] || here[1] !== begin[1]) {
        const far = Math.hypot(begin[0] - here[0], begin[1] - here[1])
        const count = Math.min(MAX_PATH_SAMPLES - out.length, MAX_SEGMENT_SAMPLES, Math.max(1, Math.ceil(far / step)))
        for (let i = 1; i <= count; i++) out.push(at([here, begin], i / count))
      }
      here = begin
      continue
    }
    const all = cmd === 'M' ? points : [here, ...points]
    const far = all.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - all[i]![0], p[1] - all[i]![1]), 0)
    const count = Math.min(MAX_PATH_SAMPLES - out.length, MAX_SEGMENT_SAMPLES, Math.max(1, Math.ceil(far / step)))
    for (let i = cmd === 'M' ? count : 1; i <= count; i++) out.push(at(all, i / count))
    here = points.at(-1)!
    if (cmd === 'M') begin = here
  }
  return out
}
