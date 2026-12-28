/** All that moves, collected while motion and steps are read: animations by element, halos, dots, captions. */
import type { Context } from './context.js'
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
  readonly reveals = new Reveals()
  /** Elements whose opacity is animated, and by element the ids of those around it. */
  readonly faded = new Set<string>()
  readonly layers = new Map<string, string[]>()
  /** The gradient of each halo colour. */
  readonly gradients = new Map<string, string>()
  readonly halos: string[] = []
  readonly dots: string[] = []
  readonly captions: string[] = []

  /** Animates an element; `timing` is the CSS after the name: duration, easing, delay, rounds. */
  play(el: string, keyframes: string, timing: string, extra?: string): void {
    append(this.animations, el, `${nameIn(this.keyframes, keyframes, 'k')} ${timing}`)
    if (extra) append(this.extras, el, extra)
  }

  /** The same for opacity. What has a rule for it already gets an element around it, so that both count. */
  fade(el: string, keyframes: string, timing: string): void {
    const taken = this.faded.has(el)
    const around = `${el}${'w'.repeat((this.layers.get(el)?.length ?? 0) + 1)}`
    if (taken) append(this.layers, el, around)
    this.faded.add(el)
    this.play(taken ? around : el, keyframes, timing)
  }

  /** An element with the ones around it. */
  layered = (el: string, svg: string): string =>
    (this.layers.get(el) ?? []).reduce((inner, id) => `<g id="${id}">${inner}</g>`, svg)

  gradient(color: string): string {
    return nameIn(this.gradients, color, 'd-glow')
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
  sheet: Sheet
}

export const append = <T>(lists: Map<string, T[]>, key: string, value: T) =>
  void lists.set(key, [...(lists.get(key) ?? []), value])

function nameIn(names: Map<string, string>, key: string, prefix: string): string {
  const name = names.get(key) ?? `${prefix}${names.size}`
  names.set(key, name)
  return name
}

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
