/** How large the drawing is, and the diagram moved to its place in it. */
import { boxAround, type Box } from './box.js'
import type { Context } from './context.js'
import type { Frame } from './groups.js'
import { hasCaptions, hasTitle, type Obj } from './input.js'
import { PAD } from './layout.js'
import { roomOf, type Nodes } from './nodes.js'
import { textWidth } from './text.js'

export interface Canvas {
  width: number
  height: number
}

/** What `size` asks for; nothing when it is not there or (with an error) when it is no size. */
export function readSize(d: Obj, { err }: Context): Canvas | undefined {
  if (d.size === undefined || d.size === null) return undefined
  const [width, height] = Array.isArray(d.size) && d.size.length === 2 ? d.size.map(Number) : []
  if (width! > 0 && height! > 0 && Number.isFinite(width! + height!)) return { width: width!, height: height! }
  err('size: write it as [width, height] in px, like size: [900, 480]')
  return undefined
}

/** A little is lost in reckoning. */
const fits = (needed: number, given: number) => needed <= given + 0.01

/** What was asked for where the content fits into it, else what the content needs (with a warning). */
function sizeFor(needed: Canvas, asked: Canvas | undefined, { warn }: Context): Canvas {
  const least = { width: Math.ceil(needed.width), height: Math.ceil(needed.height) }
  if (!asked) return least
  const short = (['width', 'height'] as const).filter((side) => !fits(needed[side], asked[side]))
  const size = { ...asked }
  for (const side of short) size[side] = least[side]
  if (short.length)
    warn(
      `size [${asked.width}, ${asked.height}] is too small: the content needs ${short.map((side) => `a ${side} of ${least[side]}`).join(' and ')}, so the drawing is ${size.width} x ${size.height}; write size: [${size.width}, ${size.height}]${short.includes('width') ? ' or make the texts shorter' : ''}`,
    )
  return size
}

/** The size that holds the nodes and frames, the title and the captions; moves the boxes into it. */
function canvasAround(d: Obj, asked: Canvas | undefined, nodes: Nodes, frames: Frame[], ctx: Context): Canvas {
  const top = PAD + (hasTitle(d) ? 40 : 0)
  const boxes: Box[] = [...nodes.values(), ...frames.map((frame) => frame.box)]
  const all = boxAround([...boxes, ...[...nodes.values()].map(roomOf)])
  const width = Math.max(all.w, hasTitle(d) ? textWidth(d.title, 20, true) * 1.15 : 0) + 2 * PAD
  const height = all.h + top + PAD + (hasCaptions(d) ? 36 : 0)
  const size = sizeFor({ width, height }, asked, ctx)
  const dx = ((asked ? size.width : width) - all.w) / 2 - all.x
  const dy = top - all.y + (asked ? Math.max(0, asked.height - height) / 2 : 0)
  for (const b of boxes) {
    b.x += dx
    b.y += dy
  }
  return size
}

export function placeOnCanvas(d: Obj, size: Canvas | undefined, nodes: Nodes, frames: Frame[], ctx: Context): Canvas {
  if (nodes.size) return canvasAround(d, size, nodes, frames, ctx)
  if (d.size === undefined || d.size === null) ctx.err('without nodes the drawing needs "size: [width, height]"')
  return size ?? { width: 0, height: 0 }
}
