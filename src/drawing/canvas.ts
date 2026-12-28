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

/** The size that holds these boxes, the title and the captions; moves the boxes into it. */
function canvasAround(d: Obj, boxes: Box[], { num, warn }: Context): Canvas {
  const top = PAD + (hasTitle(d) ? 40 : 0)
  const all = boxAround(boxes)
  let width = Math.max(all.w, hasTitle(d) ? textWidth(d.title, 20, true) * 1.15 : 0) + 2 * PAD
  let height = all.h + top + PAD + (hasCaptions(d) ? 36 : 0)
  let [dx, dy] = [PAD - all.x + (width - 2 * PAD - all.w) / 2, top - all.y]
  if (Array.isArray(d.size)) {
    const [w, h] = [num(d.size[0], width, 'size'), num(d.size[1], height, 'size')]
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

function givenSize(d: Obj, { num, err }: Context): Canvas {
  if (Array.isArray(d.size) && d.size.length === 2)
    return { width: num(d.size[0], 0, 'size'), height: num(d.size[1], 0, 'size') }
  err('without nodes the drawing needs "size: [width, height]"')
  return { width: 0, height: 0 }
}

export function placeOnCanvas(d: Obj, nodes: Nodes, frames: Frame[], ctx: Context): Canvas {
  const boxes = [...nodes.values(), ...frames.map((frame) => frame.box)]
  const { width, height } = boxes.length ? canvasAround(d, boxes, ctx) : givenSize(d, ctx)
  return { width: Math.ceil(width), height: Math.ceil(height) }
}
