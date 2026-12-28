export const clip = { size: [1280, 720], seconds: 8, fps: 30 }

const FALL = 0.7, DROP = 360, CONTACT = 0.02, FLOOR = 540, R = 36
const balls = [
  { x: 320, color: '#EF476F', label: 'Lively 60 %', keep: 0.6, rest: 6.6 },
  { x: 640, color: '#FFB703', label: 'Calm 40 %', keep: 0.4, rest: 4.1 },
  { x: 960, color: '#118AB2', label: 'Heavy 20 %', keep: 0.2, rest: 2.9 },
]
const clamp = v => Math.min(1, Math.max(0, v))
const arc = (h, u) => h * (1 - u * u) // u = -1 lift-off, 0 peak, 1 landing

// height above the floor and squash (0..1) at t
function motion({ keep, rest }, t) {
  if (t < 1) return [DROP, 0]
  if (t < 1.7 - 1e-6) return [arc(DROP, (t - 1) / FALL), 0]
  if (t >= rest) return [0, 0]
  const e = Math.sqrt(keep)
  let dt = t - 1.7, s = 1 // s: impact speed relative to the first
  while (s > 0.01 && dt >= s * (CONTACT + 2 * FALL * e) - 1e-6) { dt -= s * (CONTACT + 2 * FALL * e); s *= e }
  const air = dt - s * CONTACT, half = s * e * FALL
  return [air > 0 ? Math.max(0, arc(DROP * s * s * keep, air / half - 1)) : 0, s * clamp(1 - dt / 0.09)]
}

function ball(b, t) {
  const [h, q] = motion(b, t), { x, color } = b
  const near = 1 - h / DROP, ry = R * (1 - 0.36 * q), rx = R * (1 + 0.28 * q)
  const peak = 1.7 + CONTACT + FALL * Math.sqrt(b.keep), y = FLOOR - R - DROP * b.keep
  return `<ellipse cx="${x}" cy="549" rx="${14 + 28 * near + 10 * q}" ry="${2.5 + 4 * near}" fill="#2B2D42" opacity="${0.08 + 0.3 * near}"/>
<path d="M${x - 72} ${y}H${x + 72}" stroke="${color}" stroke-width="4" stroke-dasharray="12 10" opacity="${clamp((t - peak) / 0.15)}"/>
<ellipse cx="${x}" cy="${FLOOR - h - ry}" rx="${rx}" ry="${ry}" fill="${color}"/>
<text x="${x}" y="596" font-size="26" font-weight="600">${b.label}</text>
<text x="${x}" y="626" font-size="20" opacity="${0.7 * clamp((t - b.rest) / 0.2)}">at rest</text>`
}

export function frame(t) {
  const clock = Math.floor(Math.min(5.6, Math.max(0, t - 1)) * 10 + 1e-6) / 10
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
<rect width="1280" height="720" fill="#FFF8EC"/>
<g fill="#2B2D42" text-anchor="middle" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif">
<text x="640" y="70" font-size="40" font-weight="700">Same drop, different bounce</text>
<rect x="140" y="${FLOOR}" width="1000" height="3"/>
${balls.map(b => ball(b, t)).join('\n')}
<text x="640" y="690" font-size="32" font-family="ui-monospace, SFMono-Regular, Menlo, monospace">${clock.toFixed(1)} s</text>
</g></svg>`
}
