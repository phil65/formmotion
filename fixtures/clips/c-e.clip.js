export const clip = { size: [1280, 720], seconds: 11, fps: 30 }

const D = [
  ['Kiln', '#F94144', 40, 48, 55, 60, 62, 64],
  ['Moss', '#90BE6D', 30, 42, 60, 82, 95, 104],
  ['Harbor', '#4CC9F0', 22, 24, 30, 45, 80, 130],
  ['Quill', '#F9C74F', 15, 28, 44, 50, 52, 50],
  ['Ember', '#F3722C', 5, 8, 14, 30, 58, 90],
].map(([name, color, ...v]) => ({ name, color, v }))

const ramp = (t, a, b) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x) }

// rank = how many bars are ahead; each overtaking moves it by 1 within 0.4 s around the crossing
const rank = (a, t) => D.reduce((r, b) => {
  const d = b.v.map((x, k) => x - a.v[k])
  if (d[0] > 0) r++
  for (let k = 0; k < 5; k++) if (d[k] * d[k + 1] < 0) {
    const c = 1 + 1.6 * (k + d[k] / (d[k] - d[k + 1]))
    r += Math.sign(d[k + 1]) * ramp(t, c - .2, c + .2)
  }
  return r
}, 0)

export function frame(t) {
  const p = Math.min(5, Math.max(0, (t - 1) / 1.6 + 1e-6)), k = Math.min(4, Math.floor(p))
  const grow = ramp(t, 0, 1), intro = ramp(t, 0, .5), end = ramp(t, 9.5, 9.9)
  const val = d => d.v[k] + (d.v[k + 1] - d.v[k]) * (p - k)
  const max = Math.max(...D.map(val))
  // climbing bars are drawn over falling ones
  const fall = d => rank(d, t + .02) - rank(d, t - .02)
  const bars = [...D].sort((a, b) => fall(b) - fall(a)).map(d => {
    const w = val(d) / max * 860 * grow, dim = d.name == 'Harbor' ? 1 : 1 - .65 * ramp(t, 9, 9.5)
    // the overtaken bar's labels blink out while the two rows overlap
    const r = rank(d, t), label = intro * (fall(d) > 0 ? ramp(Math.abs(r % 1 - .5), .25, .5) : 1)
    return `<g transform="translate(206 ${(118 + 84 * r).toFixed(2)})" opacity="${dim}" font-size="30" font-weight="600" stroke="#0F1B2D" stroke-width="6" stroke-linejoin="round" paint-order="stroke">
<text x="-20" y="40" text-anchor="end" opacity="${label}">${d.name}</text>
<rect width="${w.toFixed(2)}" height="58" rx="${Math.min(6, w / 2).toFixed(2)}" fill="${d.color}"/>
<text x="${(w + 16).toFixed(2)}" y="40" opacity="${label}">${Math.round(val(d) * grow)}</text></g>`
  }).join('\n')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720" fill="#fff" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" style="font-variant-numeric:tabular-nums">
<rect width="1280" height="720" fill="#0F1B2D"/>
<text x="80" y="78" font-size="38" font-weight="700" opacity="${intro}">Weekly downloads, in thousands</text>
<text x="1200" y="678" font-size="124" font-weight="800" text-anchor="end" fill="#64748B" opacity="${intro}">${2019 + Math.floor(p)}</text>
${bars}
<text x="1200" y="${564 + 14 * (1 - end)}" font-size="38" font-weight="700" text-anchor="end" fill="#4CC9F0" opacity="${end}">Harbor: 6x in five years</text>
</svg>`
}
