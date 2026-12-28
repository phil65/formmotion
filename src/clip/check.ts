/** Every frame of a clip, looked at before anybody renders it. */
import { type ClipProgram, FrameError } from './program.js'

const BROKEN = /NaN|undefined|Infinity/
/** A frame stands still: what moves by itself in an SVG never gets the time to. */
const MOVING = /<animate|<set[\s>]|@keyframes|<script/

const at = (t: number) => `frame(${Math.round(t * 1000) / 1000})`

function wrongWith(frame: unknown, t: number): string | undefined {
  if (typeof frame !== 'string' || !frame.trimStart().startsWith('<svg')) {
    const got = typeof frame === 'string' ? JSON.stringify(frame.slice(0, 40)) : typeof frame
    return `${at(t)} gives ${got}: it must give text that starts with <svg`
  }
  const broken = BROKEN.exec(frame)
  if (broken) {
    const around = frame.slice(Math.max(0, broken.index - 60), broken.index + broken[0].length + 20)
    return `${at(t)} contains "${broken[0]}": …${around}… A number was missing where it was computed`
  }
  const moving = MOVING.exec(frame)
  if (moving)
    return `${at(t)} contains "${moving[0]}": a frame is a still picture, so compute everything from t and leave animations and scripts out`
  return undefined
}

/** All frames of a clip, as texts; throws a `FrameError` for the first that is none. */
export async function framesOf(program: ClipProgram): Promise<string[]> {
  const frames = await program.frames(program.times)
  frames.forEach((frame, i) => {
    const wrong = wrongWith(frame, program.times[i]!)
    if (wrong) throw new FrameError(wrong, undefined, program.times[i])
  })
  return frames as string[]
}
