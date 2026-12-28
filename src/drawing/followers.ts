/**
 * What nobody names in a step goes along with what it belongs to: an edge with its ends, a frame with its nodes, a
 * shape with what it hangs on.
 */
import type { Frame } from './groups.js'
import type { Diagram } from './ranks.js'
import type { Follower } from './shapes.js'
import { appear, comers, vanish, type Timeline } from './timeline.js'

/** When something begins to grow or to be uncovered for the first time: until then nothing of it is to be seen. */
const growsAt = (timeline: Timeline, el: string): number[] => {
  const times = comers(timeline)
    .filter((comer) => comer.fader === el)
    .map((comer) => comer.at)
  return times.length ? [Math.min(...times)] : []
}

/** Whether something is there at a time: from the start, unless the first thing said is that it is shown or grows. */
function thereAt(timeline: Timeline, el: string): (time: number) => boolean {
  const changes = [...(timeline.seen.get(el) ?? [])].sort((a, b) => a.at - b.at)
  const first = timeline.unseen.has(el) || changes[0]?.value === '1' ? '0' : '1'
  const [grown = -Infinity] = growsAt(timeline, el)
  return (time) => time >= grown && (changes.findLast((change) => change.at <= time)?.value ?? first) === '1'
}

interface Following {
  /** Whether all it belongs to has to be there, or one of them is enough. */
  needs: 'all' | 'one'
  /** Seconds it comes after them. */
  after: number
}

/** `el` comes and goes with `others`. */
function follow(timeline: Timeline, el: string, others: string[], { needs, after }: Following): void {
  const each = others.map((other) => thereAt(timeline, other))
  const there = (time: number) => (needs === 'all' ? each.every((at) => at(time)) : each.some((at) => at(time)))
  const changesOf = (other: string) => (timeline.seen.get(other) ?? []).map((change) => change.at)
  const times = new Set(others.flatMap((other) => [...changesOf(other), ...growsAt(timeline, other)]))
  let [was, came] = [there(-1), -Infinity]
  for (const time of [...times].sort((a, b) => a - b)) {
    const now = there(time)
    if (now && !was) appear(timeline, el, (came = time + after))
    // it comes a moment after the others. When one of them goes in that moment, it does not come at all
    if (!now && was && time < came) {
      timeline.seen.get(el)!.pop()
      timeline.unseen.add(el)
    } else if (!now && was) vanish(timeline, el, time)
    was = now
  }
}

/** What a step says when it comes or goes: with show, hide, draw, grow or wipe. */
const namedIn = (timeline: Timeline): Set<string> =>
  new Set([...timeline.seen.keys(), ...timeline.draws.keys(), ...comers(timeline).map((comer) => comer.fader)])

const WITH_ALL: Following = { needs: 'all', after: 0.15 }

/** An edge nobody named is there when both its ends are. */
export function followEnds(timeline: Timeline, { nodes, edges }: Diagram): void {
  const named = namedIn(timeline)
  for (const e of edges.values())
    if (!named.has(e.el)) follow(timeline, e.el, [nodes.get(e.from)!.el, nodes.get(e.to)!.el], WITH_ALL)
}

/** A shape nobody named that hangs on nodes or frames is there when they are. Frames have their times by now. */
export function followAnchors(timeline: Timeline, followers: Follower[]): void {
  const named = namedIn(timeline)
  for (const { el, of } of followers) if (!named.has(el)) follow(timeline, el, of, WITH_ALL)
}

/** A frame nobody named is there while one of its nodes is. */
export function followNodes(timeline: Timeline, frames: Frame[]): void {
  const named = namedIn(timeline)
  for (const { el, of } of frames)
    if (!named.has(el))
      follow(
        timeline,
        el,
        of.map((n) => n.el),
        { needs: 'one', after: 0 },
      )
}
