/** The shapes with coordinates, drawn in the order they are written. */
import type { Box } from './box.js'
import type { Canvas } from './canvas.js'
import type { Context } from './context.js'
import { isObj, type Obj } from './input.js'
import { withOrigin, type Origins } from './origin.js'
import { KINDS, type ShapeKind } from './shape-kinds.js'
import { dashPeriod, type Drawn } from './shape-parts.js'
import type { Line } from './reveal.js'
import type { Target, Targets } from './targets.js'
import { short } from './text.js'
import type { Paint } from './theme.js'

export interface Shapes {
  /** Behind the diagram, and over it. */
  under: string[]
  over: string[]
  origins: Origins
  /** The elements with an id as they are written, by that id: inner ones before the group they are in. */
  elements: Map<string, string>
  /** By the same id: the lines and paths. */
  lines: Map<string, Line>
}

const NAMES = Object.keys(KINDS)
const KEYS = [
  'id',
  'fill',
  'stroke',
  'width',
  'opacity',
  'dash',
  'arrow',
  'cap',
  'under',
  'r',
  'at',
  'size',
  'weight',
  'anchor',
  'font',
  'spacing',
  'rotate',
  'origin',
]

/** What motion and steps need to know about a shape with an id. */
function targetOf(s: Obj, kind: ShapeKind, el: string, drawn: Drawn, tfEl: string | undefined, paint: Paint): Target {
  const { box, pathEl, headEl } = drawn
  const isLine =
    kind === 'line' || (kind === 'path' && s.stroke === undefined && (s.fill === undefined || s.arrow !== undefined))
  const fill = s.fill ?? (kind === 'text' ? 'text' : s.stroke !== undefined || isLine ? 'none' : 'muted')
  return {
    kind: 'shape',
    el,
    tfEl,
    box,
    pathEl,
    headEl,
    dashed: s.dash !== undefined && s.dash !== false,
    period: dashPeriod(s.dash),
    opacity: s.opacity === undefined ? undefined : String(s.opacity),
    base: { fill: paint(fill), stroke: paint(s.stroke ?? (isLine ? 'line' : 'none')) },
  }
}

/** The endings of the ids inside its element: those of a line and its arrowheads, and of what turns around `origin`. */
const partsOf = (s: Obj) => [...(s.arrow === undefined ? [] : ['p', 'h']), ...(Array.isArray(s.origin) ? ['-o'] : [])]

/** One shape with all that is in it. Those with an id become targets, the inner ones first. */
function drawShape(s: unknown, where: string, targets: Targets, shapes: Shapes, ctx: Context): Drawn {
  const { err, paint } = ctx
  if (!isObj(s)) {
    err(`${where}: a shape is a map like {rect: [x, y, w, h], fill: accent}`)
    return { svg: '' }
  }
  const kinds = Object.keys(s).filter((key): key is ShapeKind => NAMES.includes(key))
  const kind = kinds[0]
  if (!kind || kinds.length !== 1) {
    err(`${where}: a shape has exactly one of ${NAMES.join(', ')}`)
    return { svg: '' }
  }
  ctx.checkKeys(s, KEYS, where, kind)
  if (s.arrow !== undefined && kind !== 'line' && kind !== 'path')
    err(`${where}: arrow is for line and path, not for ${kind}`)
  const el = s.id === undefined ? '' : ctx.elId(String(s.id), partsOf(s))
  const inner = (shape: unknown, at: string) => drawShape(shape, at, targets, shapes, ctx)
  const place = { ...ctx, where, el, idAttr: el ? ` id="${el}"` : '', inner }
  const drawn = KINDS[kind](s, place)
  const { svg, tfEl } = withOrigin(s, kind, drawn, place, shapes.origins)
  if (el) {
    shapes.elements.set(el, drawn.svg)
    if (drawn.pathEl && drawn.line) shapes.lines.set(drawn.pathEl, drawn.line)
    const id = String(s.id)
    if (targets.has(id)) err(`${where}: the id "${id}" is taken already`)
    else targets.set(id, targetOf(s, kind, el, drawn, tfEl, paint))
  }
  return { svg: drawn.outer ? `<g transform="${drawn.outer}">${svg}</g>` : svg, box: drawn.box }
}

const isOutside = (b: Box, { width, height }: Canvas) =>
  b.x < -1 || b.y < -1 || b.x + b.w > width + 1 || b.y + b.h > height + 1

export function drawShapes(d: Obj, canvas: Canvas, targets: Targets, ctx: Context): Shapes {
  const shapes: Shapes = { under: [], over: [], origins: new Map(), elements: new Map(), lines: new Map() }
  if (d.shapes !== undefined && !Array.isArray(d.shapes)) ctx.err('shapes: write a list of shapes')
  for (const [i, s] of (Array.isArray(d.shapes) ? d.shapes : []).entries()) {
    const where = `shapes[${i}]`
    const { svg, box: b } = drawShape(s, where, targets, shapes, ctx)
    ;(isObj(s) && s.under ? shapes.under : shapes.over).push(svg)
    if (b && canvas.width && isOutside(b, canvas))
      ctx.warn(
        `${where}${isObj(s) && s.id !== undefined ? ` (${s.id})` : ''} reaches outside the drawing (${canvas.width} x ${canvas.height}): x ${short(b.x)} to ${short(b.x + b.w)}, y ${short(b.y)} to ${short(b.y + b.h)}`,
      )
  }
  return shapes
}
