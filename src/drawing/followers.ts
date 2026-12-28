/**
 * What nobody names in a step goes along with what it belongs to: an edge with its ends, a frame with its nodes, a
 * shape with what it hangs on.
 */
import type { Change } from './clock.js'
import type { Frame } from './groups.js'
import type { Diagram } from './ranks.js'
import type { Follower } from './shapes.js'
import { appear, vanish, type Timeline } from './timeline.js'

/** Whether something is there at a time: from the start, unless the first thing said about it is that it is shown. */
function thereAt(seen: Map<string, Change[]>, el: string): (time: number) => boolean {
  const changes = [...(seen.get(el) ?? [])].sort((a, b) => a.at - b.at)
  const first = changes[0]?.value === '1' ? '0' : '1'
  return (time) => (changes.findLast((change) => change.at <= time)?.value ?? first) === '1'
}

/** `el` is there when all of `ends` are: it comes after them and goes with the first that goes. */
function follow(timeline: Timeline, el: string, ends: string[]): void {
  const { seen } = timeline
  const there = ends.map((end) => thereAt(seen, end))
  const times = [...new Set(ends.flatMap((end) => (seen.get(end) ?? []).map((change) => change.at)))]
  let was = there.every((at) => at(-1))
  for (const time of times.sort((a, b) => a - b)) {
    const now = there.every((at) => at(time))
    if (now && !was) appear(timeline, el, time + 0.15)
    if (!now && was) vanish(timeline, el, time)
    was = now
  }
}

/** An edge nobody named is there when both its ends are. */
export function followEnds(timeline: Timeline, { nodes, edges }: Diagram): void {
  const named = new Set([...timeline.seen.keys(), ...timeline.draws.keys()])
  for (const e of edges.values())
    if (!named.has(e.el)) follow(timeline, e.el, [nodes.get(e.from)!.el, nodes.get(e.to)!.el])
}

/**
 * A shape that hangs on nodes or frames is there when they are, unless a step says when it comes or goes (show, hide,
 * draw, grow). Frames have their times by now.
 */
export function followAnchors(timeline: Timeline, followers: Follower[]): void {
  const named = new Set([
    ...timeline.seen.keys(),
    ...timeline.draws.keys(),
    ...timeline.grows.map((grow) => grow.fader),
  ])
  for (const { el, of } of followers) if (!named.has(el)) follow(timeline, el, of)
}

/** A frame nobody named comes with what is inside. */
export function showWithNodes(timeline: Timeline, frames: Frame[]): void {
  const { seen, firstShown } = timeline
  const shownAt = (els: string[]) => els.flatMap((el) => firstShown.get(el) ?? [])
  for (const frame of frames) {
    if (seen.has(frame.el)) continue
    const times = shownAt(frame.of.map((n) => n.el))
    if (times.length) appear(timeline, frame.el, Math.min(...times))
  }
}
