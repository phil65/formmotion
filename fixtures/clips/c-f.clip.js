export const clip = { size: [1280, 720], seconds: 11, fps: 30 }

const at = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)))
const ease = u => .5 - .5 * Math.cos(Math.PI * u)
const rnd = n => { const x = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x) }
const FONT = 'font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-weight="700" fill="#22262B"'

// route, sampled by arc length
const curves = [[400, 1400, 700, 1400, 820, 900, 1200, 900], [1200, 900, 1600, 900, 1650, 1200, 2000, 1200], [2000, 1200, 2400, 1200, 2400, 400, 2800, 400]]
const pts = [[400, 1400, 0]]
for (const c of curves) for (let i = 1; i <= 80; i++) {
  const u = i / 80, v = 1 - u, [x, y] = [0, 1].map(k => v ** 3 * c[k] + 3 * v * v * u * c[k + 2] + 3 * v * u * u * c[k + 4] + u ** 3 * c[k + 6])
  const p = pts.at(-1)
  pts.push([x, y, p[2] + Math.hypot(x - p[0], y - p[1])])
}
const total = pts.at(-1)[2]
const ride = p => {
  const d = p * total, i = Math.max(1, pts.findIndex(q => q[2] >= d - 1e-6)), a = pts[i - 1], b = pts[i], u = (d - a[2]) / (b[2] - a[2])
  const pos = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
  return { pos, line: 'M' + [...pts.slice(0, i), pos].map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') }
}
const route = 'M400 1400' + curves.map(c => 'C' + c.slice(2).join(' ')).join('')

// map
const xs = [0, 400, 680, 960, 1440, 1720, 2000, 2280, 2540, 2800, 3200], ys = [0, 400, 680, 960, 1400, 1800]
const river = 'M1120 -80C1120 160 1320 240 1320 440S1200 700 1200 900S1060 1200 1060 1400S1240 1660 1240 1880'
let blocks = '', trees = '', n = 0
const block = (x, y, w, h) => blocks += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${['#D9D4C7', '#D2CDC0', '#DFDACE'][n++ % 7 % 3]}"/>`
xs.slice(1).forEach((x2, i) => ys.slice(1).forEach((y2, j) => {
  if (i == 3 || j == 3 && (i == 5 || i == 6)) return
  const x = xs[i] + 30, y = ys[j] + 30, w = x2 - x - 30, h = y2 - y - 30, r = rnd(i * 7 + j), k = .35 + .3 * rnd(i + j * 9)
  if (r < .5) block(x, y, w, h)
  else if (h > w) { const a = Math.round(h * k); block(x, y, w, a); block(x, y + a + 14, w, h - a - 14) }
  else { const a = Math.round(w * k); block(x, y, a, h); block(x + a + 14, y, w - a - 14, h) }
}))
for (const [x, y] of [[1790, 1030], [1850, 1075], [1800, 1290], [1870, 1330], [1780, 1350], [2030, 1050], [2100, 1020], [2170, 1070], [2210, 1290], [2150, 1335], [2225, 1345], [1950, 1030],
  [1030, 90], [1400, 210], [1130, 330], [1160, 560], [1395, 610], [1050, 740], [1370, 780], [1010, 1080], [1290, 1130], [1360, 1190], [1230, 1330], [1020, 1610], [1370, 1560], [1090, 1720]])
  trees += `<circle cx="${x}" cy="${y}" r="${18 + 10 * rnd(x + y)}" fill="#8DBF7C"/>`
const road = (d, w) => `<path d="${d}" stroke="#fff" stroke-width="${w}"/>`
const bridge = (x, y, w) => `<path d="M${x - 95} ${y}h190" stroke="#B9B4A6" stroke-width="${w + 14}"/>` + road(`M${x - 100} ${y}h200`, w)
const label = (x, y, s) => `<text x="${x}" y="${y}" font-size="48" text-anchor="middle" ${FONT} stroke="#fff" stroke-width="10" stroke-linejoin="round" paint-order="stroke">${s}</text>`
const map = `<rect width="3200" height="1800" fill="#EEF1E6"/>${blocks}<g fill="none">
${road(xs.slice(1, -1).map(x => `M${x} 0V1800`).join('') + ys.slice(1, -1).map(y => `M0 ${y}H3200`).join(''), 36)}
<path d="${river}" stroke="#DCE8CB" stroke-width="230"/><path d="${river}" stroke="#8ECAE6" stroke-width="150"/>
${bridge(1318, 400, 36)}${bridge(1060, 1400, 36)}${road('M1395 400H1450M950 1400H980M1140 1400H1450M950 400H1240', 36)}</g>
<rect x="1738" y="978" width="524" height="404" rx="50" fill="#B7DBA3"/>${trees}
<g fill="none">${road(route, 60)}${bridge(1200, 900, 60)}
<path d="${route}" stroke="#9CA2A8" stroke-width="10" stroke-dasharray="26 18"/></g>`
const places = [[400, 1400, 'Bakery'], [2000, 1200, 'Park'], [2800, 400, 'Home']]
const stops = places.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="#fff" stroke="#22262B" stroke-width="7"/>`).join('')
const names = places.map(([x, y, s]) => label(x, y + 92, s)).join('')

export function frame(t) {
  const u = at(t, 1.5, 7), p = ease(u), { pos: [x, y], line } = ride(p)
  // camera: follow, then pull back
  let s = 1.6 - .6 * ease(1 - Math.abs(2 * u - 1)), cx = x, cy = y
  if (t > 8) {
    s = 1.6 * .25 ** ease(at(t, 8, 9.5))
    const k = (1 / s - .625) / 1.875
    cx = 2800 - 1200 * k; cy = 400 + 500 * k
  }
  // courier pulse, pin, panel
  const q = at(t, .4, 1.2), dot = 1 + .35 * Math.sin(Math.PI * q)
  const b = at(t, 7.45, 7.9), up = t < 7.45 ? 400 * (1 - at(t, 7, 7.45) ** 2) : 180 * b * (1 - b)
  const f = ease(at(t, 9.5, 10.1))
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
<g transform="translate(640 360) scale(${s.toFixed(5)}) translate(${(-cx).toFixed(3)} ${(-cy).toFixed(3)})">${map}
${p > 0 ? `<path d="${line}" fill="none" stroke="#FB5607" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>` : ''}${stops}${names}
${q > 0 && q < 1 ? `<circle cx="${x}" cy="${y}" r="${24 + 34 * q}" fill="none" stroke="#FB5607" stroke-width="6" opacity="${1 - q}"/>` : ''}
<g transform="translate(${x.toFixed(3)} ${y.toFixed(3)}) scale(${dot})"><circle r="30" fill="#22262B" opacity=".15"/><circle r="26" fill="#fff"/><circle r="18" fill="#FB5607"/></g>
${t >= 7 ? `<g transform="translate(2800 ${400 - up})"><path d="M0 0C-12-32-44-52-44-90A44 44 0 1 1 44-90C44-52 12-32 0 0Z" fill="#E02B36" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><circle cy="-90" r="16" fill="#fff"/></g>` : ''}</g>
<rect x="32" y="36" width="172" height="64" rx="32" fill="#22262B" opacity=".14"/><rect x="32" y="32" width="172" height="64" rx="32" fill="#fff"/>
<text x="118" y="75" font-size="32" text-anchor="middle" style="font-variant-numeric:tabular-nums" ${FONT}>${(4.2 * p).toFixed(1)} km</text>
${f > 0 ? `<g opacity="${f}" transform="translate(0 ${16 * (1 - f)})"><rect x="390" y="598" width="500" height="88" rx="20" fill="#22262B" opacity=".16"/><rect x="390" y="592" width="500" height="88" rx="20" fill="#fff"/>
<text x="640" y="648" font-size="36" text-anchor="middle" ${FONT}>Delivered in 12 minutes</text></g>` : ''}</svg>`
}
