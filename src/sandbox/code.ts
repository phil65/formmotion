/** Code of somebody else: JavaScript or TypeScript that reaches nothing but the functions it is given. */
import { Host, Runtime } from 'psychoscript'
import { guard, slowLiteral, tooSlow } from './regexes.js'

/** An error the code can catch, and else whoever wrote it reads. */
export const fail = (message: string) => Host.fail('Refused', message)

/** Why code can't be read, or came to no end. */
export class CodeError extends Error {
  constructor(
    message: string,
    /** Of the text as it was written. */
    readonly line: number | undefined,
    /** `read`: it never ran; `endless`: it didn't stop by itself, and run again it would take as long. */
    readonly kind: 'read' | 'run' | 'endless',
    readonly logs: string[] = [],
    /** Where exactly, for what can't be read. */
    readonly at?: { line: number; column: number },
  ) {
    super(message)
  }
}

export interface CodeOptions {
  /** Milliseconds for one run. */
  timeout: number
  /** Bytes of what one run gives back and logs; the rest is cut. */
  most: number
  /** It may come from anywhere: no regular expression that could take forever. */
  foreign?: boolean
  /** Types may be in it: they are left out. */
  typescript?: boolean
  /** What runs before it: one line, so that its own lines keep their numbers. */
  before?: string
  after?: string
}

export interface Run {
  value: unknown
  /** `value` is only the first part of its JSON. What is cut from the logs says so itself. */
  cut?: true
  logs: string[]
}
/** An `AbortSignal`, written out: who has neither the types of a page nor those of Node knows none. */
export interface Signal {
  readonly aborted: boolean
  throwIfAborted(): void
}
export interface RunOptions {
  /** Milliseconds; without it those of the code. */
  timeout?: number
  signal?: Signal
}
/** Code that was read once: each run begins anew and knows nothing of the others. */
export type Code = (globals: Runtime.Globals, options?: RunOptions) => Promise<Run>

/** Not `randomUUID`: a page that comes neither by https nor from localhost hasn't got that. */
const randomName = () =>
  [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, '0')).join('')

const bytesOf = (value: unknown) => new TextEncoder().encode(JSON.stringify(value) ?? '').length

/** What goes through a whole text: so deep in each other nothing is that somebody has written. */
function deep<T>(work: () => T): T {
  try {
    return work()
  } catch (error) {
    if (error instanceof RangeError) throw new CodeError('it is nested too deeply', undefined, 'read')
    throw error
  }
}

/** Finds what of a text can't be read, first of all; nothing when all of it can. */
export function reader(typescript: boolean): (source: string) => CodeError | undefined {
  const { compile } = Runtime.make({ typescript })
  return (source) => {
    const read = deep(() => compile(source))
    return read.ok ? undefined : errorOf(read.error, { before: 0, lines: Infinity }, 'read')
  }
}

const read = (source: string) => {
  const found = deep(() => Runtime.make({ typescript: true }).compile(source))
  return found.ok ? found.value : undefined
}

/** The names a text takes from elsewhere; none when it can't be read. */
export const globalsOf = (source: string): readonly string[] => read(source)?.globals ?? []

/** The texts that calls of this function begin with, also those that no run gets to: `param('width', …)`. */
export function firstTexts(source: string, name: string): string[] {
  const texts: string[] = []
  const open: unknown[] = [read(source)?.ast]
  while (open.length) {
    const node = open.pop()
    if (typeof node !== 'object' || node === null) continue
    const {
      type,
      callee,
      arguments: given,
    } = node as Partial<{
      type: string
      callee: { name?: string }
      arguments: { value?: unknown }[]
    }>
    const first = type === 'CallExpression' && callee?.name === name && given?.[0]?.value
    if (typeof first === 'string') texts.push(first)
    open.push(...Object.values(node))
  }
  return texts
}

interface Node {
  type: string
  loc?: { start: { line: number } }
  body?: Node[]
  declarations?: { id: { name?: string }; init?: Node }[]
  properties?: (Node & { key?: { name?: string; value?: unknown } })[]
}

/** The line a constant of the file begins at, or one of its fields where the text has that; none when it can't be found. */
export function lineOf(source: string, name: string, field?: string): number | undefined {
  const statements = (read(source)?.ast as Node | undefined)?.body ?? []
  const all = statements.flatMap((node) => (node.declarations ?? []).map((one) => ({ node, ...one })))
  const found = all.find(({ id }) => id.name === name)
  const at = found?.init?.properties?.find(({ key }) => field !== undefined && (key?.name ?? key?.value) === field)
  return (at ?? found?.node)?.loc?.start.line
}

const NO_REGEXP = 'there is no RegExp here: write the expression between slashes'

/** Reads it; throws a `CodeError` when that can't be done. */
export function codeOf(source: string, options: CodeOptions): Code {
  const { timeout, most, foreign = false, typescript = false, after = '' } = options
  // A name that no code can know beforehand: it could put something else in its place.
  const check = `check_${randomName()}`
  const checks = {
    // In the place of the one that makes expressions, also for require and import.
    RegExp: Host.fn(() => {
      throw fail(NO_REGEXP)
    }),
    [check]: Host.fn(([regex, flags, length]) => {
      const problem = tooSlow(regex, flags, length)
      if (problem) throw fail(problem)
    }),
  }
  const runtime = (globals: Runtime.Globals, timeoutMs = timeout) =>
    Runtime.make({
      limits: { timeoutMs: Math.max(1, Math.ceil(timeoutMs)), maxOutputBytes: most },
      translate: { functions: 'drop', promises: 'await' },
      globals: () => (foreign ? { ...globals, ...checks } : globals),
      typescript,
    })
  const { compile } = runtime({})
  const lines = source.split('\n').length
  // What can't be read is told without what stands before it.
  const read = deep(() => compile(source))
  if (!read.ok) throw errorOf(read.error, { before: 0, lines }, 'read')
  if (foreign) {
    const slow = deep(() => slowLiteral(read.value.ast))
    if (slow) throw new CodeError(slow.problem, slow.line, 'read')
    if (read.value.globals.includes('RegExp')) throw new CodeError(NO_REGEXP, undefined, 'read')
  }
  const before = (foreign ? guard(check) : '') + (options.before ?? '')
  const around = { before: before.length, lines }
  const whole = deep(() => compile(`${before}${source}${after && `\n;${after}`}`))
  if (!whole.ok) {
    // Alone it could be read, so it has a name that is there already.
    const { line } = errorOf(whole.error, around, 'run')
    const name = /'(\w+)' has already/.exec(whole.error.message)?.[1] ?? 'RegExp'
    throw new CodeError(`${name} is there already: take another name.`, line, 'run')
  }
  return async (globals, options = {}) => {
    const { timeout: milliseconds, signal } = options
    const run = runtime(globals, milliseconds)
    const result = await run.execute(whole.value, {
      runId: randomName(),
      ...(signal && { signal: signal as AbortSignal }),
    })
    const logs = [...(result.logs ?? [])]
    if (result.ok) {
      // It says so too when only logs were cut; what is left of a value is longer than allowed by the note at its end.
      const cut = result.truncated && bytesOf(result.value) > most
      return { value: result.value, logs, ...(cut && { cut }) }
    }
    throw errorOf(result.error, around, result.error.kind === 'TimeoutExceeded' ? 'endless' : 'run', logs)
  }
}

/** With the line in the code itself, not in what stands before or after it. */
function errorOf(
  { message, location }: { message: string; location?: { line: number; column: number } | undefined },
  { before, lines }: { before: number; lines: number },
  kind: CodeError['kind'],
  logs?: string[],
): CodeError {
  const own = [...message.matchAll(/\n\s+at .*<program>:(\d+):(\d+)\)?$/gm)].find(
    ([, line, column]) => Number(line) > 1 || Number(column) > before,
  )
  const line = Number(own?.[1] ?? location?.line)
  const text = message.replace(/\n\s+at .*$/gm, '').replace(/^Error: /, '')
  return new CodeError(text, line <= lines ? line : undefined, kind, logs, kind === 'read' ? location : undefined)
}
