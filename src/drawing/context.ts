/** What every stage gets: the messages, the colours and the ids of one call of `compile`. */
import type { Messages } from './messages.js'
import type { Paint } from './theme.js'

export interface Context extends Messages {
  paint: Paint
  /** An id for an element that nothing else in this drawing has, made from what it is called. */
  elId: (hint: string) => string
}

export function idMaker(): (hint: string) => string {
  const used = new Set<string>()
  return (hint) => {
    const base = `d-${
      String(hint)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'x'
    }`
    let id = base
    for (let i = 2; used.has(id); i++) id = `${base}-${i}`
    used.add(id)
    return id
  }
}
