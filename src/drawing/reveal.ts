/** Lines that draw themselves: a solid one as a single dash that slides in, a dashed one behind a mask that does so. */
import { grown } from './box.js'
import { idBeside, type IdMaker } from './context.js'
import { hullOfSegments, segmentsOf } from './path.js'
import { short } from './text.js'

/** A line as it is drawn: its path data and what of it counts for the mask. */
export interface Line {
  d: string
  width: number
  /** Whether it has an area too; that is there from the start. */
  filled?: boolean
}

/** How a path is written so that it can be drawn: one dash is as long as the whole path. */
const UNIT = ' pathLength="1"'

/** A mask that is as wide as the line with some room, also at its ends, where round dashes stand out. */
function maskSvg(id: string, inner: string, { d, width, filled }: Line): string {
  const hull = hullOfSegments(segmentsOf(d) ?? [])
  const room = width * 2 + 8
  const box = hull && grown(hull, { left: room, right: room, top: room, bottom: room })
  const { x, y, w, h } = box ?? { x: -10000, y: -10000, w: 20000, h: 20000 }
  const area = `x="${short(x)}" y="${short(y)}" width="${short(w)}" height="${short(h)}"`
  const style = `fill:${filled ? '#fff' : 'none'};stroke:#fff;stroke-width:${short(width + 4)};stroke-linecap:square`
  return `<mask id="${id}" maskUnits="userSpaceOnUse" ${area}><path id="${inner}"${UNIT} d="${d}" style="${style}"/></mask>`
}

/** The lines that steps draw. */
export class Reveals {
  /** By the path: what is written into its tag. */
  readonly attributes = new Map<string, string>()
  readonly masks: string[] = []

  constructor(private readonly elId: IdMaker) {}

  /** Prepares a path, once; gives the element whose dash has to slide in. */
  add(path: string, dashed: boolean, line: Line | undefined): string {
    if (!dashed || !line) {
      this.attributes.set(path, UNIT)
      return path
    }
    const [id, inner] = [idBeside(path, 'm', this.elId), idBeside(path, 'q', this.elId)]
    this.masks.push(maskSvg(id, inner, line))
    this.attributes.set(path, ` mask="url(#${id})"`)
    return inner
  }

  /** The attributes for a path, with a space before each. */
  of = (path: string) => this.attributes.get(path) ?? ''
}
