/** `a > b`, `a -- b`, `a <> b`, with lists and chains: which nodes an edge or a flow connects. */
import { list } from './input.js'
import type { Messages } from './messages.js'

export interface Hop {
  from: string
  to: string
  /** `>`, `--` or `<>` */
  kind: string
}

export const isSpec = (text: string) => /<>|--|>/.test(text)

/** One entry per link of the chain, each with every pair of its two sides. */
export function parseSpec(spec: string, where: string, { err }: Messages): Hop[][] {
  const parts = String(spec).split(/\s*(<>|--|>)\s*/)
  if (parts.length < 3) {
    err(`${where}: "${spec}" is no edge; write "a > b" (arrow), "a -- b" (line) or "a <> b" (both ways)`)
    return []
  }
  const hops: Hop[][] = []
  for (let i = 0; i + 2 < parts.length; i += 2) {
    const [from, to] = [list(parts[i]), list(parts[i + 2])]
    if (!from.length || !to.length) {
      err(`${where}: "${spec}" has an empty side; write "a > b"`)
      return []
    }
    hops.push(from.flatMap((a) => to.map((b) => ({ from: a, to: b, kind: parts[i + 1]! }))))
  }
  return hops
}
