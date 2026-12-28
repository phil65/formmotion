/** A number from 0 to 1 for a name: the same for the same seed and name, in every engine. */
export function rollOf(seed: string): (name: string) => number {
  return (name) => {
    let h = 2166136261
    for (const ch of `${seed}:${name}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
}
