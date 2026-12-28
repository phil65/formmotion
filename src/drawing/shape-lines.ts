/** Lines and paths: what can be drawn, what dots run along, and what can have arrowheads. */
import { centreOf, moved, wayTo, type Point } from './box.js'
import type { Obj } from './input.js'
import { boxOfSegments, hullOfSegments, pathText, segmentsOf, turnPoint, type Segment } from './path.js'
import { NOTHING, styleOf, type Drawn, type Place } from './shape-parts.js'
import { esc, short } from './text.js'

/** The points themselves are turned, not the element: dots that run along a path don't see its transform. */
function turnedSegments(s: Obj, segments: Segment[], { num, where }: Place): Segment[] {
  const hull = hullOfSegments(segments)
  if (s.rotate === undefined || !hull) return segments
  const [degrees, centre] = [num(s.rotate, 0, where), centreOf(hull)]
  return segments.map((segment) => ({
    ...segment,
    points: segment.points.map((point) => turnPoint(point, degrees, centre)),
  }))
}

const HEADS: Record<string, { start?: boolean; end?: boolean }> = {
  end: { end: true },
  start: { start: true },
  both: { start: true, end: true },
}

/**
 * An arrowhead of length `long` with its tip at `p`; the line goes from there to `back`. It is a triangle of half the
 * size, outlined so thickly that all of it is filled: this way it always has the colour of the line's stroke.
 */
function headAt(p: Point, back: Point, long: number, id: string): string {
  const half = long / 2
  const foot = moved(p, back, long)
  // the circle that fits into it
  const r = (half * long) / (half + Math.hypot(long, half))
  const [cx, cy] = moved(foot, back, -r)
  const side: Point = [-back[1], back[0]]
  const corners = [p, moved(foot, side, half), moved(foot, side, -half)]
  return `<path${id} d="M${corners.map(([x, y]) => `${short((x + cx) / 2)} ${short((y + cy) / 2)}`).join('L')}Z" style="fill:none;stroke-width:${short(r)};stroke-dasharray:none;stroke-linejoin:miter"/>`
}

/** The tip and the way back from it, and the path with that end moved back into the head. */
function shortened(segments: Segment[], atStart: boolean, long: number) {
  const points = segments.flatMap((segment) => segment.points)
  const [first, step] = atStart ? [0, 1] : [points.length - 1, -1]
  const line = atStart ? points : points.toReversed()
  const tip = line[0]!
  const back = wayTo(tip, line.find(([x, y]) => x !== tip[0] || y !== tip[1]) ?? [tip[0] - 1, tip[1]])
  // the control point of a curve goes along, so that it still arrives the same way
  const curve = (atStart ? segments[1] : segments.at(-1))!.cmd === 'C'
  const by = curve ? long - 1 : Math.min(long - 1, Math.hypot(line[1]![0] - tip[0], line[1]![1] - tip[1]) * 0.9)
  const moving = curve ? [first, first + step] : [first]
  let index = 0
  const kept = segments.map((segment) => ({
    ...segment,
    points: segment.points.map((point) => (moving.includes(index++) ? moved(point, back, by) : point)),
  }))
  return { tip, back, kept }
}

/** How thick the line is, in px; what is no thickness is told once and counts as the usual one. */
function widthOf(s: Obj, place: Place): number {
  const width = place.num(s.width, 1.5, `${place.where}.width`)
  if (width > 0) return width
  place.err(`${place.where}.width: ${JSON.stringify(s.width)} is no thickness; write px above 0, like width: 2`)
  return 1.5
}

/** A group with the line and its heads in it: the group has the id and the style, and all that happens to the shape. */
function withHeads(s: Obj, given: Segment[], ends: { start?: boolean; end?: boolean }, place: Place): Drawn {
  const width = widthOf(s, place)
  const long = 4.5 + 3 * width
  let segments = given
  const heads: { tip: Point; back: Point }[] = []
  for (const atStart of [false, true]) {
    if (!(atStart ? ends.start : ends.end)) continue
    const { tip, back, kept } = shortened(segments, atStart, long)
    heads.push({ tip, back })
    segments = kept
  }
  const { el, idAttr, paint } = place
  const idOf = (part: string) => (el ? ` id="${el}${part}"` : '')
  const d = pathText(segments)
  const drawnHeads = heads.map(({ tip, back }) => headAt(tip, back, long, '')).join('')
  return {
    box: boxOfSegments(given),
    pathEl: el && `${el}p`,
    headEl: el && `${el}h`,
    line: { d, width, filled: paint(s.fill) !== 'none' },
    svg: `<g${idAttr} ${styleOf({ stroke: 'line', ...s }, 'none', paint)}><path${idOf('p')} d="${d}"/>${el ? `<g${idOf('h')}>${drawnHeads}</g>` : drawnHeads}</g>`,
  }
}

/** Which ends get a head; nothing (with an error when somebody asked for one) when there is none to get. */
function endsWithHead(s: Obj, segments: Segment[], { err, where }: Place) {
  if (s.arrow === undefined) return undefined
  const ends = Object.hasOwn(HEADS, String(s.arrow)) ? HEADS[String(s.arrow)] : undefined
  if (!ends) err(`${where}: arrow "${s.arrow}" is none of ${Object.keys(HEADS).join(', ')}`)
  if (segments.every(({ cmd }) => cmd !== 'Z')) return ends
  err(`${where}: a closed path has no end for an arrow; leave out the Z, or the arrow`)
  return undefined
}

/** A line is a path, so that it can be drawn and dots can run along it. */
export function line(s: Obj, place: Place): Drawn {
  const v = place.nums(s.line, 4, place.where, 'line: [x1, y1, x2, y2]')
  if (!v) return NOTHING
  const [x1, y1, x2, y2] = v as [number, number, number, number]
  const straight: Segment[] = [
    { cmd: 'M', points: [[x1, y1]] },
    { cmd: 'L', points: [[x2, y2]] },
  ]
  const segments = turnedSegments(s, straight, place)
  const ends = endsWithHead(s, segments, place)
  if (ends) return withHeads(s, segments, ends, place)
  const d = pathText(segments)
  return {
    box: boxOfSegments(segments),
    pathEl: place.el,
    line: { d, width: widthOf(s, place) },
    svg: `<path${place.idAttr} d="${d}" ${styleOf({ stroke: 'line', ...s }, 'none', place.paint)}/>`,
  }
}

export function path(s: Obj, place: Place): Drawn {
  const styled = s.fill === undefined && s.stroke === undefined ? { stroke: 'line', ...s } : s
  const segments = segmentsOf(s.path)
  if (!segments && (s.rotate !== undefined || s.arrow !== undefined))
    place.err(`${place.where}: path "${s.path}" can't be read; write path data like "M10 10C20 0 40 0 50 10"`)
  const own = segments && turnedSegments(s, segments, place)
  const ends = own && endsWithHead(s, own, place)
  if (ends && own.length > 1) return withHeads(s, own, ends, place)
  const d = own && s.rotate !== undefined ? pathText(own) : esc(s.path)
  return {
    box: own && boxOfSegments(own),
    pathEl: place.el,
    line: { d, width: widthOf(s, place), filled: place.paint(s.fill) !== 'none' },
    svg: `<path${place.idAttr} d="${d}" ${styleOf(styled, 'none', place.paint)}/>`,
  }
}
