/** Text and numbers as they go into the SVG. */
export const SANS = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif'
export const MONO = 'ui-monospace,SFMono-Regular,Menlo,monospace'

export const esc = (s: unknown) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Characters that can break out of a CSS declaration, rule, attribute, or `<style>` block. */
export const BAD_CSS = /["'<>{};]/

/** A number with at most two decimals. */
export const short = (n: number) => String(Math.round(n * 100) / 100)

/** About how wide a text gets: nothing here can measure a font. */
export const textWidth = (s: unknown, size: number, bold = false) =>
  [...String(s ?? '')].reduce(
    (w, ch) => w + (/[A-Z0-9mwMW@#%&]/.test(ch) ? 0.68 : /[iljtf.,:;|!' ()]/.test(ch) ? 0.34 : 0.56),
    0,
  ) *
  size *
  (bold ? 1.06 : 1)
