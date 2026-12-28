/** What every stage gets: the messages, the colours and the ids of one call of `compile`. */
import { isObj, type Obj } from './input.js'
import type { Looks } from './looks.js'
import type { Messages } from './messages.js'
import type { Paint } from './theme.js'

/**
 * An id for an element that nothing else in this drawing has, made from what it is called. `parts` are the endings of
 * the ids that elements inside it get: those are free too then.
 */
export type IdMaker = (hint: string, parts?: string[]) => string

export interface Context extends Messages {
  /** A colour as CSS, also one that runs into another. */
  paint: Paint
  elId: IdMaker
  looks: Looks
}

/** The ids in raw SVG: they stay as they are, somebody may refer to them. */
function givenIds(shapes: unknown): string[] {
  if (!Array.isArray(shapes)) return []
  return shapes
    .filter(isObj)
    .flatMap((shape) => [
      ...[...String(shape.svg ?? '').matchAll(/\bid\s*=\s*["']([^"']+)/g)].map((found) => found[1]!),
      ...givenIds(shape.group),
    ])
}

export function idMaker(d: Obj): IdMaker {
  const used = new Set(givenIds(d.shapes))
  return (hint, parts = []) => {
    const base = `d-${
      String(hint)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'x'
    }`
    const all = (id: string) => [id, ...parts.map((part) => id + part)]
    let id = base
    for (let i = 2; all(id).some((one) => used.has(one)); i++) id = `${base}-${i}`
    for (const one of all(id)) used.add(one)
    return id
  }
}

/** An id for something that belongs to an element and comes later, like a mask. */
export const idBeside = (el: string, ending: string, elId: IdMaker) => elId(el.replace(/^d-/, '') + ending)
