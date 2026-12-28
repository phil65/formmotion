/** The files agents wrote in the trial, each with the SVG and the messages it gave then. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { factsOf } from '../src/cli.js'
import { compile } from '../src/drawing/compile.js'
import { drawingOf } from '../src/source.js'

const ROOT = join(import.meta.dir, '..')
const read = (...parts: string[]) => readFileSync(join(ROOT, ...parts), 'utf8')

export interface Fixture {
  /** `drawings/arch-draw` */
  name: string
  file: string
}

export const fixtures = (folder: string): Fixture[] =>
  readdirSync(join(ROOT, 'fixtures', folder))
    .filter((file) => /\.draw\.(yaml|ts)$/.test(file))
    .sort()
    .map((file) => ({ name: `${folder}/${file.replace(/\.draw\.\w+$/, '')}`, file: `${folder}/${file}` }))

export const expected = ({ name }: Fixture) => ({
  svg: read('fixtures', `${name}.svg`),
  said: read('fixtures', `${name}.txt`),
})

/** What the command prints for it, without the path. */
export async function made({ file }: Fixture): Promise<{ svg: string | undefined; said: string }> {
  const data = await drawingOf({ name: file.split('/').at(-1)!, text: read('fixtures', file) })
  const result = compile(data)
  const { svg, errors, warnings } = result
  const lines = [...warnings.map((text) => `warning: ${text}`), ...errors.map((text) => `error: ${text}`)]
  if (svg) lines.push(`ok: ${factsOf(result)}`)
  return { svg, said: `${lines.join('\n')}\n` }
}
