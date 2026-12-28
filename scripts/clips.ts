/** Writes the snapshots of the clips in `fixtures/clips` again: three frames of each, as the sandbox gives them. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { framesOf } from '../src/clip/check.js'
import { clipProgram } from '../src/clip/program.js'

const FOLDER = join(import.meta.dir, '..', 'fixtures', 'clips')

/** The first frame, one in the middle and the last. */
export const moments = (frames: readonly string[]) => [0, Math.floor(frames.length / 2), frames.length - 1]

export async function snapshot(file: string): Promise<string> {
  const program = await clipProgram({ name: file, text: readFileSync(join(FOLDER, file), 'utf8') })
  const frames = await framesOf(program)
  const { size, seconds, fps } = program.clip
  const head = `${size[0]} x ${size[1]}, ${seconds} s at ${fps} fps, ${frames.length} frames`
  return [head, ...moments(frames).map((i) => `--- frame ${i}\n${frames[i]}`)].join('\n') + '\n'
}

export const clips = () =>
  readdirSync(FOLDER)
    .filter((file) => /\.clip\.js$/.test(file))
    .sort()

if (import.meta.main)
  for (const file of clips()) {
    writeFileSync(join(FOLDER, file.replace('.clip.js', '.txt')), await snapshot(file))
    console.log(file)
  }
