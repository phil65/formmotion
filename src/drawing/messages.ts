/** What is wrong with a drawing, collected in the order it is found, and the checks that say so. */
import type { Obj } from './input.js'
import { didYouMean } from './nearest.js'

export interface Messages {
  errors: string[]
  warnings: string[]
  err: (text: string) => void
  warn: (text: string) => void
  /** An error for each key that is not known; `but` is the one key that is right without being in the list. */
  checkKeys: (o: Obj, known: string[], where: string, but?: string) => void
  /** The number, or the fallback when nothing is given or (with an error) when it is none. */
  num: (v: unknown, fallback: number, where: string) => number
  /** Exactly `n` numbers, or nothing (with an error). */
  nums: (v: unknown, n: number, where: string, what: string) => number[] | undefined
}

export function newMessages(): Messages {
  const errors: string[] = []
  const warnings: string[] = []
  const err = (text: string) => void errors.push(text)
  const warn = (text: string) => void warnings.push(text)
  return {
    errors,
    warnings,
    err,
    warn,
    checkKeys: (o, known, where, but) => {
      for (const key of Object.keys(o))
        if (key !== but && !known.includes(key))
          err(`${where}: there is no "${key}"${didYouMean(key, known)} Known: ${known.join(', ')}`)
    },
    num: (v, fallback, where) => {
      if (v === undefined || v === null) return fallback
      const n = Number(v)
      if (Number.isFinite(n)) return n
      err(`${where}: "${v}" is no number`)
      return fallback
    },
    nums: (v, n, where, what) => {
      if (Array.isArray(v) && v.length === n && v.every((x) => Number.isFinite(Number(x)))) return v.map(Number)
      err(`${where}: write it as ${what}`)
      return undefined
    },
  }
}
