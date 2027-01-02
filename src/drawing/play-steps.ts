/** Turns the timeline of the steps into animations, all on one clock. */
import type { Canvas } from './canvas.js'
import { clockFor, timing, track, type Change, type Clock } from './clock.js'
import { followAnchors, followEnds, followNodes } from './followers.js'
import type { Frame } from './groups.js'
import type { Obj } from './input.js'
import type { Playing } from './motion.js'
import type { Diagram } from './ranks.js'
import type { Follower } from './shapes.js'
import { dotSvg, haloBehind, type Sheet, type Stage } from './sheet.js'
import { wireEl } from './targets.js'
import { esc, short } from './text.js'
import type { Paint } from './theme.js'
import {
  appear,
  comers,
  isHidden,
  isMove,
  settingKey,
  vanish,
  type Grow,
  type Say,
  type Timeline,
  type Wipe,
} from './timeline.js'

/** A line draws itself as one dash that slides in. */
function playDraws(timeline: Timeline, clock: Clock, { sheet, lineOf, marching }: Stage): void {
  for (const [el, all] of timeline.draws) {
    // named twice at one moment, it is drawn once
    const draws = [...new Map(all.map((draw) => [draw.at, draw])).values()]
    const { target } = draws[0]!
    const pathEl = target.pathEl!
    const path = sheet.reveals.add(pathEl, target.dashed || marching.has(pathEl), lineOf(pathEl))
    for (const { at } of draws) appear(timeline, el, at, 0.02)
    // drawn again, it is gone first
    const slides = draws.flatMap(({ at, dur, ease }) => [
      { at, value: '1', ramp: 0 },
      { at, value: '0', ramp: dur, ease },
    ])
    const slide = track('stroke-dashoffset', '1', slides, clock)
    sheet.play(path, slide, timing(clock), 'stroke-dasharray:1')
    if (!target.headEl) continue
    const heads = draws.flatMap(({ at, dur }) => [
      { at, value: '0', ramp: 0 },
      // not before the line begins, however short it takes
      { at: at + Math.max(0, dur - 0.12), value: '1', ramp: 0.15 },
    ])
    const head = track('opacity', '0', heads, clock)
    sheet.play(target.headEl, head, timing(clock))
  }
}

/**
 * What was hidden and shown again is there at the end of a round. If it also moved or grew, it would jump back in full
 * view: so it goes like something hidden at the end, and the next round starts as the first one did.
 */
function hideMovedAtEnd(timeline: Timeline, { loop, total, fade }: Clock): void {
  if (!loop || !fade) return
  for (const el of new Set([...timeline.moved, ...comers(timeline).map((comer) => comer.fader)])) {
    const changes = [...(timeline.seen.get(el) ?? [])].sort((a, b) => a.at - b.at)
    if (changes[0]?.value === '0' && changes.at(-1)!.value === '1') vanish(timeline, el, total - fade)
  }
}

/**
 * What moved or grew fades out at the end of a loop and is back in place when the next one starts. What moved fades in
 * there; what grows has no size yet, so it is there in full at once: it may begin to grow at any moment.
 * All of it goes at the pace of what was shown: a line together with its text.
 */
function playReturns(timeline: Timeline, within: Within, clock: Clock, { sheet, opacityOf }: Stage): void {
  if (!clock.loop || !clock.fade) return
  const { moved, seen, settings } = timeline
  const { total } = clock
  const [here, gone] = [short((0.3 / total) * 100), short(((total - clock.fade) / total) * 100)]
  const growing = new Set(comers(timeline).map((comer) => comer.fader))
  for (const el of new Set([...moved, ...growing])) {
    if (seen.has(el) || settings.has(settingKey(el, 'opacity')) || within(el)) continue
    const start = growing.has(el) ? '0%' : `0%{opacity:0}${here}%`
    sheet.fade(el, `${start},${gone}%{opacity:${opacityOf(el)}}100%{opacity:0}`, timing(clock))
  }
}

function playSeen(timeline: Timeline, within: Within, clock: Clock, { sheet, opacityOf }: Stage): void {
  const { seen, unseen, settings } = timeline
  for (const [el, changes] of seen) {
    if (!changes.length && !unseen.has(el)) continue
    // a shape that is written as unseen is one to be shown
    // with `set: {opacity}` on it too, that one says how much and this one only whether
    const own = settings.has(settingKey(el, 'opacity')) ? '1' : opacityOf(el)
    const full = Number(own) === 0 ? '1' : own
    const sorted = changes
      .map((change) => (change.value === '1' ? { ...change, value: full } : change))
      .sort((a, b) => a.at - b.at)
    // there from the start: once hidden, it comes back when the rest has faded out
    const keyframes =
      sorted[0]?.value === '0' && !unseen.has(el)
        ? track('opacity', full, sorted, clock, clock.repaint)
        : track('opacity', '0', sorted, clock, within(el) ? 0 : clock.fade)
    sheet.fade(el, keyframes, timing(clock))
  }
}

/** Whether a group around the element comes and goes with the round: then the element need not fade by itself. */
type Within = (el: string) => boolean

/**
 * What is unseen when a round starts and fades out when it ends. Something inside it that did the same would be twice
 * as pale on the way out: it stays as it is and goes back unseen.
 */
function comingAndGoing(timeline: Timeline, parents: Map<string, string>, { loop, fade }: Clock): Within {
  if (!loop || !fade) return () => false
  const { moved, seen, unseen, settings } = timeline
  const back = new Set([...moved, ...comers(timeline).map((comer) => comer.fader)])
  const does = (el: string): boolean => {
    const changes = seen.get(el)
    if (!changes) return back.has(el) && !settings.has(settingKey(el, 'opacity'))
    const sorted = [...changes].sort((a, b) => a.at - b.at)
    if (!sorted.length) return false
    return (unseen.has(el) || sorted[0]!.value === '1') && sorted.at(-1)!.value === '1'
  }
  return (el) => {
    for (let around = parents.get(el); around !== undefined; around = parents.get(around)) if (does(around)) return true
    return false
  }
}

/** The borders of the nodes with `mark` and `done`. */
function playBorders({ marks, done, borders }: Timeline, clock: Clock, sheet: Sheet, paint: Paint): void {
  for (const el of new Set([...marks.keys(), ...done.keys()])) {
    const spans = marks.get(el) ?? []
    const doneAt = done.get(el) ?? Infinity
    const own = borders.get(el) ?? paint('line')
    const colorAt = (time: number) =>
      spans.some(([a, b]) => time >= a && time < b) ? paint('accent') : time >= doneAt ? paint('green') : own
    const cuts = [...new Set([...spans.flat(), doneAt].filter(Number.isFinite))].sort((a, b) => a - b)
    const changes = cuts.map((at) => ({ at, value: colorAt(at + 1e-6), ramp: 0.2 }))
    sheet.play(el, track('stroke', own, changes, clock, clock.repaint), timing(clock))
  }
}

/** The scale it grows from, and the side that stays where it is. */
function growthFrom(side: string): { scale: string; origin: string } {
  if (side === 'center') return { scale: '0', origin: 'center' }
  if (side === 'left' || side === 'right') return { scale: '0 1', origin: `${side} center` }
  return { scale: '1 0', origin: `center ${side}` }
}

/** What is hidden at the end goes back to its place and size just before it comes back. */
const homeOf = (timeline: Timeline, el: string, value: string, { loop, total, repaint }: Clock): Change[] =>
  loop && isHidden(timeline, el) ? [{ at: total - repaint - 0.02, value, ramp: 0.02 }] : []

function playGrow({ el, fader, from, at, dur, ease }: Grow, timeline: Timeline, clock: Clock, sheet: Sheet): void {
  const { scale, origin } = growthFrom(from)
  const changes = [{ at, value: '1', ramp: dur, ease }, ...homeOf(timeline, fader, scale, clock)]
  const keyframes = track('scale', scale, changes, clock)
  sheet.play(el, keyframes, timing(clock), `transform-origin:${origin}`)
}

/** How far past its box an element is open once it is uncovered: a border and a shadow are not cut off. */
const PAST = '-40px'
/** The same along the way while it is being uncovered: no further than a border, so that the way takes all the time. */
const EDGE = '-2px'

/** The clips of an element: with nothing of it to be seen, for the side it is uncovered from, and when it has come. */
function coversFrom(side: string): { cover: string; there: string } {
  if (side === 'center') return { cover: 'inset(50%)', there: `inset(${EDGE})` }
  // top, right, bottom, left: the side across from where it begins is all the way in
  const far = { left: 1, right: 3, top: 2, bottom: 0 }[side] ?? 1
  const near = (far + 2) % 4
  const insets = (at: (i: number) => string) => `inset(${[0, 1, 2, 3].map(at).join(' ')})`
  return {
    cover: insets((i) => (i === far ? '100%' : i === near ? '0px' : PAST)),
    there: insets((i) => (i === far || i === near ? EDGE : PAST)),
  }
}

function playWipe({ el, from, at, dur, ease }: Wipe, timeline: Timeline, clock: Clock, sheet: Sheet): void {
  const { cover, there } = coversFrom(from)
  const changes = [
    { at, value: there, ramp: dur, ease },
    // then all that is around it: a shadow at the two ends of the way
    { at: at + dur, value: `inset(${PAST})`, ramp: 0.01 },
    ...homeOf(timeline, el, cover, clock),
  ]
  sheet.play(el, track('clip-path', cover, changes, clock), timing(clock))
}

function playFlows({ flows }: Timeline, clock: Clock, { find, sheet, paint, elId }: Stage): void {
  const { total, loop } = clock
  const part = (time: number) => Math.max(0, Math.min(1, Math.round((time / total) * 1000) / 1000))
  let count = 0
  for (const { hops, from, until, where } of flows)
    for (const hop of hops) {
      const found = find.edge(hop, where)
      if (!found) continue
      const id = elId(`dot${++count}`)
      const rounds = loop ? 'repeatCount="indefinite"' : 'fill="freeze"'
      const points = found.reverse ? '1;1;0;0' : '0;0;1;1'
      const t0 = part(from)
      const t1 = Math.max(t0, part(until))
      const motion = `dur="${short(total)}s" ${rounds} calcMode="linear" keyTimes="0;${t0};${t1};1" keyPoints="${points}"`
      sheet.dots.push(dotSvg({ pathEl: wireEl(found.edge), r: 4, motion, id }, paint))
      // on a short way it comes and goes faster
      const pace = Math.min(1, (until - from) / 0.13)
      const changes = [
        { at: from, value: '1', ramp: 0.05 * pace },
        { at: until - 0.08 * pace, value: '0', ramp: 0.08 * pace },
      ]
      sheet.play(id, track('opacity', '0', changes, clock), timing(clock, 'linear'))
    }
}

/** A halo behind something for the time of a step: it comes and goes in a moment. */
function playGlows({ glows }: Timeline, clock: Clock, stage: Stage): void {
  for (const { box, from, until, color } of glows) {
    const id = haloBehind(box, color, stage)
    const changes = [
      { at: from, value: '1', ramp: 0.3 },
      { at: Math.max(from + 0.3, until - 0.3), value: '0', ramp: 0.3 },
    ]
    stage.sheet.play(id, track('opacity', '0', changes, clock), timing(clock, 'linear'))
  }
}

/** The captions in the order of time, each until the next one; the same text twice in a row goes on. */
function spokenLines(says: Say[], { total, loop, fade }: Clock): Say[] {
  const lines = [...says].sort((a, b) => a.from - b.from)
  lines.forEach((line, i) => {
    line.until = lines[i + 1]?.from ?? (loop ? total - fade : total)
    line.last = i === lines.length - 1
  })
  const kept: Say[] = []
  lines.forEach((line, i) => {
    const same = i > 0 && lines[i - 1]!.text === line.text
    if (line.text === '') return
    if (same) Object.assign(kept.at(-1)!, { until: line.until, last: line.last })
    else kept.push(line)
  })
  return kept
}

function playCaptions({ says }: Timeline, clock: Clock, { width, height }: Canvas, { sheet, elId }: Stage): void {
  spokenLines(says, clock).forEach(({ text, from, until, last: open }, i) => {
    const id = elId(`say${i}`)
    sheet.captions.push(
      `<text id="${id}" class="cap" x="${short(width / 2)}" y="${short(height - 22)}">${esc(text)}</text>`,
    )
    // the last one of a round goes with all the rest, or stays to the end where nothing fades out; none goes before
    // it has come
    const last = clock.loop && !!open
    const goes = last ? clock.fade > 0 : clock.loop || until < clock.total
    const out = last ? { at: until, ramp: clock.fade } : { at: until - 0.25, ramp: 0.25 }
    const changes = [
      { at: from, value: '1', ramp: 0.25 },
      ...(goes ? [{ ...out, at: Math.max(out.at, from + 0.25), value: '0' }] : []),
    ]
    sheet.play(id, track('opacity', '0', changes, clock), timing(clock, 'linear'))
  })
}

/** How long before the end of a round a property goes back; `move` and its like wait for the next one, unseen. */
const backIn = (prop: string, { fade, repaint }: Clock) => (prop === 'opacity' ? fade : isMove(prop) ? 0 : repaint)

/** Plays the steps, all in one round. */
/** When the last thing a step began has come to rest: a step with a short `hold` is over before that. */
function restsAt({ seen, settings, draws, grows, wipes, marks, done, says, flows, glows }: Timeline): number {
  const changes = [...seen.values(), ...[...settings.values()].map((setting) => setting.changes)].flat()
  return Math.max(
    0,
    ...changes.map((change) => change.at + change.ramp),
    // the head of a drawn line comes a moment after it
    ...[...draws.values()].flat().map((draw) => draw.at + draw.dur + 0.03),
    ...[...grows, ...wipes].map((grow) => grow.at + grow.dur),
    // a mark comes and goes in 0.2 s; that of the last step does not go
    ...[...marks.values()]
      .flat(2)
      .filter(Number.isFinite)
      .map((at) => at + 0.2),
    ...[...done.values()].map((at) => at + 0.2),
    ...says.map((say) => say.from + 0.25),
    ...flows.map((flow) => flow.until),
    // a halo comes and goes in 0.3 s each, however short its step is
    ...glows.map((glow) => Math.max(glow.from + 0.6, glow.until)),
  )
}

export function playSteps(
  d: Obj,
  timeline: Timeline,
  diagram: Diagram,
  frames: Frame[],
  followers: Follower[],
  parents: Map<string, string>,
  canvas: Canvas,
  stage: Stage,
): Playing {
  const { sheet, paint } = stage
  followEnds(timeline, diagram)
  followNodes(timeline, frames)
  followAnchors(timeline, followers)
  const clock = clockFor(d, timeline.last, restsAt(timeline), stage)
  playDraws(timeline, clock, stage)
  hideMovedAtEnd(timeline, clock)
  const within = comingAndGoing(timeline, parents, clock)
  playReturns(timeline, within, clock, stage)
  playSeen(timeline, within, clock, stage)
  playBorders(timeline, clock, sheet, paint)
  for (const grow of timeline.grows) playGrow(grow, timeline, clock, sheet)
  for (const wipe of timeline.wipes) playWipe(wipe, timeline, clock, sheet)
  for (const { el, of, prop, initial, changes } of timeline.settings.values()) {
    const home = isMove(prop) ? homeOf(timeline, of, initial, clock) : []
    const keyframes = track(prop, initial, [...changes, ...home], clock, backIn(prop, clock))
    // a second rule for the opacity of one element goes around it: the two count together
    if (prop === 'opacity') sheet.fade(el, keyframes, timing(clock))
    else sheet.play(el, keyframes, timing(clock))
  }
  playFlows(timeline, clock, stage)
  playGlows(timeline, clock, stage)
  playCaptions(timeline, clock, canvas, stage)
  return { seconds: clock.total, plays: clock.loop ? 'loop' : 'once' }
}
