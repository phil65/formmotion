/**
 * A clip as a program: `export const clip = { size: [1280, 720], seconds: 8, fps: 30 }` and
 * `export function frame(t)`, which gives the picture of the moment t (seconds) as one SVG, as text.
 */
import { rollOf } from '../dice.js'
import { HOST } from '../host.js'
import { CodeError } from '../sandbox/code.js'
import { generatorOf, type Generator } from '../sandbox/generator.js'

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
const EXAMPLE = 'export const clip = { size: [1280, 720], seconds: 8, fps: 30 }'
const CALL = `
export default function __frames(times) {
  if (typeof frame !== 'function') throw new Error('there is no function "frame": write export function frame(t) { return \`<svg …>…</svg>\` }')
  return times.map((t) => frame(t))
}`

const isSize = (value: unknown): value is [number, number] =>
  Array.isArray(value) && value.length === 2 && value.every((side) => Number.isInteger(side) && side > 0)

function clipOf(given: unknown): Clip {
  const { size, seconds, fps = 30 } = (given ?? {}) as Partial<Record<keyof Clip, unknown>>
  if (given === undefined) throw new FrameError(`there is no "clip": write ${EXAMPLE}`, undefined)
  if (!isSize(size)) throw new FrameError(`clip.size is the width and height in whole px: ${EXAMPLE}`, undefined)
  if (typeof seconds !== 'number' || !(seconds > 0))
    throw new FrameError(`clip.seconds is how long the clip runs, more than 0: ${EXAMPLE}`, undefined)
  if (typeof fps !== 'number' || !(fps >= 1 && fps <= 120))
    throw new FrameError(`clip.fps is the frames in a second, from 1 to 120: ${EXAMPLE}`, undefined)
  if (seconds * fps > MOST_FRAMES)
    throw new FrameError(`${seconds} s at ${fps} fps are more than ${MOST_FRAMES} frames: make it shorter`, undefined)
  return { size, seconds, fps }
}

const timesOf = ({ seconds, fps }: Clip) => [
  ...Array.from({ length: Math.round(seconds * fps) }, (_, i) => i / fps),
  seconds,
]

const failed = (error: unknown, t?: number) =>
  error instanceof CodeError ? new FrameError(error.message, error.line, t) : (error as Error)

async function batch(generator: Generator, seed: string, times: readonly number[]): Promise<unknown[]> {
  try {
    return (await generator.make(times, rollOf(seed))) as unknown[]
  } catch (error) {
    if (times.length === 1 || !(error instanceof CodeError) || error.kind === 'read') throw failed(error, times[0])
    // One of them failed: each alone says which.
    const frames: unknown[] = []
    for (const t of times) frames.push(...(await batch(generator, seed, [t])))
    return frames
  }
}

export async function clipProgram({ name, text }: { name: string; text: string }): Promise<ClipProgram> {
  let generator: Generator
  let clip: Clip
  try {
    generator = generatorOf(text + CALL, { ...LIMITS, functions: HOST })
    clip = clipOf((await generator.constants(['clip'])).clip)
  } catch (error) {
    throw failed(error)
  }
  const frames = async (times: readonly number[]) => {
    const all: unknown[] = []
    for (let at = 0; at < times.length; at += BATCH)
      all.push(...(await batch(generator, name, times.slice(at, at + BATCH))))
    return all
  }
  return { clip, times: timesOf(clip), frames }
}
