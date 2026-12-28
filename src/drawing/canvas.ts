/** How large the drawing is, and the diagram moved to its place in it. */
import { boxAround, type Box } from './box.js'
import type { Context } from './context.js'
import type { Frame } from './groups.js'
import { hasCaptions, hasTitle, type Obj } from './input.js'
import { PAD } from './layout.js'
import type { Nodes } from './nodes.js'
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

/** The size that holds these boxes, the title and the captions; moves the boxes into it. */
function canvasAround(d: Obj, size: Canvas | undefined, boxes: Box[], { warn }: Context): Canvas {
  const top = PAD + (hasTitle(d) ? 40 : 0)
  const all = boxAround(boxes)
  let width = Math.max(all.w, hasTitle(d) ? textWidth(d.title, 20, true) * 1.15 : 0) + 2 * PAD
  let height = all.h + top + PAD + (hasCaptions(d) ? 36 : 0)
  let [dx, dy] = [PAD - all.x + (width - 2 * PAD - all.w) / 2, top - all.y]
  if (size) {
    const { width: w, height: h } = size
    if (w < width || h < height)
      warn(
        `size [${w}, ${h}] is smaller than what the nodes need (${Math.ceil(width)} x ${Math.ceil(height)}): the larger one is taken`,
      )
    dx += Math.max(0, w - width) / 2
    dy += Math.max(0, h - height) / 2
    width = Math.max(width, w)
    height = Math.max(height, h)
  }
  for (const b of boxes) {
    b.x += dx
    b.y += dy
  }
  return { width, height }
}

export function placeOnCanvas(d: Obj, size: Canvas | undefined, nodes: Nodes, frames: Frame[], ctx: Context): Canvas {
  const boxes = [...nodes.values(), ...frames.map((frame) => frame.box)]
  if (!boxes.length && (d.size === undefined || d.size === null))
    ctx.err('without nodes the drawing needs "size: [width, height]"')
  const { width, height } = boxes.length ? canvasAround(d, size, boxes, ctx) : (size ?? { width: 0, height: 0 })
  return { width: Math.ceil(width), height: Math.ceil(height) }
}
