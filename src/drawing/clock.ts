/** The one clock that all steps run on, and values that change along it. */
import type { Obj } from './input.js'
import { toNumber, type Messages } from './messages.js'
import { short } from './text.js'

/** Seconds that everything takes to fade out before the loop starts again. */
const FADE = 0.6
/** Colours go back at the very end, when what fades out can't be seen any more. */
const REPAINT = 0.1
/** Seconds of the shortest round: what fades in at its start and out at its end needs them. */
const SHORTEST = 1

export interface Clock {
  /** Seconds of one round, fade-out included. */
  total: number
  loop: boolean
  /** Seconds that everything takes to fade out at the end of a round; 0 where nothing does. */
  fade: number
  /** How long before the end colours go back, unseen; 0 where nothing fades out: then they go back with the round. */
  repaint: number
}

/** A value that is reached `ramp` seconds after `at`. */
export interface Change {
  at: number
  value: string
  ramp: number
  ease?: string
}

/** The seconds of a round that `loop` asks for; nothing when it asks for none or (with an error) when it is no time. */
export function readLoop({ loop }: Obj, { err }: Messages): number | undefined {
  if (loop === undefined || loop === null || typeof loop === 'boolean') return undefined
  const round = toNumber(loop)
  if (Number.isFinite(round) && round > 0) return round
  err(`loop: "${loop}" is no time; write the seconds of a whole round, like loop: 8, or loop: false to play once`)
  return undefined
}

/**
 * `last` is when the last step is over, `rests` when all that the steps began has come to rest: a round is over after
 * both, so that a last step that holds nothing still ends what it began. A `loop` that is written counts as written.
 */
export function clockFor(
  d: Obj,
  last: number,
  rests: number,
  { num, err, warn, round: total }: Messages & { round?: number },
): Clock {
  const over = Math.max(last, rests)
  // no round is shorter than this: the keyframes are parts of it
  if (d.fade !== undefined && typeof d.fade !== 'boolean')
    err('fade: write fade: false for rounds that follow each other without fading out')
  if (d.loop === false) return { loop: false, total: Math.max(over, 0.1), fade: 0, repaint: 0 }
  // without the fade-out a round ends where the steps do: what they left jumps back to where it began
  const ends = d.fade === false ? { fade: 0, repaint: 0 } : { fade: FADE, repaint: REPAINT }
  const { fade } = ends
  const end = num(d.end, fade ? 1.5 : 0, 'end')
  if (end < 0) err(`end: ${end} is before the last step is over; write the seconds to wait after it, like end: 2`)
  const natural = Math.max(SHORTEST, over + Math.max(0, end) + fade)
  if (total === undefined) return { loop: true, total: natural, ...ends }
  if (total < SHORTEST) {
    err(`loop: ${total} s is too short: a round takes at least ${SHORTEST} s, like loop: 4`)
    return { loop: true, total: natural, ...ends }
  }
  if (total < last + fade - 1e-9)
    warn(
      `loop: ${total} s is shorter than the steps (${short(last)} s)${fade ? ` plus the fade-out (${fade} s)` : ''}: the end is cut`,
    )
  return { loop: true, total, ...ends }
}

/** The CSS after the name of an animation that takes the whole round. */
export const timing = ({ total, loop }: Clock, ease = 'cubic-bezier(.3,.6,.3,1)') =>
  `${short(total)}s ${ease} ${loop ? 'infinite' : '1 both'}`

/**
 * The keyframes of one property over the round. In a loop it stays as it is to the end and starts the next round as it
 * began; with `back` it goes back in the last seconds of the round, that many.
 */
export function track(prop: string, initial: string, changes: Change[], clock: Clock, back = 0): string {
  const { total, loop } = clock
  const points: [number, string][] = [[0, initial]]
  let now = initial
  for (const { at, value, ramp, ease } of [...changes].sort((a, b) => a.at - b.at)) {
    if (value === now) continue
    points.push([at, ease ? `${now};animation-timing-function:${ease}` : now], [Math.min(at + ramp, total), value])
    now = value
  }
  if (loop && now !== initial && back) points.push([total - back, now], [total, initial])
  else if (points.at(-1)![0] < total) points.push([total, now])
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
