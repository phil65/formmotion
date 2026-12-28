/**
 * A file that makes data: `export default function name(input, dice, settings)`, and perhaps constants it exports beside that. What
 * it makes is only up to the input, the settings and the seed, in every engine: no clock, no chance but the dice, and each call begins
 * anew. It knows nothing of what the data are.
 *
 * This folder is formhouse's `src/sandbox` (59cd81b, 2026-12-28), which formhouse does not export. The one thing added
 * is `functions`: what the host lets a file call.
 */
import { Host, type Runtime } from 'psychoscript'
import { CodeError, codeOf, fail, lineOf, reader, type RunOptions } from './code.js'

export interface Generator {
  /** What it exports by these names, those it has, from one run. */
  constants(names: readonly string[], options?: RunOptions): Promise<Record<string, unknown>>
  /** The line of such a constant, or of a field in it. */
  lineOf(name: string, field?: string): number | undefined
  /**
   * What its function gives back for an input: plain data in, plain data out. `roll` is a number from 0 to 1 for a name;
   * `settings`, if there are any, are the third thing the function gets.
   */
  make(
    input: unknown,
    roll: (name: string) => number,
    options?: RunOptions & { settings?: Readonly<Record<string, unknown>> },
  ): Promise<unknown>
}

const CLOCK = 'there is no clock here: the same input always gives the same'

/** In the place of what gives something else each time, or is there in some engines only; also for import and require. */
export const REFUSED = Object.fromEntries(
  Object.entries({
    Date: CLOCK,
    crypto: CLOCK,
    Buffer: 'there is no Buffer here',
    require: 'nothing can be loaded here: all it needs is in this file',
  }).map(([name, why]) => [
    name,
    Host.fn(() => {
      throw fail(why)
    }),
  ]),
)

const oneLine = (code: string) => code.replace(/\n\s*/g, ' ')

/**
 * Put before code that must give the same each time, with `REFUSED` among its globals; `chance` says what to take instead
 * of `Math.random`. `Math.sin` and its like differ between engines in the last digits: they are cut off. Texts are compared
 * letter by letter, whatever language the host speaks.
 */
export const steady = (chance: string): string =>
  oneLine(`const __refuse = (what) => function () { throw new Error(what) };
  const __clock = "${CLOCK}";
  class Date { constructor() { throw new Error(__clock) } static now() { throw new Error(__clock) } }
  (() => {
    const { round, abs } = Math;
    const cut = (n) => (abs(n) < 1000 ? round(n * 1e12) / 1e12 : Number(n.toPrecision(14)));
    for (const name of ["sin", "cos", "tan", "asin", "acos", "atan", "atan2", "sinh", "cosh", "tanh", "asinh", "acosh", "atanh", "exp", "expm1", "log", "log2", "log10", "log1p", "pow", "cbrt", "hypot"]) {
      const own = Math[name];
      Math[name] = (...given) => cut(own(...given));
    }
    Math.random = __refuse("Math.random is another number each time: ${chance}");
    String.prototype.localeCompare = function (other) {
      const [a, b] = [String(this), String(other)];
      return a < b ? -1 : a > b ? 1 : 0;
    };
  })();
  const crypto = { randomUUID: __refuse(__clock), getRandomValues: __refuse(__clock) };`)

/** Every number has a name, so one more decision changes none of the others. */
const DICE = oneLine(`const __dice = {
    between: (name, from, to) => from + (to - from) * __roll(name),
    whole: (name, from, to) => from + Math.floor(__roll(name) * (to - from + 1)),
    pick: (name, list) => list[Math.floor(__roll(name) * list.length)],
    chance: (name, share) => __roll(name) < share,
  };`)
const BEFORE = `${steady('take dice.between(name, from, to)')} ${DICE}`

/** Letters of a text; the largest style anybody has written had 80,000. */
const LONGEST = 150_000
/** Each of them means reading the text once more. */
const EXPORTS = 20
/** As long as the word "default", in whose place it is written: nothing moves. */
const NAMELESS = 'var $_='
const NAME = String.raw`[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*`
const FUNCTION = new RegExp(String.raw`^\s*(?:async\s+)?function\s+(${NAME})`, 'u')
const DECLARED = new RegExp(String.raw`^\s+(?:const|let|var|(?:async\s+)?function\s*\*?|class)\s+(${NAME})`, 'u')

interface Exports {
  /** Each letter where it was, so that every line keeps its number. */
  text: string
  constants: string[]
  /** The name by which its function can be called. */
  main?: string
}

/**
 * The text without the word "export": the sandbox runs no modules, and its parser says where one stands. Each time only
 * what comes after the last one is read again. What else is wrong with it is left to whoever reads all of it.
 */
function withoutExports(source: string, timeout: number): Exports {
  const end = performance.now() + timeout
  const read = reader(true)
  const constants: string[] = []
  let main: string | undefined
  let [done, rest] = ['', source]
  while (true) {
    const { at } = read(rest) ?? {}
    const start = at ? offsetOf(rest, at) : rest.length
    const found = /^export(\s+default\b)?/.exec(rest.slice(start, start + 200))
    if (!found) return { text: done + rest, constants, ...(main && { main }) }
    if (constants.length > EXPORTS) throw new CodeError(`it exports more than ${EXPORTS} things`, undefined, 'read')
    if (performance.now() > end) throw new CodeError('it takes too long to read', undefined, 'endless')
    const after = rest.slice(start + found[0].length)
    const blank = found[0].replace('export', '      ')
    done += rest.slice(0, start)
    if (found[1]) {
      const name = FUNCTION.exec(after)?.[1]
      // A function with a name is there for all of the file; anything else gets one.
      main = name ?? '$_'
      rest = blank.replace('default', name ? '       ' : NAMELESS) + after
      continue
    }
    const name = DECLARED.exec(after)?.[1]
    if (!name) {
      const line = done.split('\n').length
      throw new CodeError('write "export" before what it is about: export const …', line, 'read')
    }
    constants.push(name)
    rest = blank + after
  }
}

function offsetOf(text: string, { line, column }: { line: number; column: number }): number {
  let start = 0
  for (let i = 1; i < line; i++) start = text.indexOf('\n', start) + 1
  return start + column - 1
}

/** What a file may call beside its own: plain data in, plain data out, and the same for the same each time. */
export type HostFunctions = Readonly<Record<string, (...given: unknown[]) => unknown>>

export interface GeneratorOptions {
  timeout: number
  most: number
  functions?: HostFunctions
}

const hosted = (functions: HostFunctions = {}): Runtime.Globals =>
  Object.fromEntries(Object.entries(functions).map(([name, call]) => [name, Host.fn((given) => call(...given))]))

/**
 * Reads such a file; throws a `CodeError` when that can't be done. `timeout` and `most` are for one call, and the same
 * time again is there for reading it, which nothing can stop in between.
 */
export function generatorOf(source: string, options: GeneratorOptions): Generator {
  if (source.length > LONGEST) throw new CodeError(`it is longer than ${LONGEST / 1000},000 letters`, undefined, 'read')
  const { text, constants, main } = withoutExports(source, options.timeout)
  const after = `if (__asked !== null) { const __all = { ${constants.join(', ')} }; return Object.fromEntries(__asked.map((name) => [name, __all[name]])) } if (typeof ${main} !== 'function') throw new Error('what "export default" stands before is no function'); return ${main}(__input, __dice, __settings)`
  const code = codeOf(text, { ...options, foreign: true, typescript: true, before: BEFORE, after })
  if (!main) throw new CodeError('there is no "export default function": that is what is called', undefined, 'read')
  const tooMuch = (what: string) => new CodeError(`${what} more than ${options.most / 1000} kB`, undefined, 'run')
  const none = Host.fn(() => 0)
  const always = { ...hosted(options.functions), ...REFUSED }
  return {
    constants: async (names, more) => {
      // The file runs also when it has none of them: it may fail before anything is asked.
      const known = names.filter((name) => constants.includes(name))
      const { value, cut } = await code(
        { ...always, __asked: known, __input: null, __settings: undefined, __roll: none },
        more,
      )
      if (cut) throw tooMuch(`${known.join(' and ')} is`)
      return value as Record<string, unknown>
    },
    lineOf: (name, field) => lineOf(text, name, field),
    make: async (input, roll, { settings, ...more } = {}) => {
      const rolls = Host.fn(([name]) => {
        if (typeof name === 'string' || typeof name === 'number') return roll(String(name))
        throw fail('the first thing dice take is a name of its own for each decision: dice.between("width", 6, 9)')
      })
      const { value, cut } = await code(
        { ...always, __asked: null, __input: input, __settings: settings, __roll: rolls },
        more,
      )
      if (cut) throw tooMuch('it gives back')
      return value
    },
  }
}
