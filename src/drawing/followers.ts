/** What nobody names in a step goes along with what it belongs to: an edge with its ends, a frame with its nodes. */
import type { Change } from './clock.js'
import type { Frame } from './groups.js'
import type { Diagram } from './ranks.js'
import { appear, vanish, type Timeline } from './timeline.js'

/** Whether something is there at a time: from the start, unless the first thing said about it is that it is shown. */
function thereAt(seen: Map<string, Change[]>, el: string): (time: number) => boolean {
  const changes = [...(seen.get(el) ?? [])].sort((a, b) => a.at - b.at)
  const first = changes[0]?.value === '1' ? '0' : '1'
  return (time) => (changes.findLast((change) => change.at <= time)?.value ?? first) === '1'
}

/** An edge nobody named is there when both its ends are: it comes after them and goes with the first that goes. */
export function followEnds(timeline: Timeline, { nodes, edges }: Diagram): void {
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
export function showWithNodes(timeline: Timeline, frames: Frame[]): void {
  const { seen, firstShown } = timeline
  const shownAt = (els: string[]) => els.flatMap((el) => firstShown.get(el) ?? [])
  for (const frame of frames) {
    if (seen.has(frame.el)) continue
    const times = shownAt(frame.of.map((n) => n.el))
    if (times.length) appear(timeline, frame.el, Math.min(...times))
  }
}
