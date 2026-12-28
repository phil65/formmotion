#!/usr/bin/env bun
/** `formmotion file.draw.yaml | file.draw.ts [-o out.svg] [--check] [--input '{"json": 1}'] [--kinds folder]` */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { compile } from './drawing/compile.js'
import { KINDS } from './kinds.js'
import { drawingOf, KindError } from './source.js'

export interface Io {
  out: (line: string) => void
  err: (line: string) => void
}

const USAGE = `formmotion file.draw.yaml | file.draw.ts [-o out.svg] [--check] [--input '{"json": 1}'] [--kinds folder]
  A drawing as data becomes one SVG (animated with CSS and SMIL, no script).
  --check   say what is wrong, write nothing
  --input   what a .draw.ts program gets as its input
  --kinds   a folder with kinds of your own (<name>.kind.ts); "kinds" beside the file is looked at anyway
  Kinds of the package: ${Object.keys(KINDS).join(', ')}`

const VALUED = ['-o', '--input', '--kinds']
const ENDING = /\.draw\.(yaml|yml|ts|js|mjs)$|\.(yaml|yml|ts|js|mjs)$/

interface Asked {
  file?: string
  out?: string
  input?: string
  kinds?: string
  check: boolean
}

function asked(args: readonly string[]): Asked {
  const valueOf = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined)
  const values = VALUED.map((flag) => args.indexOf(flag) + 1).filter((at) => at > 0)
  const file = args.find((arg, at) => !arg.startsWith('-') && !values.includes(at))
  const given = { file, out: valueOf('-o'), input: valueOf('--input'), kinds: valueOf('--kinds') }
  const there = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined))
  return { ...there, check: args.includes('--check') }
}

/** The kinds somebody keeps beside the drawing, or in the folder that was named. */
const ownKinds = (file: string, folder: string | undefined) => (name: string) => {
  const places = [folder, join(dirname(file), 'kinds')].filter((place) => place !== undefined)
  const found = places.map((place) => join(place, `${name}.kind.ts`)).find((path) => existsSync(path))
  return found === undefined ? undefined : readFileSync(found, 'utf8')
}

function told(file: string, error: unknown): string {
  if (error instanceof KindError) {
    const where = error.line === undefined ? '' : `, line ${error.line} of its program`
    return `error: ${file}: ${error.message} (says the kind "${error.kind}"${where})`
  }
  const { line, message } = error as { line?: number; message?: string }
  return `error: ${file}${line ? `:${line}` : ''}: ${message ?? String(error)}`
}

function inputOf(text: string | undefined): unknown {
  if (text === undefined) return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`--input is no JSON: ${text}. Write it like --input '{"count": 3}'`)
  }
}

const loopOf = (data: unknown, seconds: number) =>
  `, ${Math.round(seconds * 10) / 10} s ${(data as { loop?: unknown } | null)?.loop === false ? 'once' : 'loop'}`

/** Does what was asked and gives back the exit code: 0 done, 1 something is wrong with the file, 2 with the call. */
export async function main(args: readonly string[], io: Io): Promise<number> {
  const { file, out, input, kinds, check } = asked(args)
  if (!file || args.includes('--help') || args.includes('-h')) {
    io.err(USAGE)
    return file ? 0 : 2
  }
  if (!existsSync(file)) {
    io.err(`error: there is no file ${file}`)
    return 1
  }
  let data: unknown
  try {
    const given = { name: basename(file), text: readFileSync(file, 'utf8') }
    data = await drawingOf(given, { input: inputOf(input), kind: ownKinds(file, kinds) })
  } catch (error) {
    io.err(told(file, error))
    return 1
  }
  const result = compile(data)
  for (const warning of result.warnings) io.err(`warning: ${warning}`)
  for (const error of result.errors) io.err(`error: ${error}`)
  if (!result.svg) return 1
  const path = out ?? `${resolve(file).replace(ENDING, '')}.svg`
  if (!check) writeFileSync(path, result.svg)
  const time = result.seconds ? loopOf(data, result.seconds) : ''
  io.out(`ok ${check ? '(not written)' : path}: ${result.width} x ${result.height}${time}`)
  return 0
}

if (import.meta.main) process.exit(await main(process.argv.slice(2), { out: console.log, err: console.error }))
