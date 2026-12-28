export const clip = { size: [1280, 720], seconds: 7, fps: 30 }

const DARK = '#101418', WHITE = '#F4F1EA', ORANGE = '#FF6B35'
const p = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)))
const out = x => 1 - (1 - x) ** 4
const inOut = x => x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2
const back = x => 1 + 3 * (x - 1) ** 3 + 2 * (x - 1) ** 2

// "waiting" spans x 548-965 in the 110 px line
function waiting(t) {
  let prev = 0
  const letters = [...'Less waiting.'].map((c, i) => {
    const y = 125 * (1 - out(p(t, .4 + i * .04, .82 + i * .04))), dy = y - prev
    prev = y
    return `<tspan dy="${dy.toFixed(2)}">${c}</tspan>`
  }).join('')
  return `<g transform="translate(0 ${-460 * p(t, 2.2, 2.6) ** 3})">
<clipPath id="edge"><rect y="290" width="1280" height="136"/></clipPath>
<g clip-path="url(#edge)"><text x="640" y="398" font-size="110" fill="${WHITE}">${letters}</text></g>
<rect x="540" y="362" width="${434 * inOut(p(t, 1.8, 2.2))}" height="12" fill="${ORANGE}"/></g>`
}

// both copies hold the whole line, each shows one word, so they meet exactly
function building(t) {
  const d = 1000 * (1 - out(p(t, 2.6, 3.1)))
  const line = (x, a, b) => `<text x="${x}" y="398" font-size="110" fill="${WHITE}"><tspan fill-opacity="${a}">More </tspan><tspan fill-opacity="${b}">building.</tspan></text>`
  return line(640 - d, 1, 0) + line(640 + d, 0, 1)
}

function release(t) {
  const s = .7 + .3 * back(p(t, 4.4, 5))
  return `<text transform="translate(640 302) scale(${s})" y="61" font-size="170" fill="${DARK}" opacity="${p(t, 4.38, 4.5)}">Tarn 2.0</text>
<rect x="400" y="414" width="${480 * inOut(p(t, 5, 5.5))}" height="8" fill="${DARK}"/>
<text x="640" y="484" font-size="36" font-weight="400" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" fill="${DARK}" opacity="${p(t, 5.5, 5.9)}">Out today</text>`
}

export function frame(t) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-weight="700" text-anchor="middle">
<rect width="1280" height="720" fill="${t < 4.4 ? DARK : ORANGE}"/>
${t >= .4 && t < 2.6 ? waiting(t) : ''}${t >= 2.6 && t < 4.4 ? building(t) : ''}
${t > 3.9 && t < 4.4 ? `<circle cx="640" cy="360" r="${740 * inOut(p(t, 3.9, 4.4))}" fill="${ORANGE}"/>` : ''}
${t >= 4.4 ? release(t) : ''}</svg>`
}
