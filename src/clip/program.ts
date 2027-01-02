/**
 * A clip as a program: `export const clip = { size: [1280, 720], seconds: 8, fps: 30 }` and
 * `export function frame(t)`, which gives the picture of the moment t (seconds) as one SVG, as text.
 */
import { CodeError, type Generator, generatorOf } from 'madmanscript'
import { rollOf } from '../dice.js'
import { HOST } from '../host.js'

export interface Clip {
  size: [number, number]
  seconds: number
  fps: number
}

export interface ClipProgram {
  clip: Clip
  /** The times of its frames: one every 1/fps from 0, and the end. */
  times: number[]
  /** What `frame` gives for these times; throws a `FrameError` for the first that fails. */
  frames(times: readonly number[]): Promise<unknown[]>
}

/** `frame(t)` failed or cannot be read: `line` is in the clip's file. */
export class FrameError extends Error {
  constructor(
    message: string,
    readonly line: number | undefined,
    readonly t?: number,
  ) {
    super(message)
  }
}

const LIMITS = { timeout: 10_000, most: 32_000_000 }
/** Frames of one run: the program starts once for all of them. */
const BATCH = 30
const MOST_FRAMES = 20_000
const MAX_SIZE = 8192
const EXAMPLE = 'export const clip = { size: [1280, 720], seconds: 8, fps: 30 }'
const NO_FRAME = 'there is no function "frame": write export function frame(t) { return `<svg …>…</svg>` }'
const NO_DEFAULT = `a clip has no "export default": write ${EXAMPLE} and export function frame(t) { return \`<svg …>…</svg>\` }`
const CALL = `
export default function __frames(times) { return typeof frame === 'function' ? times.map((t) => frame(t)) : null }`

const isSize = (value: unknown): value is [number, number] =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((side) => Number.isInteger(side) && side > 0 && side <= MAX_SIZE)

function clipOf(given: unknown): Clip {
  const { size, seconds, fps = 30 } = (given ?? {}) as Partial<Record<keyof Clip, unknown>>
  if (given === undefined) throw new FrameError(`there is no "clip": write ${EXAMPLE}`, undefined)
  if (!isSize(size))
    throw new FrameError(
      `clip.size is the width and height in whole px, at most ${MAX_SIZE} each: ${EXAMPLE}`,
      undefined,
    )
  if (typeof seconds !== 'number' || !(seconds > 0) || !Number.isFinite(seconds))
    throw new FrameError(`clip.seconds is how long the clip runs, more than 0: ${EXAMPLE}`, undefined)
  if (typeof fps !== 'number' || !(fps >= 1 && fps <= 120))
    throw new FrameError(`clip.fps is the frames in a second, from 1 to 120: ${EXAMPLE}`, undefined)
  if (seconds * fps > MOST_FRAMES)
    throw new FrameError(`${seconds} s at ${fps} fps are more than ${MOST_FRAMES} frames: make it shorter`, undefined)
  return { size, seconds, fps }
}

const timesOf = ({ seconds, fps }: Clip) => [
  ...Array.from({ length: Math.max(1, Math.round(seconds * fps)) }, (_, i) => i / fps),
  seconds,
]

const failed = (error: unknown, t?: number) =>
  error instanceof CodeError ? new FrameError(error.message, error.line, t) : (error as Error)

/** What `frame` gives for these times in one run; nothing when the file has no such function. */
const once = async (generator: Generator, seed: string, times: readonly number[]) =>
  (await generator.make(times, rollOf(seed))) as unknown[] | null

interface BatchResult {
  frames: unknown[] | null
  split: boolean
}

/** One run for all of them; when that fails, each half by itself, so that the first frame that fails says so. */
async function batch(generator: Generator, seed: string, times: readonly number[]): Promise<BatchResult> {
  try {
    return { frames: await once(generator, seed, times), split: false }
  } catch (error) {
    if (times.length === 1 || !(error instanceof CodeError) || error.kind === 'read') throw failed(error, times[0])
    const half = Math.ceil(times.length / 2)
    const first = await batch(generator, seed, times.slice(0, half))
    const second = await batch(generator, seed, times.slice(half))
    return { frames: first.frames && second.frames && [...first.frames, ...second.frames], split: true }
  }
}

/** All frames, in runs of `BATCH`; of half as many after a run that took too long or had to be halved. */
async function inBatches(generator: Generator, seed: string, times: readonly number[]): Promise<unknown[]> {
  const all: unknown[] = []
  let size = BATCH
  while (all.length < times.length) {
    const began = performance.now()
    const { frames, split } = await batch(generator, seed, times.slice(all.length, all.length + size))
    if (frames === null) throw new FrameError(NO_FRAME, undefined)
    all.push(...frames)
    if (split || performance.now() - began > LIMITS.timeout) size = Math.max(1, Math.ceil(size / 2))
  }
  return all
}

export async function clipProgram({ name, text }: { name: string; text: string }): Promise<ClipProgram> {
  let generator: Generator
  let clip: Clip
  try {
    generator = generatorOf(text + CALL, { ...LIMITS, functions: HOST })
    clip = clipOf((await generator.constants(['clip'])).clip)
  } catch (error) {
    if (error instanceof CodeError && /Duplicate export 'default'/.test(error.message))
      throw new FrameError(NO_DEFAULT, undefined)
    throw failed(error)
  }
  return { clip, times: timesOf(clip), frames: (times) => inBatches(generator, name, times) }
}
