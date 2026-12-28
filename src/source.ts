/** From a file to the data of a drawing: YAML as it stands, a program by running it, a `kind:` file through its kind. */
import { parse } from 'yaml'
import { rollOf } from './dice.js'
import { KINDS } from './kinds.js'
import { measure, wrap, type TextOptions } from './measure.js'
import { CodeError } from './sandbox/code.js'
import { generatorOf, type HostFunctions } from './sandbox/generator.js'

export interface Given {
  /** The file's name: its ending says what it is, and it is the seed of the dice. */
  name: string
  text: string
}

export interface SourceOptions {
  /** What a program gets as its input. */
  input?: unknown
  /** The source of a kind by its name, asked before the kinds of the package; nothing when it has none. */
  kind?: (name: string) => string | undefined
}

/** A kind refused its data, or failed: `line` is in the kind's program, not in the file that named it. */
export class KindError extends Error {
  constructor(
    message: string,
    readonly kind: string,
    readonly line: number | undefined,
  ) {
    super(message)
  }
}

const LIMITS = { timeout: 5000, most: 2_000_000 }
const isProgram = (name: string) => /\.(ts|js|mjs)$/.test(name)
const isMap = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** What every program may call beside its own functions. */
const HOST: HostFunctions = {
  measure: (text, size, options) => measure(String(text), Number(size), options as TextOptions | undefined),
  wrap: (text, max, size, options) => wrap(String(text), Number(max), Number(size), options as TextOptions | undefined),
}

const run = (source: string, input: unknown, seed: string) =>
  generatorOf(source, { ...LIMITS, functions: HOST }).make(input, rollOf(seed))

async function throughKind(kind: string, source: string, input: unknown, seed: string): Promise<unknown> {
  try {
    return await run(source, input, seed)
  } catch (error) {
    if (error instanceof CodeError) throw new KindError(error.message, kind, error.line)
    throw error
  }
}

export async function drawingOf({ name, text }: Given, options: SourceOptions = {}): Promise<unknown> {
  const data: unknown = isProgram(name) ? await run(text, options.input ?? {}, name) : parse(text)
  if (!isMap(data) || typeof data.kind !== 'string') return data
  const { kind, ...input } = data
  const source = options.kind?.(kind) ?? KINDS[kind]
  if (source === undefined) {
    const known = Object.keys(KINDS).join(', ')
    throw new Error(
      `there is no kind "${kind}"; the kinds are: ${known}. Or leave "kind" out and write the drawing itself`,
    )
  }
  return throughKind(kind, source, input, name)
}
