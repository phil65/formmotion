export default function draw() {
  const smooth = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x) }
  // smooth curve through points: path data and samples [x, y, length so far]
  const curve = P => {
    let d = 'M' + P[0], L = 0, S = [[...P[0], 0]]
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i], c = [0, 1].map(k => a[k] + (b[k] - (P[i - 2] ?? a)[k]) / 6)
      const e = [0, 1].map(k => b[k] - ((P[i + 1] ?? b)[k] - a[k]) / 6)
      d += `C${[c, e, b].flat().map(Math.round)}`
      for (let j = 1; j <= 60; j++) {
        const u = j / 60, v = 1 - u, [x, y] = [0, 1].map(k => v * v * v * a[k] + 3 * v * v * u * c[k] + 3 * v * u * u * e[k] + u * u * u * b[k])
        const q = S.at(-1)
        S.push([x, y, L += Math.hypot(x - q[0], y - q[1])])
      }
    }
    return { d, S, L }
  }
  const route = curve([[400, 1400], [800, 1160], [1200, 900], [1600, 990], [2000, 1200], [2450, 900], [2800, 400]])
  const river = curve([[1230, -60], [1160, 250], [1250, 560], [1200, 900], [1150, 1250], [1240, 1560], [1180, 1860]]).d
  const ride = t => smooth(1.5, 7, t)
  const pos = t => {
    const l = ride(t) * route.L, i = Math.max(1, route.S.findIndex(q => q[2] >= l - 1e-6)), [a, b] = [route.S[i - 1], route.S[i]]
    return [0, 1].map(k => a[k] + (b[k] - a[k]) * (l - a[2]) / (b[2] - a[2]))
  }
  const zoom = t => (1.6 - .6 * Math.sin(Math.PI * ride(t)) ** 2) * .25 ** smooth(8, 9.5, t)
  const camera = t => {
    const z = zoom(Math.min(t, 8)), p = pos(t), k = t > 8 ? (zoom(t) - .4) / 1.2 : 1
    return [(640 - z * p[0]) * k, (360 - z * p[1]) * k]
  }
  const drop = u => u < 0 ? 600 : u < .5 ? 600 - 2400 * u * u : u < .9 ? 1750 * (u - .5) * (.9 - u) : 0
  const frames = [...Array(331).keys()], r = x => +x.toFixed(2)
  // one value per frame, without those equal to both neighbours
  const anim = (anim, prop, f) => {
    const v = frames.map(i => f(i / 30)), keep = frames.filter(i => !(`${v[i - 1]}` == v[i] && `${v[i + 1]}` == v[i]))
    return { anim, prop, values: keep.map(i => v[i]), times: keep.map(i => i / 330), dur: 11, once: true }
  }

  // map
  const map = [{ rect: [0, 0, 3200, 1800], fill: '#EEF1E6' }], streets = [], street = (line, width) => streets.push({ line, stroke: '#fff', width })
  for (let x = -240; x < 3200; x += 320) {
    street([x, 0, x, 1800], 36)
    for (let y = 0; y < 1800; y += 300) {
      const n = (x * 7 + y * 3) / 20 % 5
      map.push({ rect: [x + 30, y + 30, 260, 240], r: 10, fill: ['#DAD5C9', '#D3CDC0', '#DFD9CC'][Math.abs(n % 3)] })
      if (n % 2) street([x + 160, y, x + 160, y + 300], 20)
      else if (n > 2) street([x, y + 150, x + 320, y + 150], 20)
    }
  }
  for (let y = 0; y <= 1800; y += 300) street([0, y, 3200, y], 36)
  const line = (path, stroke, width, more) => ({ path, stroke, width, ...more })
  const name = (text, x, y, anchor = 'middle') => ({ text, at: [x, y], size: 48, weight: 700, anchor })
  map.push(line(route.d, '#EEF1E6', 104, { cap: 'round' }), ...streets,
    { rect: [1704, 924, 592, 552], r: 40, fill: '#B5D99C' },
    ...[[1770, 1000], [1790, 1290], [1880, 1400], [2090, 1010], [2010, 960], [2220, 1230], [2150, 1390], [2240, 1420]].map(([x, y], i) => ({ circle: [x, y, 26 + i % 3 * 6], fill: '#8FC177' })),
    line(river, '#D5E3C0', 150), line(river, '#8ECAE6', 104),
    line('M' + route.S.filter(q => q[0] > 1100 && q[0] < 1300).map(q => q.slice(0, 2).map(Math.round)).join('L'), '#B8B2A4', 88),
    line(route.d, '#fff', 60, { cap: 'round' }),
    line(route.d, '#8D9196', 8, { dash: '26 18' }), line(route.d, '#FB5607', 14, { id: 'ridden', cap: 'round' }),
    name('Bakery', 400, 1490), name('Park', 2000, 1300), name('Home', 2860, 416, 'start'),
    { group: [{ circle: [0, 0, 24], fill: '#FB5607', stroke: '#fff', width: 8, id: 'dot' }], id: 'courier' },
    { group: [{ group: [{ path: 'M0 0C-10 -34 -44 -52 -44 -90A44 44 0 1 1 44 -90C44 -52 10 -34 0 0Z', fill: '#E0263C' }, { circle: [0, -90, 17], fill: '#fff' }], id: 'pin' }], at: [2800, 400] })

  // counter: one text per tenth of a km
  const tenths = frames.map(i => Math.round(ride(i / 30) * 42)), count = [...Array(43).keys()]
  return {
    version: 0, size: [1280, 720], theme: 'light', loop: false,
    shapes: [
      { group: map, id: 'map', origin: [0, 0] },
      { rect: [32, 32, 170, 60], r: 30, fill: '#fff', stroke: '#C9C4B8' },
      ...count.map(k => ({ text: (k / 10).toFixed(1), at: [112, 72], size: 30, weight: 700, anchor: 'end', id: 'km' + k })),
      { text: 'km', at: [122, 72], size: 30, weight: 700 },
      { group: [{ rect: [400, 608, 480, 84], r: 18, fill: '#fff', stroke: '#C9C4B8' }, { text: 'Delivered in 12 minutes', at: [640, 662], size: 34, weight: 700, anchor: 'middle' }], id: 'panel' },
    ],
    motion: [
      anim('map', 'scale', t => +zoom(t).toFixed(4)),
      anim('map', 'translate', t => camera(t).map(r)),
      anim('courier', 'translate', t => pos(t).map(r)),
      anim('ridden', 'stroke-dasharray', t => r(ride(t) * route.L) + ' 9999'),
      anim('dot', 'scale', t => r(1 + .5 * Math.sin(Math.PI * smooth(.2, 1.3, t)) ** 2)),
      anim('pin', 'translate', t => [0, r(-drop(t - 7))]),
      ...count.map(k => anim('km' + k, 'opacity', t => +(tenths[Math.round(t * 30)] == k))),
    ],
    steps: [{ at: 9.5, show: 'panel' }],
  }
}
