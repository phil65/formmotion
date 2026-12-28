/** Looking at what somebody wrote: every field is checked before it is used. */
// The data come as somebody wrote them: any field can hold anything.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Obj = Record<string, any>

export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)

/** `a, b` or a list (of lists) of such texts: the names in it. */
export const list = (v: unknown): string[] =>
  Array.isArray(v)
    ? v.flatMap(list)
    : v === undefined || v === null
      ? []
      : String(v)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)

export const hasTitle = (d: Obj) => d.title !== undefined && d.title !== null

export const hasCaptions = (d: Obj) =>
  Array.isArray(d.steps) && d.steps.some((s: unknown) => isObj(s) && s.say !== undefined)
