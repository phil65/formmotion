/** "Did you mean …?" */
/** How many letters have to be added, dropped, changed or swapped with their neighbour. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  )
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1)
    }
  return d[a.length]![b.length]!
}

/** The known name that looks most like this one, if any is close enough. */
export function nearest(name: string, known: string[]): string | undefined {
  const best = known
    .map((k) => [k, distance(name.toLowerCase(), k.toLowerCase())] as const)
    .sort((a, b) => a[1] - b[1])[0]
  return best && best[1] <= Math.floor(Math.max(name.length, best[0].length) / 3) ? best[0] : undefined
}

const withoutDigits = (name: string) => name.replace(/\d+/g, '#')

/**
 * The known name that this one is most likely a slip of: one letter away, and not only another number. Stricter than
 * `nearest`, for names that may well be right ("Connecting" and "Reconnecting", "node 1" and "node 2").
 */
export const slipOf = (name: string, known: string[]): string | undefined =>
  known.find(
    (k) =>
      withoutDigits(k) !== withoutDigits(name) &&
      distance(name.toLowerCase(), k.toLowerCase()) <= 1 &&
      nearest(name, [k]) !== undefined,
  )

export function didYouMean(name: string, known: string[]): string {
  const hint = nearest(name, known)
  return hint ? `; did you mean "${hint}"?` : ''
}
