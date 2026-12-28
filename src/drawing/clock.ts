/** The one clock that all steps run on, and values that change along it. */
import type { Obj } from './input.js'
import type { Messages } from './messages.js'
import { short } from './text.js'

/** Seconds that everything takes to fade out before the loop starts again. */
export const FADE = 0.6

export interface Clock {
  /** Seconds of one round, fade-out included. */
  total: number
  loop: boolean
}

/** A value that is reached `ramp` seconds after `at`. */
export interface Change {
  at: number
  value: string
  ramp: number
  ease?: string
}

/** `last` is when the last step is over. */
export function clockFor(d: Obj, last: number, { num, err, warn }: Messages): Clock {
  if (d.loop === false) return { loop: false, total: last }
  const natural = last + num(d.end, 1.5, 'end') + FADE
  if (d.loop === undefined || d.loop === null || d.loop === true) return { loop: true, total: natural }
  const total = Number(d.loop)
  if (!(Number.isFinite(total) && total > 0)) {
    err(`loop: "${d.loop}" is no time; write the seconds of a whole round, like loop: 8, or loop: false to play once`)
    return { loop: true, total: natural }
  }
  if (total < last + FADE)
    warn(`loop: ${total} s is shorter than the steps (${short(last)} s) plus the fade-out (${FADE} s): the end is cut`)
  return { loop: true, total }
}

/** The CSS after the name of an animation that takes the whole round. */
export const timing = ({ total, loop }: Clock, ease = 'cubic-bezier(.3,.6,.3,1)') =>
  `${short(total)}s ${ease} ${loop ? 'infinite' : '1 both'}`

/**
 * The keyframes of one property over the round. In a loop it goes back to where it began during the fade-out, or with
 * `jump` only when the next round starts.
 */
export function track(prop: string, initial: string, changes: Change[], clock: Clock, jump = false): string {
  const { total, loop } = clock
  const points: [number, string][] = [[0, initial]]
  let now = initial
  for (const { at, value, ramp, ease } of [...changes].sort((a, b) => a.at - b.at)) {
    if (value === now) continue
    points.push([at, ease ? `${now};animation-timing-function:${ease}` : now], [Math.min(at + ramp, total), value])
    now = value
  }
  if (loop && now !== initial && !jump) points.push([total - FADE, now], [total, initial])
  else points.push([total, now])
  let last = -1
  return points
    .map(([at, value]) => {
      let percent = Math.max(0, Math.min(100, (at / total) * 100))
      if (percent <= last) percent = Math.min(100, last + 0.01)
      last = percent
      return `${short(percent)}%{${prop}:${value}}`
    })
    .join('')
}
