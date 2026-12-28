/** Turns the timeline of the steps into animations, all on one clock. */
import type { Canvas } from './canvas.js'
import { clockFor, FADE, REPAINT, timing, track, type Change, type Clock } from './clock.js'
import type { Frame } from './groups.js'
import type { Obj } from './input.js'
import type { Playing } from './motion.js'
import type { Diagram } from './ranks.js'
import { dotSvg, type Sheet, type Stage } from './sheet.js'
import { wireEl } from './targets.js'
import { esc, short } from './text.js'
import type { Paint } from './theme.js'
import { appear, isHidden, isMove, settingKey, vanish, type Grow, type Say, type Timeline } from './timeline.js'

/** Whether something is there at a time: from the start, unless the first thing said about it is that it is shown. */
function thereAt(seen: Map<string, Change[]>, el: string): (time: number) => boolean {
  const changes = [...(seen.get(el) ?? [])].sort((a, b) => a.at - b.at)
  const first = changes[0]?.value === '1' ? '0' : '1'
  return (time) => (changes.findLast((change) => change.at <= time)?.value ?? first) === '1'
}

/** An edge nobody named is there when both its ends are: it comes after them and goes with the first that goes. */
function followEnds(timeline: Timeline, { nodes, edges }: Diagram): void {
  const { seen, draws } = timeline
  const named = new Set([...seen.keys(), ...draws.keys()])
  for (const e of edges.values()) {
    if (named.has(e.el)) continue
    const ends = [nodes.get(e.from)!.el, nodes.get(e.to)!.el]
    const there = ends.map((el) => thereAt(seen, el))
    const times = [...new Set(ends.flatMap((el) => (seen.get(el) ?? []).map((change) => change.at)))]
    let was = there.every((at) => at(-1))
    for (const time of times.sort((a, b) => a - b)) {
      const now = there.every((at) => at(time))
      if (now && !was) appear(timeline, e.el, time + 0.15)
      if (!now && was) vanish(timeline, e.el, time)
      was = now
    }
  }
}

/** A frame nobody named comes with what is inside. */
function showWithNodes(timeline: Timeline, frames: Frame[]): void {
  const { seen, firstShown } = timeline
  const shownAt = (els: string[]) => els.flatMap((el) => firstShown.get(el) ?? [])
  for (const frame of frames) {
    if (seen.has(frame.el)) continue
    const times = shownAt(frame.of.map((n) => n.el))
    if (times.length) appear(timeline, frame.el, Math.min(...times))
  }
}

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
function hideMovedAtEnd(timeline: Timeline, { loop, total }: Clock): void {
  if (!loop) return
  for (const el of new Set([...timeline.moved, ...timeline.grows.map((grow) => grow.fader)])) {
    const changes = [...(timeline.seen.get(el) ?? [])].sort((a, b) => a.at - b.at)
    if (changes[0]?.value === '0' && changes.at(-1)!.value === '1') vanish(timeline, el, total - FADE)
  }
}

/** What moved or grew fades out at the end of a loop and is back in place when the next one starts. */
function playReturns({ moved, grows, seen, settings }: Timeline, clock: Clock, { sheet, opacityOf }: Stage): void {
  if (!clock.loop) return
  const { total } = clock
  const [here, gone] = [short((0.3 / total) * 100), short(((total - FADE) / total) * 100)]
  for (const el of new Set([...moved, ...grows.map((g) => g.fader)]))
    if (!seen.has(el) && !settings.has(settingKey(el, 'opacity')))
      sheet.fade(el, `0%{opacity:0}${here}%,${gone}%{opacity:${opacityOf(el)}}100%{opacity:0}`, timing(clock, 'linear'))
}

function playSeen({ seen, settings }: Timeline, clock: Clock, { sheet, opacityOf }: Stage): void {
  for (const [el, changes] of seen) {
    // a shape that is written as unseen is one to be shown
    // with `set: {opacity}` on it too, that one says how much and this one only whether
    const own = settings.has(settingKey(el, 'opacity')) ? '1' : opacityOf(el)
    const full = Number(own) === 0 ? '1' : own
    const sorted = changes
      .map((change) => (change.value === '1' ? { ...change, value: full } : change))
      .sort((a, b) => a.at - b.at)
    // there from the start: once hidden, it comes back when the rest has faded out
    const keyframes =
      sorted[0]!.value === '0'
        ? track('opacity', full, sorted, clock, REPAINT)
        : track('opacity', '0', sorted, clock, FADE)
    sheet.fade(el, keyframes, timing(clock))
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
    sheet.play(el, track('stroke', own, changes, clock, REPAINT), timing(clock))
  }
}

/** The scale it grows from, and the side that stays where it is. */
function growthFrom(side: string): { scale: string; origin: string } {
  if (side === 'center') return { scale: '0', origin: 'center' }
  if (side === 'left' || side === 'right') return { scale: '0 1', origin: `${side} center` }
  return { scale: '1 0', origin: `center ${side}` }
}

/** What is hidden at the end goes back to its place and size just before it comes back. */
const homeOf = (timeline: Timeline, el: string, value: string, { loop, total }: Clock): Change[] =>
  loop && isHidden(timeline, el) ? [{ at: total - REPAINT - 0.02, value, ramp: 0.02 }] : []

function playGrow({ el, fader, from, at, dur, ease }: Grow, timeline: Timeline, clock: Clock, sheet: Sheet): void {
  const { scale, origin } = growthFrom(from)
  const changes = [{ at, value: '1', ramp: dur, ease }, ...homeOf(timeline, fader, scale, clock)]
  const keyframes = track('scale', scale, changes, clock)
  sheet.play(el, keyframes, timing(clock), `transform-origin:${origin}`)
}

function playFlows({ flows }: Timeline, clock: Clock, { find, sheet, paint, elId }: Stage): void {
  const { total, loop } = clock
  const part = (time: number) => Math.round((time / total) * 1000) / 1000
  let count = 0
  for (const { hops, from, until, where } of flows)
    for (const hop of hops) {
      const found = find.edge(hop, where)
      if (!found) continue
      const id = elId(`dot${++count}`)
      const rounds = loop ? 'repeatCount="indefinite"' : 'fill="freeze"'
      const points = found.reverse ? '1;1;0;0' : '0;0;1;1'
      const motion = `dur="${short(total)}s" ${rounds} calcMode="linear" keyTimes="0;${part(from)};${part(until)};1" keyPoints="${points}"`
      sheet.dots.push(dotSvg({ pathEl: wireEl(found.edge), r: 4, motion, id }, paint))
      const changes = [
        { at: from, value: '1', ramp: 0.05 },
        { at: until - 0.08, value: '0', ramp: 0.08 },
      ]
      sheet.play(id, track('opacity', '0', changes, clock), timing(clock, 'linear'))
    }
}

/** The captions in the order of time, each until the next one; the same text twice in a row goes on. */
function spokenLines(says: Say[], { total, loop }: Clock): Say[] {
  const lines = [...says].sort((a, b) => a.from - b.from)
  lines.forEach((line, i) => (line.until = lines[i + 1]?.from ?? (loop ? total - FADE : total)))
  const kept: Say[] = []
  lines.forEach((line, i) => {
    const same = i > 0 && lines[i - 1]!.text === line.text
    if (line.text === '') return
    if (same) kept.at(-1)!.until = line.until
    else kept.push(line)
  })
  return kept
}

function playCaptions({ says }: Timeline, clock: Clock, { width, height }: Canvas, { sheet, elId }: Stage): void {
  spokenLines(says, clock).forEach(({ text, from, until }, i) => {
    const id = elId(`say${i}`)
    sheet.captions.push(
      `<text id="${id}" class="cap" x="${short(width / 2)}" y="${short(height - 22)}">${esc(text)}</text>`,
    )
    const goes = clock.loop || until < clock.total
    const changes = [
      { at: from, value: '1', ramp: 0.25 },
      ...(goes ? [{ at: until - 0.25, value: '0', ramp: 0.25 }] : []),
    ]
    sheet.play(id, track('opacity', '0', changes, clock), timing(clock, 'linear'))
  })
}

/** How long before the end of a round a property goes back; `move` and its like wait for the next one, unseen. */
const backIn = (prop: string) => (prop === 'opacity' ? FADE : isMove(prop) ? 0 : REPAINT)

/** Plays the steps, all in one round. */
export function playSteps(
  d: Obj,
  timeline: Timeline,
  diagram: Diagram,
  frames: Frame[],
  canvas: Canvas,
  stage: Stage,
): Playing {
  const { sheet, paint } = stage
  const clock = clockFor(d, timeline.last, stage)
  followEnds(timeline, diagram)
  showWithNodes(timeline, frames)
  playDraws(timeline, clock, stage)
  hideMovedAtEnd(timeline, clock)
  playReturns(timeline, clock, stage)
  playSeen(timeline, clock, stage)
  playBorders(timeline, clock, sheet, paint)
  for (const grow of timeline.grows) playGrow(grow, timeline, clock, sheet)
  for (const { el, of, prop, initial, changes } of timeline.settings.values()) {
    const home = isMove(prop) ? homeOf(timeline, of, initial, clock) : []
    const keyframes = track(prop, initial, [...changes, ...home], clock, backIn(prop))
    // a second rule for the opacity of one element goes around it: the two count together
    if (prop === 'opacity') sheet.fade(el, keyframes, timing(clock))
    else sheet.play(el, keyframes, timing(clock))
  }
  playFlows(timeline, clock, stage)
  playCaptions(timeline, clock, canvas, stage)
  return { seconds: clock.total, plays: clock.loop ? 'loop' : 'once' }
}
