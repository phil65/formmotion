/** `motion`: what moves all the time, each entry in rounds of its own. */
import { isObj, type Obj } from './input.js'
import { VERBS, type Turn } from './motion-verbs.js'
import { didYouMean } from './nearest.js'
import { dotSvg, type Stage } from './sheet.js'
import { isSpec, parseSpec } from './specs.js'
import { wireEl, type Finder } from './targets.js'
import { short } from './text.js'

/** What can stand next to each verb, and how long a round of it takes. */
const AMBIENT: Record<string, { keys: string[]; dur: number }> = {
  flow: { dur: 1.6, keys: ['dur', 'dots', 'r', 'color', 'reverse', 'delay'] },
  glow: { dur: 3, keys: ['dur', 'color'] },
  pulse: { dur: 2, keys: ['dur', 'scale', 'stagger', 'delay', 'ease'] },
  blink: { dur: 2, keys: ['dur', 'to', 'stagger', 'delay', 'ease'] },
  flash: { dur: 1.2, keys: ['dur', 'low', 'decay', 'stagger', 'delay'] },
  spin: { dur: 6, keys: ['dur', 'reverse', 'delay'] },
  move: { dur: 4, keys: ['by', 'dur', 'yoyo', 'stagger', 'delay', 'ease'] },
  dash: { dur: 0.8, keys: ['dur', 'reverse'] },
  anim: { dur: 2, keys: ['prop', 'values', 'times', 'at', 'dur', 'ease', 'alternate', 'once', 'stagger', 'delay'] },
}

const NAMES = Object.keys(AMBIENT)
const OPTIONS = new Set(Object.values(AMBIENT).flatMap(({ keys }) => keys))

/** What is wrong with an entry that has no verb, or more than one. */
function noVerb(m: unknown, verbs: string[]): string {
  const unknown = isObj(m) && !verbs.length ? Object.keys(m).find((key) => !OPTIONS.has(key)) : undefined
  if (unknown === undefined) return `an entry has exactly one of ${NAMES.join(', ')}, like {pulse: hub, dur: 2}`
  const hint = didYouMean(unknown, NAMES)
  return `there is no verb "${unknown}"${hint} Verbs: ${NAMES.join(', ')}; write an entry like {pulse: hub, dur: 2}`
}

/** How long a drawing has to be watched to see all of it. */
export interface Playing {
  /** 0 when nothing moves. */
  seconds: number
  /** Again and again from the start, once, or each motion in rounds of its own: the longest takes these seconds. */
  plays?: 'loop' | 'once' | 'rounds'
}

/** The rest of a division, also of a negative number: from 0 to below `round`. */
const within = (seconds: number, round: number) => ((seconds % round) + round) % round

const MAX_DOTS = 100

/** Dots along edges, or along a path or line with an id. */
function playFlow(m: Obj, where: string, dur: number, stage: Stage): void {
  const { err, num, paint, find, sheet } = stage
  const spec = String(m.flow)
  const raw = num(m.dots, 1, `${where}.dots`)
  if (!Number.isInteger(raw) || raw < 1 || raw > MAX_DOTS)
    return err(`${where}.dots: write a whole number from 1 to ${MAX_DOTS}, like dots: 3`)
  const count = raw
  const run = (pathEl: string, phase: number, reverse: boolean) => {
    for (let j = 0; j < count; j++) {
      const start = within((phase + j / count) * dur + num(m.delay, 0, where), dur)
      const backwards = reverse !== !!m.reverse ? ' keyPoints="1;0" keyTimes="0;1" calcMode="linear"' : ''
      const motion = `dur="${short(dur)}s" begin="${short(start - dur)}s" repeatCount="indefinite"${backwards}`
      sheet.dots.push(dotSvg({ pathEl, r: num(m.r, 3.5, where), motion, color: m.color }, paint))
    }
  }
  if (isSpec(spec)) {
    for (const hop of parseSpec(spec, where, stage))
      hop.forEach((h, j) => {
        const found = find.edge(h, where)
        if (found) run(wireEl(found.edge), j / hop.length, found.reverse)
      })
    return
  }
  find.pick(m.flow, where).forEach((x, j, all) => {
    if (x.pathEl) run(x.pathEl, j / all.length, false)
    else err(`${where}: flow runs along edges ("a > b") or along a path or line with an id`)
  })
}

/** The moments of an `anim` in seconds, when it has some. */
const momentsOf = (m: Obj): number[] => (Array.isArray(m.at) ? m.at.map(Number).filter(Number.isFinite) : [])

/**
 * Gives the seconds until it repeats, or until it is over when it plays once; nothing when the entry is wrong. `round`
 * is what `loop` says a round of the steps takes: an `anim` with moments in seconds takes as long, unless it says `dur`.
 */
function playEntry(m: unknown, where: string, round: number | undefined, stage: Stage): number | undefined {
  const { err, num, find } = stage
  const verbs = isObj(m) ? Object.keys(m).filter((key) => NAMES.includes(key)) : []
  if (!isObj(m) || verbs.length !== 1) return void err(`${where}: ${noVerb(m, verbs)}`)
  const verb = verbs[0]!
  const known = AMBIENT[verb]!
  stage.checkKeys(m, known.keys, `${where} (${verb})`, verb)
  const moments = verb === 'anim' ? momentsOf(m) : []
  const dur = num(m.dur, moments.length ? (round ?? Math.max(...moments)) : known.dur, where)
  if (dur <= 0) return void err(`${where}: dur is seconds, more than 0`)
  const stagger = num(m.stagger, 0, where)
  if (verb === 'flow') {
    playFlow(m, where, dur, stage)
    return dur
  }
  const named = find.pick(m[verb], where)
  named.forEach((x, j) => {
    const offset = j * stagger
    const start = within(num(m.delay, 0, where) + offset, dur)
    const turn: Turn = { m, where, dur, offset, delay: `${short(start < 1e-9 ? 0 : start - dur)}s` }
    VERBS.get(verb)?.(x, turn, stage)
  })
  if (m.once) return num(m.delay, 0, where) + Math.max(0, named.length - 1) * stagger + dur
  return m.alternate ? 2 * dur : dur
}

const entriesOf = (d: Obj): unknown[] => (Array.isArray(d.motion) ? d.motion : [])

/** The paths with a `dash` entry: a step that draws one has to leave it its dashes. `find` keeps errors to itself. */
export const marchingPaths = (d: Obj, find: Finder): Set<string> =>
  new Set(
    entriesOf(d)
      .flatMap((m) => (isObj(m) && m.dash !== undefined ? find.pick(m.dash, '') : []))
      .flatMap(({ pathEl }) => pathEl ?? []),
  )

export function playMotion(d: Obj, stage: Stage): Playing {
  if (d.motion !== undefined && !Array.isArray(d.motion))
    stage.err('motion: write a list; each entry is a map like {pulse: hub}')
  const entries = entriesOf(d)
  const round = typeof d.loop === 'number' && d.loop > 0 ? d.loop : undefined
  const lengths = entries.map((m, i) => playEntry(m, `motion[${i}]`, round, stage) ?? 0)
  if (!lengths.length) return { seconds: 0 }
  return { seconds: Math.max(...lengths), plays: entries.every((m) => isObj(m) && m.once) ? 'once' : 'rounds' }
}
