export const clip = { size: [1280, 720], seconds: 12, fps: 30 }

const V = '#6C5CE7', D = '#22223B'
const lin = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)))
const io = (t, a, b) => { const p = lin(t, a, b); return p * p * (3 - 2 * p) }
const out = (t, a, b) => 1 - (1 - lin(t, a, b)) ** 3
const back = (t, a, b) => { const p = lin(t, a, b) - 1; return 1 + 2.7 * p ** 3 + 1.7 * p ** 2 }
const mix = (a, b, p) => a + (b - a) * p
const dip = (t, c) => 1 - 0.1 * Math.max(0, 1 - Math.abs(t - c) / 0.13)
const about = (x, y, s, r = 0) => `translate(${x} ${y}) rotate(${r}) scale(${s}) translate(${-x} ${-y})`
const rect = (x, y, w, h, r, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`
const text = (x, y, size, weight, fill, s, more = '') => `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" ${more}>${s}</text>`

// cursor: [arrive from, arrive at, x, y]
const start = [1310, 750]
const path = [[1.05, 2.1, 1112, 105], [2.6, 3.2, 905, 510], [4.95, 5.4, 815, 441], [6, 6.55, 666, 234],
  [6.85, 7.85, 1012, 244], [8.3, 8.7, 985, 345], [9.5, 10.3, 1330, 300]]
const cursor = t => {
  let [x, y] = start
  for (const [a, b, u, v] of path) x = mix(x, u, io(t, a, b)), y = mix(y, v, io(t, a, b))
  return [x, y + 45 * Math.sin(Math.PI * io(t, 6.85, 7.85))]
}

const col = i => 144 + 338 * i
const card = (x, y, s, fill = D, lift = 0) =>
  `<g filter="url(#${lift ? 'held' : 'card'})">${rect(x, y, 288, 64, 10, '#fff')}</g>` + text(x + 18, y + 38, 17, 500, fill, s)

export function frame(t) {
  const [cx, cy] = cursor(t)
  const shrink = io(t, 9.5, 10.5), dialog = out(t, 2.5, 2.8) * (1 - io(t, 5.55, 5.8)), added = lin(t, 5.7, 6)
  const typed = 'Email beta testers'.slice(0, Math.floor(lin(t, 3.1, 4.7) * 18))
  const caret = lin(t, 3, 4.8) % 1 || t * 2 % 1 < 0.5 ? 1 : 0

  // dragged card
  const lift = io(t, 6.65, 6.85) * (1 - io(t, 7.95, 8.25)), snap = io(t, 7.95, 8.25)
  const fx = t < 6.65 ? 496 : mix(Math.min(cx, 1012) - 170, 834, snap), fy = t < 6.65 ? 196 : mix(cy - 38, 196, snap)
  const [x, y] = t < 8.25 ? [fx, fy] : [834, 196]
  const g = io(t, 8.75, 9.15), grey = `rgb(${mix(34, 160, g)},${mix(34, 160, g)},${mix(59, 176, g)})`
  const tick = back(t, 8.5, 8.8)

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720" font-family='system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'>
<defs>
<filter id="win" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="#1b1464" flood-opacity=".35"/></filter>
<filter id="card" x="-10%" y="-20%" width="120%" height="160%"><feDropShadow dx="0" dy="1.5" stdDeviation="1.5" flood-color="${D}" flood-opacity=".14"/></filter>
<filter id="held" x="-20%" y="-50%" width="140%" height="250%"><feDropShadow dx="0" dy="${1.5 + 14 * lift}" stdDeviation="${1.5 + 10 * lift}" flood-color="${D}" flood-opacity="${0.14 + 0.2 * lift}"/></filter>
</defs>
${rect(0, 0, 1280, 720, 0, V)}
<g transform="translate(640 ${360 - 80 * shrink + 700 * (1 - out(t, 0, 0.95))}) scale(${1 - 0.2 * shrink}) translate(-640 -360)">
<g filter="url(#win)">${rect(120, 70, 1040, 580, 16, '#fff')}</g>
${[148, 168, 188].map(c => `<circle cx="${c}" cy="98" r="6" fill="#C9CAD6"/>`).join('')}
${text(216, 104, 18, 700, D, 'Launch plan')}
<g transform="${about(1072, 98, dip(t, 2.3))}">${rect(1008, 80, 128, 36, 9, t > 2.2 && t < 2.42 ? '#5546C9' : V)}${text(1072, 103, 15, 600, '#fff', '+ New task', 'text-anchor="middle"')}</g>
${['To do', 'Doing', 'Done'].map((s, i) => rect(col(i), 140, 316, 486, 12, i == 2 ? `rgb(${mix(236, 222, lift * lin(x, 640, 780))},${mix(237, 220, lift * lin(x, 640, 780))},${mix(242, 250, lift * lin(x, 640, 780))})` : '#ECEDF2') + text(col(i) + 18, 174, 16, 700, '#6B6C80', s)).join('')}
${card(158, 196, 'Write changelog')}${card(158, 272, 'Record demo')}
${added ? `<g opacity="${added}" transform="${about(302, 380, 0.8 + 0.2 * back(t, 5.7, 6))}">${card(158, 348, 'Email beta testers')}</g>` : ''}
<g transform="${about(x + 170, y + 38, 1 + 0.04 * lift, 5 * lift)}">${card(x, y, 'Fix login bug', grey, lift)}
${t > 8.5 ? `<g transform="translate(1090 228) scale(${tick})"><circle r="13" fill="#22B573"/><path d="M-6 .5l4 4.5 8-9" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="19" stroke-dashoffset="${19 * (1 - io(t, 8.65, 8.95))}"/></g>` : ''}</g>
${dialog ? `${rect(120, 70, 1040, 580, 16, '#12121F', `opacity="${0.45 * dialog}"`)}
<g opacity="${dialog}" transform="${about(640, 360, 0.9 + 0.1 * dialog)}">
<g filter="url(#win)">${rect(420, 245, 440, 230, 14, '#fff')}</g>
${text(446, 290, 20, 700, D, 'New task')}
${rect(446, 316, 388, 50, 9, '#F7F7FB', `stroke="${V}" stroke-width="2"`)}
${text(462, 347, 18, 400, D, `${typed}<tspan fill="${V}" fill-opacity="${caret}" dx="1">|</tspan>`)}
<g transform="${about(794, 432, dip(t, 5.5))}">${rect(752, 413, 84, 38, 9, t > 5.4 ? '#5546C9' : V)}${text(794, 437, 16, 600, '#fff', 'Add', 'text-anchor="middle"')}</g>
</g>` : ''}
</g>
${t > 10.5 ? text(640, 634 + 14 * (1 - out(t, 10.5, 11.1)), 48, 700, '#fff', 'Plan less. Ship more.', `text-anchor="middle" opacity="${io(t, 10.5, 11.1)}"`) : ''}
${t > 1 && t < 10.3 ? `<path transform="translate(${cx} ${cy}) scale(${1.25 * dip(t, 2.3) * dip(t, 5.5) * (1 - 0.1 * lift)})" d="M0 0V21L5 16.5 8.4 24 12 22.4 8.7 15.2H15.5Z" fill="#000" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>` : ''}
</svg>`
}
