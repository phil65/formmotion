export default function draw() {
  const cx = { api: 110, queue: 350, work: 620, results: 890 }
  // column and row -> offset of a tile from its place in the API box
  const to = (col, row) => [cx[col] - cx.api, (col === 'work' ? 106 * row : 52 * row) - 106]
  const box = (id, label, col, y, w, h, rows) => ({ group: [
    { rect: [cx[col] - w / 2, y, w, h], r: 10, fill: 'panel', stroke: 'line', id },
    { text: label, at: [cx[col], y + 24], weight: 600, anchor: 'middle' },
    ...[...Array(rows).keys()].map(i => ({ rect: [cx[col] - 20, y + 36 + 52 * i, 40, 40], r: 6, fill: 'bg', stroke: 'line', dash: true })),
  ], id: 'box-' + id })
  const arrow = (x, y, i) => ({ path: `M${x} ${y}h104l-7 -5l7 5l-7 5`, stroke: 'muted', id: 'arrow' + i })
  const stroke = (color, ...ids) => Object.fromEntries(ids.map(id => [id, { stroke: color }]))
  const fill = (color, ...ids) => Object.fromEntries(ids.map(id => [id, { fill: color }]))
  return {
    version: 0, size: [1000, 430], loop: 16,
    shapes: [
      box('api', 'API', 'api', 150, 120, 88, 0),
      box('queue', 'Queue', 'queue', 44, 120, 300, 5),
      ...['A', 'B', 'C'].map((n, i) => box(n, 'Worker ' + n, 'work', 44 + 106 * i, 180, 88, 0)),
      box('results', 'Results', 'results', 44, 120, 300, 5),
      arrow(178, 206, 0),
      ...[418, 718].flatMap((x, c) => [0, 1, 2].map(i => arrow(x, 100 + 106 * i, 1 + 3 * c + i))),
      ...[1, 2, 3, 4, 5].map(n => ({ group: [
        { rect: [-20, -20, 40, 40], r: 6, fill: 'text', id: 't' + n },
        { text: n, at: [0, 6], size: 16, weight: 700, anchor: 'middle', fill: 'bg' },
      ], at: [110, 206], id: 'j' + n })),
    ],
    steps: [
      { at: 0, show: 'box-*', stagger: 0.12, say: 'Start' },
      { at: 1.1, draw: 'arrow*', stagger: 0.05 },
      { at: 2, show: 'j*', stagger: 0.5, say: 'Enqueue' },
      ...[0, 1, 2, 3, 4].map(i => ({ at: 2.35 + 0.5 * i, move: { ['j' + (i + 1)]: to('queue', i) } })),
      { at: 5, move: { j1: to('work', 0), j2: to('work', 1), j3: to('work', 2) }, say: 'Work' },
      { at: 5.6, set: stroke('blue', 'A', 'B', 'C'), move: { j4: to('queue', 0), j5: to('queue', 1) } },
      { at: 6.6, set: { ...fill('green', 't1', 't3'), ...fill('red', 't2'), ...stroke('red', 'B') }, dur: 0.3 },
      { at: 7.2, move: { j1: to('results', 0), j3: to('results', 1) }, set: stroke('line', 'A', 'C') },
      { at: 8, move: { j2: to('queue', 2) }, set: { ...fill('yellow', 't2'), ...stroke('line', 'B') }, say: 'Retry' },
      { at: 8.7, move: { j4: to('work', 0), j5: to('work', 2) } },
      { at: 9.3, set: stroke('blue', 'A', 'C'), move: { j2: to('queue', 0) } },
      { at: 10, set: fill('green', 't4', 't5'), dur: 0.3 },
      { at: 10.4, move: { j4: to('results', 2), j5: to('results', 3) }, set: stroke('line', 'A', 'C') },
      { at: 11, move: { j2: to('work', 1) }, say: 'Done' },
      { at: 11.6, set: stroke('blue', 'B') },
      { at: 12.6, set: fill('green', 't2'), dur: 0.3 },
      { at: 13.1, move: { j2: to('results', 4) }, set: stroke('line', 'B') },
    ],
  }
}
