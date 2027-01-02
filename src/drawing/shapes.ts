/** The shapes with coordinates, drawn in the order they are written. */
import { hangsWhole, hung, type Anchor, type Anchors, type Hanging } from './anchors.js'
import type { Box } from './box.js'
import type { Canvas } from './canvas.js'
import type { Context } from './context.js'
import { isObj, type Obj } from './input.js'
import { isBlurred, softOf } from './looks.js'
import { toNumber } from './messages.js'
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
  /** Those that hang on a node or a frame, and want room: the drawing keeps it for them. */
  hung: Hung[]
  /** The same shapes: each comes and goes with what it hangs on, unless a step names it. */
  followers: Follower[]
  /** By the element of a shape inside a group: the element of the nearest group around it that has one. */
  parents: Map<string, string>
}

export interface Hung {
  box: Box
  /** What it hangs on. */
  on: Anchor[]
  /** All of it hangs there: one with a number for a point stands in the drawing too, and gets no room at a node. */
  whole: boolean
}

export interface Follower {
  el: string
  /** The elements of the nodes and frames it hangs on. */
  of: string[]
  /** Its own opacity, when somebody gave it one. */
  opacity?: string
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
  'on',
  'side',
  'room',
  'blur',
  'shadow',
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
    ...(drawn.outer !== undefined && s.rotate !== undefined && { turn: Number(s.rotate) || 0 }),
  }
}

/** The endings of the ids inside its element: those of a line and its arrowheads, and of what turns around `origin`. */
const partsOf = (s: Obj) => [...(s.arrow === undefined ? [] : ['p', 'h']), ...(Array.isArray(s.origin) ? ['-o'] : [])]

/**
 * One shape with all that is in it. Those with an id become targets, the inner ones first. `el` is the id of its
 * element when nobody gave it one and it needs one all the same.
 */
function drawShape(
  given: unknown,
  where: string,
  targets: Targets,
  shapes: Shapes,
  hanging: Hanging,
  ctx: Context,
): Drawn {
  const { err, paint } = ctx
  if (!isObj(given)) {
    err(`${where}: a shape is a map like {rect: [x, y, w, h], fill: accent}`)
    return { svg: '' }
  }
  const kinds = Object.keys(given).filter((key): key is ShapeKind => NAMES.includes(key))
  const kind = kinds[0]
  if (!kind || kinds.length !== 1) {
    err(`${where}: a shape has exactly one of ${NAMES.join(', ')}`)
    return { svg: '' }
  }
  ctx.checkKeys(given, KEYS, where, kind)
  const used = new Set<Anchor>()
  const s = hung(given, kind, where, { ...hanging, used }, ctx)
  if (s.arrow !== undefined && kind !== 'line' && kind !== 'path')
    err(`${where}: arrow is for line and path, not for ${kind}`)
  if (s.opacity !== undefined) {
    const op = toNumber(s.opacity)
    if (!Number.isFinite(op) || op < 0 || op > 1) err(`${where}: opacity is a number from 0 to 1, like opacity: 0.5`)
  }
  // one that hangs on a node comes and goes with it: for that its element needs an id
  // so does one that is blurred or has a shadow: its filter is a rule for that id
  const soft = softOf(s, where, err)
  const el =
    s.id !== undefined
      ? ctx.elId(String(s.id), partsOf(s))
      : used.size
        ? ctx.elId('on', partsOf(s))
        : soft
          ? ctx.elId(kind, partsOf(s))
          : ''
  if (el && hanging.parent) shapes.parents.set(el, hanging.parent)
  if (used.size) {
    shapes.followers.push({
      el,
      of: [...used].map((anchor) => anchor.el),
      opacity: s.opacity === undefined ? undefined : String(s.opacity),
    })
  }
  if (given.room !== undefined && typeof given.room !== 'boolean')
    err(`${where}: room is false for a shape that takes no room in the drawing`)
  // what is inside a group that is moved counts from the group, and a group without room has none for what is inside
  const within = {
    ...hanging,
    moved: hanging.moved || given.at !== undefined || given.on !== undefined,
    roomless: hanging.roomless || given.room === false,
    parent: el || hanging.parent,
  }
  const inner = (shape: unknown, at: string) => drawShape(shape, at, targets, shapes, within, ctx)
  const place = { ...ctx, where, el, idAttr: el ? ` id="${el}"` : '', inner }
  const inside = targets.size
  const drawn = KINDS[kind](s, place)
  // what is inside a group that stands somewhere else stands there too: motion and steps count in the drawing
  if (kind === 'group' && Array.isArray(s.at)) {
    const [dx, dy] = [Number(s.at[0]) || 0, Number(s.at[1]) || 0]
    for (const target of [...targets.values()].slice(inside))
      if (target.box) target.box = { ...target.box, x: target.box.x + dx, y: target.box.y + dy }
  }
  const { svg, tfEl } = withOrigin(s, kind, drawn, place, shapes.origins)
  if (used.size && drawn.box && !within.roomless)
    shapes.hung.push({ box: drawn.box, on: [...used], whole: hangsWhole(given, kind) })
  if (soft) {
    // a stroke lies half outside the shape, and arrowheads are a few times as wide as their line
    const stroked = s.stroke !== undefined || kind === 'line' || kind === 'path'
    const past = stroked ? ctx.num(s.width, 1.5, where) * (s.arrow === undefined ? 0.5 : 4) : 0
    if (kind === 'group') ctx.looks.soften(el, soft, drawn.own, { follows: true })
    else ctx.looks.soften(el, soft, drawn.box, { past })
  }
  if (el) {
    shapes.elements.set(el, drawn.svg)
    if (drawn.pathEl && drawn.line) shapes.lines.set(drawn.pathEl, drawn.line)
  }
  if (s.id !== undefined) {
    const id = String(s.id)
    if (targets.has(id)) err(`${where}: the id "${id}" is taken already`)
    else targets.set(id, targetOf(s, kind, el, drawn, tfEl, paint))
  }
  return { svg: drawn.outer ? `<g transform="${drawn.outer}">${svg}</g>` : svg, box: drawn.box, el }
}

const isOutside = (b: Box, { width, height }: Canvas) =>
  b.x < -1 || b.y < -1 || b.x + b.w > width + 1 || b.y + b.h > height + 1

/** `anchors` are the nodes and frames a shape can hang on, where they stand now. */
export function drawShapes(d: Obj, canvas: Canvas, targets: Targets, anchors: Anchors, ctx: Context): Shapes {
  const shapes: Shapes = {
    under: [],
    over: [],
    origins: new Map(),
    elements: new Map(),
    lines: new Map(),
    hung: [],
    followers: [],
    parents: new Map(),
  }
  if (d.shapes !== undefined && !Array.isArray(d.shapes)) ctx.err('shapes: write a list of shapes')
  for (const [i, s] of (Array.isArray(d.shapes) ? d.shapes : []).entries()) {
    const where = `shapes[${i}]`
    // what it hangs on, and what is inside it
    const hanging: Hanging = { anchors, moved: false, roomless: false, used: new Set() }
    const { svg, box: b } = drawShape(s, where, targets, shapes, hanging, ctx)
    // what is blurred reaches past the card on purpose; all that does is cut off at its round corners
    const soft = isBlurred(s)
    const outside = !!b && canvas.width > 0 && isOutside(b, canvas)
    const whole = canvas.width > 0 && (soft || outside) ? ctx.looks.clipped(svg, canvas) : svg
    ;(isObj(s) && s.under ? shapes.under : shapes.over).push(whole)
    if (outside && !soft)
      ctx.warn(
        `${where}${isObj(s) && s.id !== undefined ? ` (${s.id})` : ''} reaches outside the drawing (${canvas.width} x ${canvas.height}): x ${short(b.x)} to ${short(b.x + b.w)}, y ${short(b.y)} to ${short(b.y + b.h)}`,
      )
  }
  return shapes
}
