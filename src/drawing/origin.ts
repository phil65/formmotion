/** `origin`: the pivot a shape turns and grows around. */
import type { Box } from './box.js'
import type { Obj } from './input.js'
import type { ShapeKind } from './shape-kinds.js'
import type { Drawn, Place } from './shape-parts.js'
import { short } from './text.js'

/** CSS for where an element is transformed around, by its id; the others turn around their own centre. */
export type Origins = Map<string, string>

interface Pivoted {
  svg: string
  /** The element to move instead of the shape's own. */
  tfEl?: string
}

const WORDS = ['center', 'left', 'right', 'top', 'bottom']

/** An unseen square around the pivot that holds the shape: its centre is the pivot. */
function squareAround(x: number, y: number, box: Box, kind: ShapeKind): string {
  const furthest = Math.max(
    Math.abs(box.x - x),
    Math.abs(box.x + box.w - x),
    Math.abs(box.y - y),
    Math.abs(box.y + box.h - y),
  )
  // a text may be wider than it was reckoned
  const reach = furthest * (kind === 'text' ? 1.3 : 1) + 6
  return `<rect x="${short(x - reach)}" y="${short(y - reach)}" width="${short(2 * reach)}" height="${short(2 * reach)}" style="fill:none;visibility:hidden"/>`
}

function aroundPoint([x, y]: number[], kind: ShapeKind, drawn: Drawn, tfEl: string, origins: Origins): string {
  const box = kind === 'group' ? drawn.own : drawn.box
  if (box) return `<g id="${tfEl}">${squareAround(x!, y!, box, kind)}${drawn.svg}</g>`
  origins.set(tfEl, 'transform-box:view-box;transform-origin:0 0')
  return `<g transform="translate(${short(x!)} ${short(y!)})"><g id="${tfEl}"><g transform="translate(${short(-x!)} ${short(-y!)})">${drawn.svg}</g></g></g>`
}

export function withOrigin(s: Obj, kind: ShapeKind, drawn: Drawn, place: Place, origins: Origins): Pivoted {
  const { el, err, nums, where } = place
  const { svg } = drawn
  if (s.origin === undefined || !el) return { svg }
  if (Array.isArray(s.origin)) {
    const point = nums(
      s.origin,
      2,
      where,
      'origin: [x, y] in the shape\'s own coordinates, or words like "bottom", "top left"',
    )
    if (!point) return { svg }
    const tfEl = `${el}-o`
    return { svg: aroundPoint(point, kind, drawn, tfEl, origins), tfEl }
  }
  if (typeof s.origin === 'string' && s.origin.split(' ').every((word) => WORDS.includes(word)))
    origins.set(el, `transform-box:fill-box;transform-origin:${s.origin}`)
  else err(`${where}: origin is [x, y] in the shape's own coordinates, or words like "bottom", "top left"`)
  return { svg }
}
