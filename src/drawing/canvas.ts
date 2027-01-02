/** How large the drawing is, and the diagram moved to its place in it. */
import { boxAround, type Box } from './box.js'
import type { Context } from './context.js'
import type { Frame } from './groups.js'
import { hasCaptions, hasTitle, type Obj } from './input.js'
import { PAD } from './layout.js'
import { toNumber } from './messages.js'
import { roomOf, type Nodes } from './nodes.js'
import { textWidth } from './text.js'

export interface Canvas {
  width: number
  height: number
}

/** What `size` asks for; nothing when it is not there or (with an error) when it is no size. */
export function readSize(d: Obj, { err }: Context): Canvas | undefined {
  if (d.size === undefined || d.size === null) return undefined
  const [width, height] = Array.isArray(d.size) && d.size.length === 2 ? d.size.map(toNumber) : []
  if (width! > 0 && height! > 0 && Number.isFinite(width! + height!)) return { width: width!, height: height! }
  err('size: write it as [width, height] in px, like size: [900, 480]')
  return undefined
}

/** A little is lost in reckoning. */
type Side = 'width' | 'height'

const fits = (needed: number, given: number) => needed <= given + 0.01

/** `a, b or c`. */
const anyOf = (ways: string[]) => [ways.slice(0, -1).join(', '), ways.at(-1)].filter(Boolean).join(' or ')

/**
 * What was asked for where the content fits into it, else what the content needs (with a warning). `ranked` is the
 * side that the written ranks follow one another along; without ranks the writer can still place the nodes by hand.
 */
function sizeFor(needed: Canvas, asked: Canvas | undefined, ranked: Side | undefined, { warn }: Context): Canvas {
  const least = { width: Math.ceil(needed.width), height: Math.ceil(needed.height) }
  if (!asked) return least
  const short = (['width', 'height'] as const).filter((side) => !fits(needed[side], asked[side]))
  const size = { ...asked }
  for (const side of short) size[side] = least[side]
  const ways = [
    `write size: [${size.width}, ${size.height}]`,
    ...(short.includes('width') ? ['make the texts shorter'] : []),
    ...(ranked ? [] : ['place the nodes by hand with ranks (fewer ranks, several nodes in each)']),
    // fewer ranks are shorter along the flow
    ...(ranked && short.includes(ranked)
      ? ['put two nodes into one of the ranks ("- a, b"), so that there are fewer']
      : []),
  ]
  if (short.length)
    warn(
      `size [${asked.width}, ${asked.height}] is too small: the content needs ${short.map((side) => `a ${side} of ${least[side]}`).join(' and ')}, so the drawing is ${size.width} x ${size.height}; ${anyOf(ways)}`,
    )
  return size
}

export interface Content {
  nodes: Nodes
  frames: Frame[]
  /** What else needs room, where the nodes stand now: the edges that go around nodes. */
  rooms: Box[]
}

/** What the nodes and frames, the title and the captions need, where they stand now. */
function around(d: Obj, { nodes, frames, rooms }: Content) {
  const top = PAD + (hasTitle(d) ? 40 : 0)
  const boxes: Box[] = [...nodes.values(), ...frames.map((frame) => frame.box)]
  const all = boxAround([...boxes, ...[...nodes.values()].map(roomOf), ...rooms])
  const width = Math.max(all.w, hasTitle(d) ? textWidth(d.title, 20, true) * 1.15 : 0) + 2 * PAD
  const height = all.h + top + PAD + (hasCaptions(d) ? 36 : 0)
  return { top, boxes, all, width, height }
}

/** How much more than `size` the content needs, in each direction. */
export function overflow(d: Obj, size: Canvas, content: Content): Canvas {
  if (!content.nodes.size) return { width: 0, height: 0 }
  const { width, height } = around(d, content)
  return { width: Math.max(0, width - size.width), height: Math.max(0, height - size.height) }
}

/** The size that holds all that; moves the boxes into it. */
function canvasAround(d: Obj, asked: Canvas | undefined, content: Content, ctx: Context): Canvas {
  const { top, boxes, all, width, height } = around(d, content)
  const ranked = d.ranks === undefined ? undefined : d.dir === 'down' ? 'height' : 'width'
  const size = sizeFor({ width, height }, asked, ranked, ctx)
  const dx = ((asked ? size.width : width) - all.w) / 2 - all.x
  const dy = top - all.y + (asked ? Math.max(0, asked.height - height) / 2 : 0)
  for (const b of boxes) {
    b.x += dx
    b.y += dy
  }
  return size
}

export function placeOnCanvas(d: Obj, size: Canvas | undefined, content: Content, ctx: Context): Canvas {
  if (content.nodes.size) return canvasAround(d, size, content, ctx)
  if (d.size === undefined || d.size === null) ctx.err('without nodes the drawing needs "size: [width, height]"')
  return size ?? { width: 0, height: 0 }
}
