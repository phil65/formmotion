/** All that moves, collected while motion and steps are read: animations by element, halos, dots, captions. */
import type { Context } from './context.js'
import type { Finder, Target } from './targets.js'
import { esc, short } from './text.js'
import type { Paint } from './theme.js'

export class Sheet {
  /** The name of each set of keyframes, by what is in it: the same one is written once. */
  readonly keyframes = new Map<string, string>()
  /** By element: its animations, and what its rule needs besides them. */
  readonly animations = new Map<string, string[]>()
  readonly extras = new Map<string, string[]>()
  /** Paths that count as 1 long, so that a dash can draw them. */
  readonly unitPaths = new Set<string>()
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

  gradient(color: string): string {
    return nameIn(this.gradients, color, 'd-glow')
  }
}

/** What motion and steps work with. */
export interface Stage extends Context {
  find: Finder
  /** An element's own opacity: 1 unless somebody wrote another one. */
  opacityOf: (el: string) => string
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
