export const clip = { size: [1280, 720], seconds: 11, fps: 30 }

const INK = '#1E2A44', BLUE = '#3B6EF5', GREEN = '#1FA971', CY = 340
const ramp = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)))
const out = p => 1 - (1 - p) ** 3
const inOut = p => p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2
const back = p => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2
const mix = (a, b, p) => a + (b - a) * p
const color = (a, b, p) => '#' + [1, 3, 5].map(i => Math.round(mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), p)).toString(16).padStart(2, '0')).join('')

// the first p (0..1) of a line through points
function trace(pts, p) {
  const len = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]))
  let left = p * len.reduce((a, b) => a + b), d = p > 0 ? `M${pts[0]}` : ''
  for (let i = 0; i < len.length && left > 0; left -= len[i++]) {
    const f = Math.min(1, left / len[i])
    d += `L${mix(pts[i][0], pts[i + 1][0], f).toFixed(2)} ${mix(pts[i][1], pts[i + 1][1], f).toFixed(2)}`
  }
  return `<path d="${d}"/>`
}

// fingerprint ridges: radius, length of left and right leg
const ridges = [[60, 14, 26], [47, 48, 40], [34, 66, 58], [21, 78, 72], [8, 44, 82]].map(([r, l, m]) => {
  const leg = (s, y) => [s * r * (1 - (y / 150) ** 2), y], n = [...Array(13).keys()]
  return [...n.map(i => leg(-1, l * (1 - i / 12))), ...n.map(i => [-r * Math.cos(i * Math.PI / 12), -r * 1.1 * Math.sin(i * Math.PI / 12)]), ...n.map(i => leg(1, m * i / 12))]
})

const key = '<g fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="-9" r="8"/><path d="M-1 0H18V7M10 0V6"/></g>'

const captions = [[0, 'Signing in without a password'], [1.5, '1. The website sends a challenge'], [3.5, '2. You unlock your phone'],
  [5.5, '3. The phone signs the challenge'], [7.5, '4. The website checks the signature'], [9, 'The key never leaves your phone'], [99]]

// a card that pops up at x0, travels to x1 and shrinks away there
function card(t, t0, x0, x1, fill, body) {
  const go = inOut(ramp(t, t0 + .25, t0 + 1.75)), s = back(ramp(t, t0, t0 + .35)) * mix(1, .76, ramp(go, .7, 1)) * (1 - ramp(t, t0 + 2, t0 + 2.25) ** 2)
  if (t <= t0 || s <= 0) return ''
  return `<g transform="translate(${mix(x0, x1, go)} ${CY - 34 * Math.sin(Math.PI * go)}) scale(${s})" font-size="26" font-weight="600" fill="#fff">
<rect x="-108" y="-32" width="216" height="76" rx="18" fill="${INK}" opacity=".12"/><rect x="-108" y="-38" width="216" height="76" rx="18" fill="${fill}"/>${body}</g>`
}

export function frame(t) {
  const slide = 420 * (1 - out(ramp(t, 0, 1.2)))
  const unlocked = ramp(t, 4.9, 5.15), welcome = out(ramp(t, 9, 9.6)), hello = out(ramp(t, 9.3, 9.8)), tick = back(ramp(t, 8.4, 8.8))
  const label = s => `<text y="-216" text-anchor="middle" font-size="26" font-weight="600" fill="${INK}">${s}</text>`

  const phone = `<g transform="translate(${280 - slide} ${CY})">${label('Your phone')}
<rect x="-100" y="-190" width="200" height="380" rx="30" fill="#fff" stroke="${INK}" stroke-width="4"/>
<clipPath id="screen"><rect x="-88" y="-178" width="176" height="356" rx="20"/></clipPath>
<g clip-path="url(#screen)"><rect x="-88" y="-178" width="176" height="356" fill="#E8EDF9"/>
<g fill="none" stroke="${color(BLUE, GREEN, unlocked)}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 -8) scale(${1 + .1 * Math.sin(Math.PI * ramp(t, 4.9, 5.3))})">
${ridges.map((r, i) => trace(r, inOut(ramp(t, 3.8 + i * .2, 4.1 + i * .2)))).join('')}</g>
<circle r="${200 * welcome}" fill="${GREEN}"/>
<g opacity="${hello}" transform="translate(0 ${14 * (1 - hello)})" fill="#fff" font-size="30" font-weight="700" text-anchor="middle">
<g transform="translate(-6 -62) scale(1.8)">${key}</g><text y="14">Welcome</text><text y="50">back</text></g></g>
<rect x="-26" y="-168" width="52" height="10" rx="5" fill="${INK}"/></g>`

  const server = `<g transform="translate(${1000 + slide} ${CY})">${label('Website')}
${[0, 1, 2].map(i => {
    const on = ramp(t, 7.7 + i * .25, 7.85 + i * .25)
    return `<g transform="translate(0 ${(i - 1) * 131})"><rect x="-120" y="-59" width="240" height="118" rx="18" fill="#fff" stroke="${INK}" stroke-width="4"/>
<path d="M-50 -14H86M-50 14H86" stroke="#D5DCEA" stroke-width="8" stroke-linecap="round"/>
<circle cx="-86" r="${10 + 14 * on}" fill="${GREEN}" opacity="${.35 * on * (1 - ramp(t, 7.85 + i * .25, 8.3 + i * .25))}"/><circle cx="-86" r="10" fill="${color('#B9C2D4', GREEN, on)}"/></g>`
  }).join('')}
<g transform="scale(${tick})"><circle r="62" fill="${GREEN}" stroke="#F5F7FB" stroke-width="6"/>
<g fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round">${trace([[-27, 2], [-8, 21], [28, -18]], out(ramp(t, 8.55, 8.9)))}</g></g></g>`

  const caption = captions.slice(0, -1).map(([a, s], i) => {
    const b = captions[i + 1][0], o = ramp(t, a - .15, a + .15) * (1 - ramp(t, b - .15, b + .15))
    return o && `<text x="640" y="650" text-anchor="middle" font-size="34" font-weight="500" fill="${INK}" opacity="${o}">${s}</text>`
  }).filter(Boolean).join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif">
<rect width="1280" height="720" fill="#F5F7FB"/>
<path d="M404 ${CY}H862" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-dasharray="0 16" opacity="${.25 * ramp(t, 1.1, 1.5)}"/>
${phone}${server}${caption}
${card(t, 1.5, 1000, 280, BLUE, '<text y="9" text-anchor="middle">Prove it’s you</text>')}
${card(t, 5.5, 280, 1000, GREEN, `<g transform="translate(-51 0)">${key}</g><text x="-20" y="9">Signed</text>`)}</svg>`
}
