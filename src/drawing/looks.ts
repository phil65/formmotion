/** Fills that run from one colour to another, blur, shadows and the edge of the card: what `<defs>` holds for them. */
import type { Box } from './box.js'
import type { Canvas } from './canvas.js'
import type { IdMaker } from './context.js'
import { isObj, type Obj } from './input.js'
import { esc, short } from './text.js'
import type { Paint } from './theme.js'

/** The ways a fill can run, and what the gradient's tag needs for each. */
const WAYS: Record<string, [tag: string, more: string]> = {
  down: ['linearGradient', ' x2="0" y2="1"'],
  right: ['linearGradient', ''],
  radial: ['radialGradient', ''],
}

/** How round the corners of the card are. */
export const CARD_RADIUS = 14

/** How far a shadow of this softness lies below its shape. */
const DROP = 0.75

export interface Soft {
  /** How far a blur spreads, in px; 0 for none. */
  blur: number
  /** How soft a shadow is, in px; 0 for none. */
  shadow: number
}

/** `blur: 40` and `shadow: true` (or its softness in px) of a shape or node. */
export function softOf(o: Obj, where: string, err: (text: string) => void): Soft | undefined {
  const blur = blurOf(o.blur)
  if (blur === undefined) err(`${where}: blur is how far the shape is blurred, in px, like blur: 40`)
  const shadow = o.shadow === true ? 8 : blurOf(o.shadow)
  if (shadow === undefined) err(`${where}: shadow is true, or how soft the shadow is in px, like shadow: 12`)
  return blur || shadow ? { blur: blur ?? 0, shadow: shadow ?? 0 } : undefined
}

/** So many px, 0 for none; nothing for what is no such number. */
function blurOf(v: unknown): number | undefined {
  if (v === undefined || v === false) return 0
  const px = typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN
  return Number.isFinite(px) && px >= 0 ? px : undefined
}

/** Whether a shape, or one inside it, is blurred: such a one is meant to reach past the card. */
export const isBlurred = (s: unknown): boolean =>
  isObj(s) && (!!blurOf(s.blur) || (Array.isArray(s.group) && s.group.some((inner) => isBlurred(inner))))

/** What can stand in a fill that runs from one colour into another. */
const isColour = (stop: unknown) =>
  typeof stop === 'number' || (typeof stop === 'string' && stop.trim() !== '' && stop.trim() !== 'none')

export class Looks {
  /** What goes into `<defs>`, by what it is: the same one is written once. */
  private readonly defs = new Map<string, { id: string; svg: string }>()
  /** The CSS that gives elements their filter. */
  readonly rules: string[] = []
  private readonly told = new Set<string>()

  /** `plain` makes a colour of a name; `card` is false where the drawing has no card of its own. */
  constructor(
    private readonly elId: IdMaker,
    private readonly plain: Paint,
    private readonly err: (text: string) => void,
    private readonly card: boolean,
  ) {}

  private def(key: string, hint: string, svg: (id: string) => string): string {
    const had = this.defs.get(key)
    if (had) return had.id
    const id = this.elId(hint)
    this.defs.set(key, { id, svg: svg(id) })
    return id
  }

  /** A colour as CSS: a name, a CSS colour, or a map like `{down: [blue, black]}` for one that runs into another. */
  paint: Paint = (color) => {
    if (!isObj(color) && !Array.isArray(color)) return this.plain(color)
    const map: Obj = isObj(color) ? color : {}
    const ways = Object.keys(map)
    const way = ways[0] ?? ''
    const stops: unknown[] = Array.isArray(map[way]) ? map[way] : []
    const key = JSON.stringify(color)
    if (ways.length !== 1 || !Object.hasOwn(WAYS, way) || stops.length < 2 || !stops.every(isColour)) {
      if (!this.told.has(key))
        this.err(
          `color ${key}: a colour is a name or a CSS colour; one that runs into another is {down: [blue, black]}, {right: […]} or {radial: [inside, outside]}, with two colours or more`,
        )
      this.told.add(key)
      return 'none'
    }
    return `url(#${this.def(key, 'fill', (id) => {
      const marks = stops.map(
        (stop, i) => `<stop offset="${short(i / (stops.length - 1))}" style="stop-color:${esc(this.plain(stop))}"/>`,
      )
      const [tag, more] = WAYS[way]!
      return `<${tag} id="${id}"${more}>${marks.join('')}</${tag}>`
    })})`
  }

  /**
   * Gives the element a filter that blurs it or lays a shadow below it. `box` is the shape in its own coordinates,
   * where that is known, and `past` how far its stroke and arrowheads reach out of it: the filter reaches that far and
   * as far as the blur and the shadow do. With `follows`, its size is a part of what is in the element at the moment:
   * the parts of a group may turn and move.
   */
  soften(el: string, { blur, shadow }: Soft, box: Box | undefined, { past = 0, follows = false } = {}): void {
    const reach = Math.ceil(3 * blur + (3 + DROP) * shadow + past)
    // in px where it can be: a line has no height to take a part of. A part is taken of the shorter side for both:
    // what is in a group may have turned by the time
    const part = box ? Math.ceil((reach / Math.min(box.w, box.h)) * 100) : 100
    const area = !box
      ? 'x="-100%" y="-100%" width="300%" height="300%"'
      : follows && box.w > 1 && box.h > 1
        ? `x="-${part}%" y="-${part}%" width="${100 + 2 * part}%" height="${100 + 2 * part}%"`
        : `filterUnits="userSpaceOnUse" x="${short(box.x - reach)}" y="${short(box.y - reach)}" width="${short(box.w + 2 * reach)}" height="${short(box.h + 2 * reach)}"`
    const parts = [
      blur ? `<feGaussianBlur stdDeviation="${short(blur)}"/>` : '',
      shadow
        ? `<feDropShadow dx="0" dy="${short(shadow * DROP)}" stdDeviation="${short(shadow)}" flood-opacity=".5"/>`
        : '',
    ]
    const id = this.def(
      `filter ${blur} ${shadow} ${area}`,
      blur ? 'blur' : 'shadow',
      (own) => `<filter id="${own}" ${area}>${parts.join('')}</filter>`,
    )
    this.rules.push(`#${el}{filter:url(#${id})}`)
  }

  /** Cuts something off at the edge of the card, where there is one: its corners are round. */
  clipped(svg: string, { width, height }: Canvas): string {
    if (!this.card) return svg
    const id = this.def(
      'card',
      'clip',
      (own) =>
        `<clipPath id="${own}"><rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="${CARD_RADIUS}"/></clipPath>`,
    )
    return `<g clip-path="url(#${id})">${svg}</g>`
  }

  /** All of it, as it is written into `<defs>`. */
  written = (): string[] => [...this.defs.values()].map((def) => def.svg)
}
