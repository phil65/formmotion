/** Boxes: where something is and how much room it takes. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export type Point = [number, number]

export const centreOf = (b: Box): Point => [b.x + b.w / 2, b.y + b.h / 2]

export function boxOfPoints(xs: number[], ys: number[]): Box {
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

export function boxAround(boxes: Box[]): Box {
  const [x, y] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))]
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}

/** How many numbers one round of a path command takes. */
const PATH_ARGS: Record<string, number> = { M: 2, L: 2, T: 2, C: 6, S: 4, Q: 4, H: 1, V: 1, A: 7 }

/** The box around the points of a path (control points included); nothing when it has relative commands. */
export function boxOfPath(d: unknown): Box | undefined {
  const tokens = String(d).match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? []
  const [xs, ys]: [number[], number[]] = [[], []]
  let cmd = ''
  let args: number[] = []
  const flush = () => {
    const per = PATH_ARGS[cmd]
    if (!per) return
    for (let i = 0; i + per <= args.length; i += per) {
      const part = args.slice(i, i + per)
      if (cmd === 'H') xs.push(part[0]!)
      else if (cmd === 'V') ys.push(part[0]!)
      else if (cmd === 'A') {
        xs.push(part[5]!)
        ys.push(part[6]!)
      } else part.forEach((v, k) => (k % 2 ? ys : xs).push(v))
    }
  }
  for (const token of tokens) {
    if (/[a-zA-Z]/.test(token)) {
      flush()
      if (token !== token.toUpperCase() && token !== 'z') return undefined
      cmd = token.toUpperCase()
      args = []
    } else args.push(Number(token))
  }
  flush()
  return xs.length && ys.length ? boxOfPoints(xs, ys) : undefined
}
