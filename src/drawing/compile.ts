/** From the data of a drawing to one animated SVG (CSS and SMIL, no script). */
import { placeOnCanvas } from './canvas.js'
import { idMaker, type Context } from './context.js'
import { readEdges } from './edges.js'
import { readGroups } from './groups.js'
import { hasCaptions, hasTitle, isObj } from './input.js'
import { layOut, PAD } from './layout.js'
import { newMessages } from './messages.js'
import { playMotion } from './motion.js'
import { readNodes } from './nodes.js'
import { playSteps } from './play-steps.js'
import { rankNodes, readDirection, type Diagram } from './ranks.js'
import { drawShapes } from './shapes.js'
import { Sheet, type Stage } from './sheet.js'
import { readSteps } from './steps.js'
import { diagramTargets, finderOf, wireEl } from './targets.js'
import { esc, SANS, short as f } from './text.js'
import { readTheme } from './theme.js'
import { drawWires } from './wires.js'

const TOP = [
  'version',
  'title',
  'size',
  'theme',
  'accent',
  'dir',
  'ranks',
  'nodes',
  'edges',
  'groups',
  'shapes',
  'motion',
  'steps',
  'loop',
  'end',
]

export interface Result {
  svg?: string
  errors: string[]
  warnings: string[]
  width?: number
  height?: number
  seconds?: number
}

export function compile(d: unknown): Result {
  const messages = newMessages()
  const { errors, warnings, err, checkKeys } = messages
  if (!isObj(d)) {
    err('the drawing is a map with keys like title, nodes, edges, shapes, motion, steps')
    return { errors, warnings }
  }
  checkKeys(d, TOP, 'top level')
  if (d.version !== 0) err('write "version: 0" at the top: this format is a trial')
  const { auto, palette, dark: darkToo, paint } = readTheme(d, messages)
  const elId = idMaker()
  const ctx: Context = { ...messages, paint, elId }

  const nodes = readNodes(d, ctx)
  const edges = readEdges(d, nodes, ctx)
  const horiz = readDirection(d, ctx)
  const diagram: Diagram = { nodes, edges, across: horiz }
  layOut(d, rankNodes(d, diagram, ctx), diagram)
  const frames = readGroups(d, nodes, ctx)
  const { width: W, height: H } = placeOnCanvas(d, nodes, frames, ctx)
  const wires = drawWires(diagram)
  const targets = diagramTargets(nodes, frames, paint)
  const canvas = { width: W, height: H }
  const { under, over, origins } = drawShapes(d, canvas, targets, ctx)
  const sheet = new Sheet()
  const stage: Stage = { ...ctx, find: finderOf(targets, edges, ctx), sheet }
  const timeline = readSteps(d, stage)
  const seconds = timeline ? playSteps(d, timeline, diagram, frames, canvas, stage) : 0
  playMotion(d, stage)
  if (errors.length) return { errors, warnings }

  // ---- write it
  const vars = (p: Record<string, string>) =>
    Object.entries(p)
      .map(([k, v]) => `--${k}:${v}`)
      .join(';')
  const css: string[] = []
  if (auto) css.push(`svg{${vars(palette)}}@media(prefers-color-scheme:dark){svg{${vars(darkToo)}}}`)
  css.push(`text{font-family:${SANS}}`)
  if (hasTitle(d)) css.push(`.t{font-size:20px;font-weight:600;fill:${paint('text')}}`)
  if (nodes.size)
    css.push(
      `.n rect{fill:${paint('panel')};stroke:${paint('line')};stroke-width:1.5}`,
      `.n text{text-anchor:middle;fill:${paint('text')};font-size:15px;font-weight:600}`,
      `.n .s{font-size:12px;font-weight:400;fill:${paint('muted')}}`,
    )
  if (edges.size)
    css.push(
      `.w{fill:none;stroke:${paint('line')};stroke-width:1.6}`,
      `.a{fill:${paint('line')}}`,
      `.el{font-size:12px;fill:${paint('muted')};text-anchor:middle${auto ? '' : `;paint-order:stroke;stroke:${paint('bg')};stroke-width:5px`}}`,
    )
  if (frames.length)
    css.push(
      `.g rect{fill:none;stroke:${paint('line')};stroke-dasharray:5 5}`,
      `.g text{font-size:12px;fill:${paint('muted')}}`,
    )
  if (sheet.dots.length) css.push(`.dot{fill:${paint('accent')}}`)
  if (hasCaptions(d)) css.push(`.cap{font-size:14px;fill:${paint('muted')};text-anchor:middle}`)
  for (const [body, name] of sheet.keyframes) css.push(`@keyframes ${name}{${body}}`)
  for (const [el, list] of sheet.animations)
    css.push(
      `#${el}{animation:${list.join(',')};${origins.get(el) ?? 'transform-box:fill-box;transform-origin:center'}${(sheet.extras.get(el) ?? []).map((x) => `;${x}`).join('')}}`,
    )
  if (sheet.animations.size || sheet.dots.length)
    css.push(`@media(prefers-reduced-motion:reduce){*{animation:none!important}.dot{display:none}}`)
  const lengthed = (svg: string) =>
    [...sheet.unitPaths].reduce((text, el) => text.replace(`<path id="${el}"`, `<path id="${el}" pathLength="1"`), svg)
  const out: string[] = []
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(d.title ?? 'drawing')}">`,
  )
  out.push(`<style>${css.join('')}</style>`)
  if (sheet.gradients.size)
    out.push(
      `<defs>${[...sheet.gradients].map(([color, id]) => `<radialGradient id="${id}"><stop offset="0" stop-color="${esc(color)}" stop-opacity=".45"/><stop offset="1" stop-color="${esc(color)}" stop-opacity="0"/></radialGradient>`).join('')}</defs>`,
    )
  if (!auto)
    out.push(
      `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="14" style="fill:${paint('bg')};stroke:${paint('border')}"/>`,
    )
  if (hasTitle(d)) out.push(`<text class="t" x="${PAD}" y="${PAD + 20}">${esc(d.title)}</text>`)
  out.push(...under.map(lengthed), ...sheet.halos)
  for (const fr of frames)
    out.push(
      `<g id="${fr.el}" class="g"><rect x="${f(fr.box.x)}" y="${f(fr.box.y)}" width="${f(fr.box.w)}" height="${f(fr.box.h)}" rx="12"/><text x="${f(fr.box.x + 12)}" y="${f(fr.box.y + 18)}">${esc(fr.label)}</text></g>`,
    )
  for (const { edge: e, d: way, head, label } of wires) {
    const color = e.color === undefined ? '' : paint(e.color)
    const wire = `${color ? `stroke:${color};` : ''}${e.dashed ? 'stroke-dasharray:5 5' : ''}`
    out.push(
      `<g id="${e.el}"><path id="${e.el}p" class="w"${sheet.unitPaths.has(wireEl(e)) ? ' pathLength="1"' : ''} d="${way}"${wire ? ` style="${esc(wire)}"` : ''}/><g id="${e.el}h">${head ? `<path class="a" d="${head}"${color ? ` style="fill:${esc(color)}"` : ''}/>` : ''}${e.label ? `<text class="el" x="${f(label[0])}" y="${f(label[1] - (horiz ? 7 : -4))}"${horiz ? '' : ' style="text-anchor:start" dx="8"'}>${esc(e.label)}</text>` : ''}</g></g>`,
    )
  }
  out.push(...sheet.dots)
  for (const n of nodes.values()) {
    const rx = n.shape === 'box' ? 10 : n.h / 2
    const own =
      n.color === undefined ? '' : ` style="stroke:${esc(paint(n.color))};fill:${esc(paint(`${n.color}/14`))}"`
    const [mx, my] = [n.x + n.w / 2, n.y + n.h / 2]
    out.push(
      `<g id="${n.el}" class="n"><rect id="${n.el}r" x="${f(n.x)}" y="${f(n.y)}" width="${f(n.w)}" height="${f(n.h)}" rx="${f(rx)}"${own}/><text x="${f(mx)}" y="${f(my + (n.sub ? -3 : 5))}">${esc(n.label)}</text>${n.sub ? `<text class="s" x="${f(mx)}" y="${f(my + 15)}">${esc(n.sub)}</text>` : ''}</g>`,
    )
  }
  out.push(...over.map(lengthed), ...sheet.captions, '</svg>')
  return { svg: out.join('\n'), errors, warnings, width: W, height: H, seconds }
}
