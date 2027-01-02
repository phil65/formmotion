/** All that moves, collected while motion and steps are read: animations by element, halos, dots, captions. */
import { centreOf, type Box } from './box.js'
import { idBeside, type Context, type IdMaker } from './context.js'
import { Reveals, type Line } from './reveal.js'
import type { Finder, Target } from './targets.js'
import { esc, short } from './text.js'
import type { Paint } from './theme.js'

export class Sheet {
  /** The name of each set of keyframes, by what is in it: the same one is written once. */
  readonly keyframes = new Map<string, string>()
  /** By element: its animations, and what its rule needs besides them. */
  readonly animations = new Map<string, string[]>()
  readonly extras = new Map<string, string[]>()
  readonly reveals: Reveals
  /** Elements whose opacity is animated, and by element the ids of those around it. */
  readonly faded = new Set<string>()
  readonly layers = new Map<string, string[]>()
  /** The gradient of each halo colour. */
  readonly gradients = new Map<string, string>()
  readonly halos: string[] = []
  readonly dots: string[] = []
  readonly captions: string[] = []

  constructor(private readonly elId: IdMaker) {
    this.reveals = new Reveals(elId)
  }

  /** Animates an element; `timing` is the CSS after the name: duration, easing, delay, rounds. */
  play(el: string, keyframes: string, timing: string, extra?: string): void {
    append(this.animations, el, `${this.keyframesOf(keyframes)} ${timing}`)
    if (extra) append(this.extras, el, extra)
  }

  private keyframesOf(body: string): string {
    const name = this.keyframes.get(body) ?? `k${this.keyframes.size}`
    this.keyframes.set(body, name)
    return name
  }

  /** The same for opacity. What has a rule for it already gets an element around it, so that both count. */
  fade(el: string, keyframes: string, timing: string): void {
    if (!this.faded.has(el)) {
      this.faded.add(el)
      return this.play(el, keyframes, timing)
    }
    const around = idBeside(el, 'w', this.elId)
    append(this.layers, el, around)
    this.play(around, keyframes, timing)
  }

  /** An element with the ones around it. */
  layered = (el: string, svg: string): string =>
    (this.layers.get(el) ?? []).reduce((inner, id) => `<g id="${id}">${inner}</g>`, svg)

  gradient(color: string): string {
    const id = this.gradients.get(color) ?? this.elId(`glow${this.gradients.size}`)
    this.gradients.set(color, id)
    return id
  }
}

/** What motion and steps work with. */
export interface Stage extends Context {
  find: Finder
  /** An element's own opacity: 1 unless somebody wrote another one. */
  opacityOf: (el: string) => string
  /** The line of an edge, or of a path or line with an id, by its element. */
  lineOf: (pathEl: string) => Line | undefined
  /** The paths that `motion` gives marching dashes. */
  marching: Set<string>
  /** The seconds of a whole round, where `loop` says them. */
  round?: number
  sheet: Sheet
}

/** A soft halo behind a box, in that colour (accent without one); gives the id of its element. */
export function haloBehind(box: Box, color: unknown, { paint, elId, sheet }: Stage): string {
  const gradient = sheet.gradient(paint(color ?? 'accent'))
  const id = elId(`halo${sheet.halos.length}`)
  const [cx, cy] = centreOf(box)
  sheet.halos.push(
    `<ellipse id="${id}" cx="${short(cx)}" cy="${short(cy)}" rx="${short(box.w / 2 + 34)}" ry="${short(box.h / 2 + 34)}" fill="url(#${gradient})"/>`,
  )
  return id
}

export const append = <T>(lists: Map<string, T[]>, key: string, value: T) =>
  void lists.set(key, [...(lists.get(key) ?? []), value])

/** The element that turns, grows and moves. */
export const movable = (x: Target) => x.tfEl ?? x.el

interface Dot {
  pathEl: string
  r: number
  /** The attributes of its `animateMotion`. */
  motion: string
  color?: unknown
  id?: string
}

export function dotSvg({ pathEl, r, motion, color, id }: Dot, paint: Paint): string {
  const style = color === undefined ? '' : ` style="fill:${esc(paint(color))}"`
  return `<circle${id ? ` id="${id}"` : ''} class="dot" r="${short(r)}"${style}><animateMotion ${motion}><mpath href="#${pathEl}"/></animateMotion></circle>`
}
