/** One function per kind of shape: what somebody wrote becomes an element. */
import { boxAround, boxOfPoints, centreOf, type Box } from './box.js'
import type { Obj } from './input.js'
import { toNumber } from './messages.js'
import { line, path } from './shape-lines.js'
import { NOTHING, styleOf, type Drawn, type Place } from './shape-parts.js'
import { esc, MONO, short, textWidth } from './text.js'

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

function poly(s: Obj, place: Place): Drawn {
  const given: unknown[] = Array.isArray(s.poly) ? s.poly.flat() : []
  if (given.length < 6 || given.length % 2 || !given.every((v) => Number.isFinite(toNumber(v)))) {
    place.err(`${place.where}: write it as poly: [[x, y], [x, y], [x, y], …]`)
    return NOTHING
  }
  const points = given.map(toNumber)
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
  const style = s.opacity === undefined ? '' : ` style="opacity:${esc(s.opacity)}"`
  noLook(s, place, 'on the shapes inside')
  return {
    box,
    // not known when the size of a part is not
    ...(boxes.length === parts.length && { own }),
    ...(el && { outer: transform }),
    svg: `<g${idAttr}${attr}${style}>${parts.map((part) => part.svg).join('')}</g>`,
  }
}

/** The keys for the look of one shape do nothing on something made of several: better said than left out silently. */
function noLook(s: Obj, { err, where }: Place, write: string): void {
  const given = ['fill', 'stroke', 'width', 'dash', 'cap'].filter((key) => s[key] !== undefined)
  if (given.length)
    err(
      `${where}: ${given.join(', ')} ${given.length > 1 ? 'do' : 'does'} nothing here; write ${given.length > 1 ? 'them' : 'it'} ${write}`,
    )
}

function raw(s: Obj, place: Place): Drawn {
  if (s.rotate !== undefined) noMiddle(place)
  noLook(s, place, 'inside the svg text')
  if (!place.el && s.opacity === undefined) return { svg: String(s.svg) }
  const style = s.opacity === undefined ? '' : ` style="opacity:${esc(s.opacity)}"`
  return { svg: `<g${place.idAttr}${style}>${s.svg}</g>` }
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
