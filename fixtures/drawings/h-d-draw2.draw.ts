export default function draw() {
  // values v at seconds s of the 8 s loop
  const a = (anim, prop, v, s) => ({ anim, prop, values: [v[0], ...v, v[0]], times: [0, ...s.map(x => x / 8), 1], dur: 8, ease: 'ease-in-out' })
  const cloud = (id, at) => ({ group: [{ path: 'M20 40a16 16 0 0 1 0-32a24 24 0 0 1 44-4a18 18 0 1 1 8 36z', fill: '#fff', stroke: 'none' }], at, id })
  const leaf = (id, y, d) => ({ path: `M0 ${y}q${6 * d}-14 ${24 * d}-12q${-4 * d} 16 ${-24 * d} 12z`, fill: '#4fa84a', stroke: 'none', id, origin: [0, y] })
  const body = '#7c9cc4', dark = '#2f4058', pot = '#c8693f'
  return {
    version: 0, theme: 'auto', size: [720, 420],
    shapes: [
      { rect: [0, 0, 720, 420], r: 20, fill: '#dff1fb' },
      { circle: [630, 72, 30], fill: '#ffd257' },
      cloud('cloud1', [80, 44]), cloud('cloud2', [420, 40]),
      { path: 'M0 365Q360 225 720 365z', fill: '#8fce7c', stroke: 'none' },
      { group: [0, 1, 2].map(i => ({ ellipse: [441, 220, 3, 4.5], fill: '#3f9fe0', id: 'drop' + i })), id: 'water' },
      { group: [
        { line: [0, 0, 0, -66], stroke: '#4fa84a', width: 4, id: 'stem', origin: [0, 0] },
        leaf('leaf1', -22, 1), leaf('leaf2', -42, -1),
        { group: [
          { path: 'M0 0q2-10 13-10q-1 10-13 10q-2-10-13-10q1 10 13 10z', fill: '#6cc060', stroke: 'none' },
          { group: [
            ...[0, 1, 2, 3, 4].map(i => ({ circle: [10 * Math.sin(i * 1.2566), -10 * Math.cos(i * 1.2566), 7.5], fill: '#f583b0' })),
            { circle: [0, 0, 5.5], fill: '#ffd257' },
          ], id: 'flower', origin: [0, 0] },
        ], at: [0, -66], id: 'top' },
      ], at: [480, 252] },
      { poly: [[436, 262], [508, 262], [496, 304], [448, 304]], fill: pot },
      { rect: [430, 250, 84, 14], r: 4, fill: '#d97b4e' },
      { rect: [246, 262, 14, 40], r: 5, fill: dark }, { rect: [280, 262, 14, 40], r: 5, fill: dark },
      { group: [
        { line: [270, 120, 270, 96], stroke: dark, width: 4 },
        { circle: [270, 92, 16], fill: '#ffb31f80', id: 'halo' },
        { circle: [270, 92, 7], fill: '#f0883e', id: 'tip' },
        { path: 'M240 216Q218 226 222 248M300 218Q340 214 361 180', stroke: '#5f7fa8', width: 11, cap: 'round' },
        { rect: [235, 190, 70, 84], r: 20, fill: body },
        { rect: [217, 118, 106, 80], r: 26, fill: '#9db9da' },
        { group: [246, 294].flatMap(x => [{ circle: [x, 152, 12], fill: '#fff' }, { circle: [x, 152, 6], fill: dark }]), id: 'eyes' },
        { path: 'M256 174Q270 188 284 174', stroke: dark, width: 3.5, cap: 'round' },
        { group: [
          { path: 'M18 -10C-6 -14 -6 16 18 14', stroke: '#d9534a', width: 5 },
          { poly: [[52, 8], [78, -20], [86, -14], [54, 20]], fill: '#d9534a' },
          { line: [74, -24, 90, -11], stroke: '#b8403a', width: 5, cap: 'round' },
          { rect: [14, -16, 42, 36], r: 5, fill: '#e8645a' },
          { circle: [0, 0, 7], fill: '#5f7fa8' },
        ], at: [361, 180], id: 'can', origin: [0, 0] },
      ], id: 'robot' },
      { text: 'Small steps, every day', at: [360, 398], size: 20, weight: 600, anchor: 'middle', fill: dark },
    ],
    motion: [
      { move: 'cloud*', by: [30, 0], yoyo: true, dur: 8, stagger: 2 },
      { move: 'drop*', by: [0, 36], dur: 0.5, stagger: 0.17 },
      a('eyes', 'scale', [1, '1 0.1', 1], [0.35, 0.5, 0.65]),
      a('can', 'rotate', [0, 35, 35, 0], [1, 1.7, 3.3, 4]),
      a('water', 'opacity', [0, 1, 1, 0], [1.65, 1.75, 3.3, 3.4]),
      a('stem', 'scale', ['1 0.333', 1, 1], [2, 5, 7.5]),
      a('top', 'translate', [[0, 44], [0, 0], [0, 0]], [2, 5, 7.5]),
      a('leaf1', 'scale', [0, 1, 1], [3, 3.8, 7.5]),
      a('leaf2', 'scale', [0, 1, 1], [4.1, 4.9, 7.5]),
      a('flower', 'scale', [0, 1, 1], [5, 6, 7.5]),
      a('robot', 'translate', [[0, 0], [0, -7], [0, 0], [0, -7], [0, 0]], [6, 6.375, 6.75, 7.125, 7.5]),
      a('halo', 'opacity', [0, 1, 1, 0], [6, 6.4, 7.1, 7.5]),
      a('tip', 'fill', ['#f0883e', '#ffe14d', '#ffe14d', '#f0883e'], [6, 6.4, 7.1, 7.5]),
    ],
  }
}
