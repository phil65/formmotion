/** What the steps ask for, in seconds from the start of the loop: read by `steps.ts`, played by `play-steps.ts`. */
import type { Box } from './box.js'
import type { Change } from './clock.js'
import { append } from './sheet.js'
import type { Hop } from './specs.js'
import type { Target } from './targets.js'

export interface Draw {
  target: Target
  at: number
  dur: number
  ease?: string
}
export interface Grow {
  /** The element that grows, and the one that fades out at the end. */
  el: string
  fader: string
  from: string
  at: number
  dur: number
  ease?: string
}
/** Something that is uncovered from one side. */
export interface Wipe {
  el: string
  /** The same element: the one that fades out at the end. */
  fader: string
  from: string
  at: number
  dur: number
  ease?: string
}
/** One property of one element, changed by `move` and `set`. */
export interface Setting {
  el: string
  /** The thing this is about: `el` may be the element around its `origin`, or its border. */
  of: string
  prop: string
  initial: string
  changes: Change[]
}
export interface Flow {
  hops: Hop[]
  from: number
  until: number
  where: string
}
/** A halo behind something, for a while. */
export interface Glow {
  box: Box
  from: number
  until: number
  color?: unknown
}
export interface Say {
  text: string
  from: number
  until: number
  /** Nothing is said after it: it stays to the end of the round. */
  last?: boolean
}

/** The maps are by element; their order is the order of the animations. */
export interface Timeline {
  /** Opacity 1 and 0. */
  seen: Map<string, Change[]>
  /** Not there when a round starts, whatever is said first about it: what follows others that are not there. */
  unseen: Set<string>
  draws: Map<string, Draw[]>
  grows: Grow[]
  wipes: Wipe[]
  /** The spans in which a border has the accent colour, and the moment from which it is green. */
  marks: Map<string, [number, number][]>
  done: Map<string, number>
  /** The colour each of those borders has by itself. */
  borders: Map<string, string>
  /** By `settingKey`. */
  settings: Map<string, Setting>
  moved: Set<string>
  flows: Flow[]
  glows: Glow[]
  says: Say[]
  /** When the last step is over. */
  last: number
}

export const newTimeline = (): Timeline => ({
  seen: new Map(),
  unseen: new Set(),
  draws: new Map(),
  grows: [],
  wipes: [],
  marks: new Map(),
  done: new Map(),
  borders: new Map(),
  settings: new Map(),
  moved: new Set(),
  flows: [],
  glows: [],
  says: [],
  last: 0,
})

/** What has no size or nothing to see of it until its moment: the elements that grow or are uncovered. */
export const comers = ({ grows, wipes }: Timeline): { fader: string; at: number }[] => [...grows, ...wipes]

export const settingKey = (el: string, prop: string) => `${el}|${prop}`

/** There from the start, and hidden when the steps are over. */
export function isHidden({ seen, unseen }: Timeline, el: string): boolean {
  const changes = [...(seen.get(el) ?? [])].sort((a, b) => a.at - b.at)
  if (!changes.length) return unseen.has(el)
  return changes[0]!.value === '0' && changes.at(-1)!.value === '0'
}

/** `translate`, `scale` and `rotate` go back only when the next round starts, unseen. */
export const isMove = (prop: string) => ['translate', 'scale', 'rotate'].includes(prop)

export const appear = ({ seen }: Timeline, el: string, at: number, ramp = 0.4) =>
  append(seen, el, { at, value: '1', ramp })

export const vanish = ({ seen }: Timeline, el: string, at: number) => append(seen, el, { at, value: '0', ramp: 0.4 })
