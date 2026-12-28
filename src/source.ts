/** From a file to the data of a drawing: YAML as it stands, a program by running it, a `kind:` file through its kind. */
import { parse } from 'yaml'
import { rollOf } from './dice.js'
import { generatorOf } from './sandbox/generator.js'

export interface Given {
  /** The file's name: its ending says what it is, and it is the seed of the dice. */
  name: string
  text: string
}

export interface SourceOptions {
  /** What a program gets as its input. */
  input?: unknown
  /** The source of a kind by its name; nothing when there is none. */
  kind?: (name: string) => string | undefined
}

const LIMITS = { timeout: 5000, most: 2_000_000 }
const isProgram = (name: string) => /\.(ts|js|mjs)$/.test(name)
const isMap = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const run = (source: string, input: unknown, seed: string) => generatorOf(source, LIMITS).make(input, rollOf(seed))

export async function drawingOf({ name, text }: Given, options: SourceOptions = {}): Promise<unknown> {
  const data: unknown = isProgram(name) ? await run(text, options.input ?? {}, name) : parse(text)
  if (!isMap(data) || typeof data.kind !== 'string') return data
  const { kind, ...input } = data
  const source = options.kind?.(kind)
  if (source === undefined) throw new Error(`there is no kind "${kind}"`)
  return run(source, input, name)
}
