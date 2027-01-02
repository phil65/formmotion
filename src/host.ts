/** What every program may call beside its own functions: what it cannot find out by itself. */
import type { Functions } from 'madmanscript'
import { measure, wrap, type TextOptions } from './measure.js'

const MEASURE = 'measure(text, size, {bold, font})'
const WRAP = 'wrap(text, max, size, {bold, font})'
/** Letters of a text that is measured: a host function runs outside the sandbox's time limit. */
const LONGEST = 20_000
/** Largest px value a program may pass to `measure` or `wrap`. */
const MAX_PX = 100_000

function text(value: unknown, call: string): string {
  if (typeof value !== 'string' && typeof value !== 'number') throw new Error(`${call}: the text is a string`)
  if (String(value).length > LONGEST) throw new Error(`${call}: the text is longer than ${LONGEST} letters`)
  return String(value)
}

function px(value: unknown, what: string, call: string): number {
  if (typeof value !== 'number' || !(value > 0) || !Number.isFinite(value))
    throw new Error(`${call}: ${what} is a number of px above 0, got ${JSON.stringify(value) ?? 'nothing'}`)
  if (value > MAX_PX) throw new Error(`${call}: ${what} is more than ${MAX_PX} px`)
  return value
}

function options(value: unknown, call: string): TextOptions {
  if (value === undefined || value === null) return {}
  if (typeof value !== 'object' || Array.isArray(value))
    throw new Error(`${call}: the options are written {bold: true} or {font: 'mono'}`)
  const { bold, font } = value as Record<string, unknown>
  if (font !== undefined && font !== 'sans' && font !== 'mono') throw new Error(`${call}: font is 'sans' or 'mono'`)
  return { bold: bold === true, ...(font !== undefined && { font }) }
}

export const HOST: Functions = {
  measure: (given: unknown, size: unknown, more: unknown) =>
    measure(text(given, MEASURE), px(size, 'size', MEASURE), options(more, MEASURE)),
  wrap: (given: unknown, max: unknown, size: unknown, more: unknown) =>
    wrap(text(given, WRAP), px(max, 'max', WRAP), px(size, 'size', WRAP), options(more, WRAP)),
}
