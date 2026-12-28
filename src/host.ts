/** What every program may call beside its own functions: what it cannot find out by itself. */
import { measure, wrap, type TextOptions } from './measure.js'
import type { HostFunctions } from './sandbox/generator.js'

export const HOST: HostFunctions = {
  measure: (text, size, options) => measure(String(text), Number(size), options as TextOptions | undefined),
  wrap: (text, max, size, options) => wrap(String(text), Number(max), Number(size), options as TextOptions | undefined),
}
