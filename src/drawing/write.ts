/** Writes the drawing: one SVG, back to front. */
import { centreOf } from './box.js'
import type { Canvas } from './canvas.js'
import { NAME, type Frame } from './groups.js'
import { hasCaptions, hasTitle, type Obj } from './input.js'
import { PAD } from './layout.js'
import { CARD_RADIUS, softOf, type Looks } from './looks.js'
import { nodeColours, type DiagramNode } from './nodes.js'
import type { Diagram } from './ranks.js'
import type { Shapes } from './shapes.js'
import type { Sheet } from './sheet.js'
import type { Side } from './sides.js'
import { cssOf, type Caption } from './style.js'
import { wireEl } from './targets.js'
import { esc, short } from './text.js'
import type { Paint, Theme } from './theme.js'
import type { Wire } from './wires.js'

/** All that the stages before have made. */
export interface Drawing {
  theme: Theme
  canvas: Canvas
  diagram: Diagram
  frames: Frame[]
  wires: Wire[]
  shapes: Shapes
  sheet: Sheet
  looks: Looks
  caption: Caption
}

/** The gradients of the halos, the masks of dashed lines that draw themselves, and what the looks of shapes need. */
function defsSvg({ gradients, reveals }: Sheet, looks: Looks): string {
  const all = [...gradients].map(
    ([color, id]) =>
      `<radialGradient id="${id}"><stop offset="0" stop-color="${esc(color)}" stop-opacity=".45"/><stop offset="1" stop-color="${esc(color)}" stop-opacity="0"/></radialGradient>`,
  )
  return `<defs>${all.join('')}${reveals.masks.join('')}${looks.written().join('')}</defs>`
}

/** CSS as the text of an element: an SVG is XML, in `<style>` too. */
const inStyle = (css: string) => css.replaceAll('&', '&amp;').replaceAll('<', '&lt;')

/** The card: `background` is its fill, where that is more than one colour. */
const cardSvg = ({ width, height }: Canvas, paint: Paint, background: unknown) =>
  `<rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="${CARD_RADIUS}" style="fill:${esc(paint(typeof background === 'object' && background !== null ? background : 'bg'))};stroke:${esc(paint('border'))}"/>`

function frameSvg({ el, label, box, right }: Frame) {
  const name = right
    ? `<text x="${short(box.x + box.w - NAME.in)}" y="${short(box.y + NAME.down)}" style="text-anchor:end">`
    : `<text x="${short(box.x + NAME.in)}" y="${short(box.y + NAME.down)}">`
  return `<g id="${el}" class="g"><rect x="${short(box.x)}" y="${short(box.y)}" width="${short(box.w)}" height="${short(box.h)}" rx="12"/>${name}${esc(label)}</text></g>`
}

/** How a label stands on each side of its line: how far below its point, and what else its tag has. */
const BESIDE: Record<Side, [number, string]> = {
  top: [-7, ''],
  bottom: [16, ''],
  right: [4, ' style="text-anchor:start" dx="8"'],
  left: [4, ' style="text-anchor:end" dx="-8"'],
}

/** Above or below a slanted line: from its point to the side that the line leaves free. */
const LEANING = {
  start: ' style="text-anchor:start" dx="4"',
  end: ' style="text-anchor:end" dx="-4"',
}

function wireSvg({ edge, d, head, side, anchor, on, label: [x, y] }: Wire, sheet: Sheet, paint: Paint): string {
  const { el, label } = edge
  const color = edge.color === undefined ? '' : paint(edge.color)
  const style = `${color ? `stroke:${color};` : ''}${edge.dashed ? 'stroke-dasharray:5 5' : ''}`
  const curve = `<path id="${wireEl(edge)}" class="w"${sheet.reveals.of(wireEl(edge))} d="${d}"${style ? ` style="${esc(style)}"` : ''}/>`
  const arrows = head ? `<path class="a" d="${head}"${color ? ` style="fill:${esc(color)}"` : ''}/>` : ''
  const [dy, beside] = on ? [4, ''] : BESIDE[side]
  const tag = anchor ? LEANING[anchor] : beside
  const text = label ? `<text class="el" x="${short(x)}" y="${short(y + dy)}"${tag}>${esc(label)}</text>` : ''
  return `<g id="${el}">${curve}<g id="${el}h">${arrows}${text}</g></g>`
}

/** How far the second outline of a node is inside the first. */
const INNER = 4

/** The outline of a node: one rect, or two in a group that carries their colour, so that steps colour both. */
function outlineSvg(n: DiagramNode, paint: Paint): string {
  const rx = n.shape === 'box' ? 10 : n.h / 2
  const { fill, stroke } = nodeColours(n)
  const rect = (inset: number, style: string) =>
    `x="${short(n.x + inset)}" y="${short(n.y + inset)}" width="${short(n.w - 2 * inset)}" height="${short(n.h - 2 * inset)}" rx="${short(Math.max(2, rx - inset))}"${style}`
  if (!n.double) {
    const own = [stroke && `stroke:${esc(paint(stroke))}`, fill && `fill:${esc(paint(fill))}`].filter(Boolean)
    return `<rect id="${n.el}r" ${rect(0, own.length ? ` style="${own.join(';')}"` : '')}/>`
  }
  const filled = fill ? `;fill:${esc(paint(fill))}` : ''
  return `<g id="${n.el}r" style="stroke:${esc(paint(stroke ?? 'line'))}"><rect ${rect(0, ` style="stroke:inherit${filled}"`)}/><rect ${rect(INNER, ' style="stroke:inherit;fill:none"')}/></g>`
}

function nodeSvg(n: DiagramNode, paint: Paint): string {
  const [cx, cy] = centreOf(n)
  if (n.shape === 'dot') {
    const colour = esc(paint(nodeColours(n).fill))
    return `<g id="${n.el}" class="n"><circle id="${n.el}r" cx="${short(cx)}" cy="${short(cy)}" r="${short(n.w / 2)}" style="fill:${colour};stroke:${colour}"/></g>`
  }
  const sub = n.sub ? `<text class="s" x="${short(cx)}" y="${short(cy + 15)}">${esc(n.sub)}</text>` : ''
  return `<g id="${n.el}" class="n">${outlineSvg(n, paint)}<text x="${short(cx)}" y="${short(cy + (n.sub ? -3 : 5))}">${esc(n.label)}</text>${sub}</g>`
}

export function writeSvg(
  d: Obj,
  { theme, canvas, diagram, frames, wires, shapes, sheet, looks, caption }: Drawing,
): string {
  const { paint } = theme
  const { nodes, edges } = diagram
  const { width, height } = canvas
  const title = hasTitle(d)
  const parts = {
    title,
    nodes: nodes.size > 0,
    edges: edges.size > 0,
    frames: frames.length > 0,
    captions: hasCaptions(d) ? caption : undefined,
  }
  // outer elements first: what is inside them is still as it was written then
  const layered = [...shapes.elements].filter(([el]) => sheet.layers.has(el)).reverse()
  /** Shapes learn only now what motion and steps need of them: an element around them, what a line needs to draw itself. */
  const finished = (svg: string) => {
    const wrapped = layered.reduce((text, [el, own]) => text.replace(own, () => sheet.layered(el, own)), svg)
    return [...sheet.reveals.attributes].reduce(
      (text, [el, own]) => text.replace(`<path id="${el}"`, `<path id="${el}"${own}`),
      wrapped,
    )
  }
  // before the CSS and the defs are written: both hold what the looks need
  const card = theme.auto ? [] : [cardSvg(canvas, paint, theme.card)]
  for (const n of nodes.values()) {
    const soft = softOf({ shadow: n.shadow }, `nodes.${n.id}`, () => {})
    if (soft) looks.soften(`${n.el}r`, soft, n)
  }
  const css = cssOf(parts, sheet, shapes.origins, theme)
  const defs = sheet.gradients.size || sheet.reveals.masks.length || looks.written().length
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(d.title ?? 'drawing')}">`,
    `<style>${inStyle(css + looks.rules.join(''))}</style>`,
    ...(defs ? [defsSvg(sheet, looks)] : []),
    ...card,
    ...(title ? [`<text class="t" x="${PAD}" y="${PAD + 20}">${esc(d.title)}</text>`] : []),
    ...shapes.under.map(finished),
    ...sheet.halos,
    ...wires.map((wire) => sheet.layered(wire.edge.el, wireSvg(wire, sheet, paint))),
    // after the edges: an edge that runs through the name of a frame stops at its letters
    ...frames.map((frame) => sheet.layered(frame.el, frameSvg(frame))),
    ...sheet.dots,
    ...[...nodes.values()].map((n) => sheet.layered(n.el, nodeSvg(n, paint))),
    ...shapes.over.map(finished),
    ...sheet.captions,
    '</svg>',
  ].join('\n')
}
