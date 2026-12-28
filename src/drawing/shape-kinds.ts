/** One function per kind of shape: what somebody wrote becomes an element. */
import { boxAround, boxOfPoints, centreOf, type Box } from './box.js'
import type { Context } from './context.js'
import type { Obj } from './input.js'
import { boxOfSegments, hullOfSegments, pathText, segmentsOf, turnPoint, type Segment } from './path.js'
import type { Line } from './reveal.js'
import { esc, MONO, short, textWidth } from './text.js'
import type { Paint } from './theme.js'

export interface Drawn {
  /** Empty when the shape was wrong; the error is said by then. */
  svg: string
  box?: Box
  /** The box in the shape's own coordinates, where that is another one: in a group with `at`. */
  own?: Box
  pathEl?: string
  /** The line along `pathEl`. */
  line?: Line
  /** A transform that belongs around the element, because its own is for the motion. */
  outer?: string
}

/** What a shape is drawn with, besides its own fields. */
export interface Place extends Context {
  where: string
  /** The id of its element; empty when nobody gave it one. */
  el: string
  /** The same as an attribute, with a space before it. */
  idAttr: string
  /** Draws a shape inside this one. */
  inner: (shape: unknown, where: string) => { svg: string; box?: Box }
}

const NOTHING: Drawn = { svg: '' }

function styleOf(s: Obj, fill: string, paint: Paint, extra = ''): string {
  const out: string[] = []
  const fillOf = s.fill ?? (s.stroke !== undefined && fill !== 'text' ? 'none' : fill)
  out.push(`fill:${paint(fillOf)}`)
  if (s.stroke !== undefined) out.push(`stroke:${paint(s.stroke)}`, `stroke-width:${s.width ?? 1.5}`)
  if (s.opacity !== undefined) out.push(`opacity:${s.opacity}`)
  if (s.dash !== undefined && s.dash !== false)
    out.push(`stroke-dasharray:${Array.isArray(s.dash) ? s.dash.join(' ') : s.dash === true ? '5 5' : s.dash}`)
  if (s.cap !== undefined) out.push(`stroke-linecap:${s.cap}`)
  return `style="${esc(out.join(';') + extra)}"`
}

const rotation = (s: Obj, box: Box, { num, where }: Place) => {
  const [x, y] = centreOf(box)
  return `rotate(${num(s.rotate, 0, where)} ${short(x)} ${short(y)})`
}

const noMiddle = ({ err, where }: Place) =>
  err(
    `${where}: its middle is not known, so it can't be turned; write the turn into it, as <g transform="rotate(30 50 50)">`,
  )

/** `rotate` as an attribute, or around the element when that has an id. */
function turned(s: Obj, box: Box, place: Place): { attr: string; outer?: string } {
  if (s.rotate === undefined) return { attr: '' }
  const transform = rotation(s, box, place)
  return place.el ? { attr: '', outer: transform } : { attr: ` transform="${transform}"` }
}

function rect(s: Obj, place: Place): Drawn {
  const v = place.nums(s.rect, 4, place.where, 'rect: [x, y, width, height]')
  if (!v) return NOTHING
  const [x, y, w, h] = v as [number, number, number, number]
  const box = { x, y, w, h }
  const round = s.r === undefined ? '' : ` rx="${place.num(s.r, 0, place.where)}"`
  const { attr, outer } = turned(s, box, place)
  return {
    box,
    outer,
    svg: `<rect${place.idAttr} x="${short(x)}" y="${short(y)}" width="${short(w)}" height="${short(h)}"${round}${attr} ${styleOf(s, 'muted', place.paint)}/>`,
  }
}

function circle(s: Obj, place: Place): Drawn {
  const v = place.nums(s.circle, 3, place.where, 'circle: [cx, cy, r]')
  if (!v) return NOTHING
  const [cx, cy, r] = v as [number, number, number]
  const box = { x: cx - r, y: cy - r, w: 2 * r, h: 2 * r }
  const { attr, outer } = turned(s, box, place)
  return {
    box,
    outer,
    svg: `<circle${place.idAttr} cx="${short(cx)}" cy="${short(cy)}" r="${short(r)}"${attr} ${styleOf(s, 'muted', place.paint)}/>`,
  }
}

function ellipse(s: Obj, place: Place): Drawn {
  const v = place.nums(s.ellipse, 4, place.where, 'ellipse: [cx, cy, rx, ry]')
  if (!v) return NOTHING
  const [cx, cy, rx, ry] = v as [number, number, number, number]
  const box = { x: cx - rx, y: cy - ry, w: 2 * rx, h: 2 * ry }
  const { attr, outer } = turned(s, box, place)
  return {
    box,
    outer,
    svg: `<ellipse${place.idAttr} cx="${short(cx)}" cy="${short(cy)}" rx="${short(rx)}" ry="${short(ry)}"${attr} ${styleOf(s, 'muted', place.paint)}/>`,
  }
}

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

/** A line is a path, so that it can be drawn and dots can run along it. */
function line(s: Obj, place: Place): Drawn {
  const v = place.nums(s.line, 4, place.where, 'line: [x1, y1, x2, y2]')
  if (!v) return NOTHING
  const [x1, y1, x2, y2] = v as [number, number, number, number]
  const straight: Segment[] = [
    { cmd: 'M', points: [[x1, y1]] },
    { cmd: 'L', points: [[x2, y2]] },
  ]
  const segments = turnedSegments(s, straight, place)
  const d = pathText(segments)
  return {
    box: boxOfSegments(segments),
    pathEl: place.el,
    line: { d, width: Number(s.width ?? 1.5) },
    svg: `<path${place.idAttr} d="${d}" ${styleOf({ stroke: 'line', ...s }, 'none', place.paint)}/>`,
  }
}

function path(s: Obj, place: Place): Drawn {
  const styled = s.fill === undefined && s.stroke === undefined ? { stroke: 'line', ...s } : s
  const segments = segmentsOf(s.path)
  if (!segments && s.rotate !== undefined)
    place.err(`${place.where}: path "${s.path}" can't be read; write path data like "M10 10C20 0 40 0 50 10"`)
  const own = segments && turnedSegments(s, segments, place)
  const d = own && s.rotate !== undefined ? pathText(own) : esc(s.path)
  return {
    box: own && boxOfSegments(own),
    pathEl: place.el,
    line: { d, width: Number(s.width ?? 1.5), filled: place.paint(s.fill) !== 'none' },
    svg: `<path${place.idAttr} d="${d}" ${styleOf(styled, 'none', place.paint)}/>`,
  }
}

function poly(s: Obj, place: Place): Drawn {
  const given: unknown[] = Array.isArray(s.poly) ? s.poly.flat() : []
  if (given.length < 6 || given.length % 2 || !given.every((v) => Number.isFinite(Number(v)))) {
    place.err(`${place.where}: write it as poly: [[x, y], [x, y], [x, y], …]`)
    return NOTHING
  }
  const points = given.map(Number)
  const box = boxOfPoints(
    points.filter((_, i) => i % 2 === 0),
    points.filter((_, i) => i % 2 === 1),
  )
  const { attr, outer } = turned(s, box, place)
  return {
    box,
    outer,
    svg: `<polygon${place.idAttr} points="${points.map(short).join(' ')}"${attr} ${styleOf(s, 'muted', place.paint)}/>`,
  }
}

function text(s: Obj, place: Place): Drawn {
  const { num, nums, err, where } = place
  const at = nums(s.at, 2, where, 'text: the words, at: [x, y]')
  const size = num(s.size, 14, where)
  const anchor = s.anchor ?? 'start'
  if (!['start', 'middle', 'end'].includes(anchor)) err(`${where}: anchor "${anchor}" is none of start, middle, end`)
  if (!at) return NOTHING
  const [x, y] = at as [number, number]
  const w = textWidth(s.text, size, Number(s.weight ?? 400) >= 600)
  const box = { x: x - (anchor === 'middle' ? w / 2 : anchor === 'end' ? w : 0), y: y - size, w, h: size * 1.2 }
  const extra = [
    `;font-size:${size}px`,
    s.weight === undefined ? '' : `;font-weight:${s.weight}`,
    anchor === 'start' ? '' : `;text-anchor:${anchor}`,
    s.font === 'mono' ? `;font-family:${MONO}` : '',
    s.spacing === undefined ? '' : `;letter-spacing:${s.spacing}px`,
  ].join('')
  const { attr, outer } = turned(s, box, place)
  return {
    box,
    outer,
    svg: `<text${place.idAttr} x="${short(x)}" y="${short(y)}"${attr} ${styleOf(s, 'text', place.paint, extra)}>${esc(s.text)}</text>`,
  }
}

function group(s: Obj, place: Place): Drawn {
  const { nums, err, where, el, idAttr } = place
  if (!Array.isArray(s.group)) err(`${where}: group is a list of shapes`)
  const [dx, dy] = (s.at === undefined ? undefined : nums(s.at, 2, where, 'at: [x, y]')) ?? [0, 0]
  const parts = (Array.isArray(s.group) ? s.group : []).map((c: unknown, i) => place.inner(c, `${where}.group[${i}]`))
  const boxes = parts.flatMap((part) => part.box ?? [])
  const own = boxes.length ? boxAround(boxes) : undefined
  const box = own && { ...own, x: own.x + dx!, y: own.y + dy! }
  const move = dx || dy ? `translate(${short(dx!)} ${short(dy!)})` : ''
  if (s.rotate !== undefined && !box) noMiddle(place)
  const turn = s.rotate !== undefined && box ? rotation(s, box, place) : ''
  const transform = [turn, move].filter(Boolean).join(' ')
  const attr = transform && !el ? ` transform="${transform}"` : ''
  const style = s.opacity === undefined ? '' : ` style="opacity:${s.opacity}"`
  return {
    box,
    // not known when the size of a part is not
    ...(boxes.length === parts.length && { own }),
    ...(el && { outer: transform }),
    svg: `<g${idAttr}${attr}${style}>${parts.map((part) => part.svg).join('')}</g>`,
  }
}

function raw(s: Obj, place: Place): Drawn {
  if (s.rotate !== undefined) noMiddle(place)
  return { svg: place.el ? `<g${place.idAttr}>${s.svg}</g>` : String(s.svg) }
}

export type ShapeKind = 'rect' | 'circle' | 'ellipse' | 'line' | 'path' | 'poly' | 'text' | 'group' | 'svg'

/** In the order in which messages name them. */
export const KINDS: Record<ShapeKind, (s: Obj, place: Place) => Drawn> = {
  rect,
  circle,
  ellipse,
  line,
  path,
  poly,
  text,
  group,
  svg: raw,
}
