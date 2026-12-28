/** The CSS of the drawing: its colours, the rules for each part it has, and the animations. */
import type { Origins } from './origin.js'
import type { Sheet } from './sheet.js'
import { SANS } from './text.js'
import type { Theme } from './theme.js'
import { WIRE_WIDTH } from './wires.js'

/** Which parts the drawing has: the others get no rules. */
export interface Parts {
  title: boolean
  nodes: boolean
  edges: boolean
  frames: boolean
  captions: boolean
}

const variables = (colours: Record<string, string>) =>
  Object.entries(colours)
    .map(([name, value]) => `--${name}:${value}`)
    .join(';')

const pageColours = ({ palette, dark }: Theme) =>
  `svg{${variables(palette)}}@media(prefers-color-scheme:dark){svg{${variables(dark)}}}`

function partRules(parts: Parts, dots: boolean, { auto, paint }: Theme): string[] {
  const css: string[] = []
  if (parts.title) css.push(`.t{font-size:20px;font-weight:600;fill:${paint('text')}}`)
  if (parts.nodes)
    css.push(
      `.n rect{fill:${paint('panel')};stroke:${paint('line')};stroke-width:1.5}`,
      `.n text{text-anchor:middle;fill:${paint('text')};font-size:15px;font-weight:600}`,
      `.n .s{font-size:12px;font-weight:400;fill:${paint('muted')}}`,
    )
  // with `auto` nobody knows what is behind a label
  const outline = auto ? '' : `;paint-order:stroke;stroke:${paint('bg')};stroke-width:5px`
  if (parts.edges) {
    css.push(
      `.w{fill:none;stroke:${paint('line')};stroke-width:${WIRE_WIDTH}}`,
      `.a{fill:${paint('line')}}`,
      `.el{font-size:12px;fill:${paint('muted')};text-anchor:middle${outline}}`,
    )
  }
  if (parts.frames)
    css.push(
      `.g rect{fill:none;stroke:${paint('line')};stroke-dasharray:5 5}`,
      `.g text{font-size:12px;fill:${paint('muted')}${parts.edges ? outline : ''}}`,
    )
  if (dots) css.push(`.dot{fill:${paint('accent')}}`)
  if (parts.captions) css.push(`.cap{font-size:14px;fill:${paint('muted')};text-anchor:middle}`)
  return css
}

function motionRules({ keyframes, animations, extras, dots }: Sheet, origins: Origins): string[] {
  const css: string[] = []
  for (const [body, name] of keyframes) css.push(`@keyframes ${name}{${body}}`)
  for (const [el, all] of animations) {
    const origin = origins.get(el) ?? 'transform-box:fill-box;transform-origin:center'
    const extra = (extras.get(el) ?? []).map((text) => `;${text}`).join('')
    css.push(`#${el}{animation:${all.join(',')};${origin}${extra}}`)
  }
  if (animations.size || dots.length)
    css.push('@media(prefers-reduced-motion:reduce){*{animation:none!important}.dot{display:none}}')
  return css
}

export const cssOf = (parts: Parts, sheet: Sheet, origins: Origins, theme: Theme): string =>
  [
    theme.auto ? pageColours(theme) : '',
    `text{font-family:${SANS}}`,
    ...partRules(parts, sheet.dots.length > 0, theme),
    ...motionRules(sheet, origins),
  ].join('')
