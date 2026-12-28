/** What every kind of shape works with: its place, its style, and what comes out. */
import type { Box } from './box.js'
import type { Context } from './context.js'
import type { Obj } from './input.js'
import type { Line } from './reveal.js'
import { esc } from './text.js'
import type { Paint } from './theme.js'

export interface Drawn {
  /** Empty when the shape was wrong; the error is said by then. */
  svg: string
  box?: Box
  /** The box in the shape's own coordinates, where that is another one: in a group with `at`. */
  own?: Box
  pathEl?: string
  /** Its arrowheads, which come when the line has been drawn. */
  headEl?: string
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

export const NOTHING: Drawn = { svg: '' }

export function styleOf(s: Obj, fill: string, paint: Paint, extra = ''): string {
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
