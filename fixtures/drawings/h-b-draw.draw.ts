const N = [0, 1, 2, 3, 4]
const amber = '#f5a524'

// tiles are drawn in the API box (centre 100, 215); offsets from there
const queue = (i) => [240, i * 52 - 109]
const result = (i) => [800, i * 52 - 109]
const worker = (i) => [582, i * 120 - 135]

const box = (id, label, x, y, w, h, tx, ty) => ({
  id,
  group: [
    { rect: [x, y, w, h], r: 10, fill: 'panel', stroke: 'line', width: 2, id: id + 'Box' },
    { text: label, at: [tx, ty], size: 16, weight: 600, anchor: 'middle' },
  ],
})
const frame = (id, label, x) => {
  const f = box(id, label, x, 40, 120, 320, x + 60, 68)
  f.group.push(...N.map((i) => ({ rect: [x + 37, 83 + i * 52, 46, 46], r: 8, fill: 'bg', stroke: 'line', dash: true })))
  return f
}
const arrow = (id, x, y, X, Y) => ({
  id,
  path: `M${x} ${y}C${x + 55} ${y} ${X - 55} ${Y} ${X} ${Y}M${X - 7} ${Y - 5}L${X} ${Y}L${X - 7} ${Y + 5}`,
  stroke: 'muted',
  width: 2,
})
const phases = ['Start', 'Enqueue', 'Work', 'Retry', 'Done']
// own captions: `say` would blink at every step of a phase
const phase = (name, { show, ...first }, ...rest) => {
  const before = phases[phases.indexOf(name) - 1]
  return [{ ...first, show: show ? `${show}, ${name}` : name, ...(before && { hide: before }) }, ...rest]
}
const fill = (color) => ({ fill: color })
const stroke = (color) => ({ stroke: color })

export default function draw() {
  return {
    version: 0,
    size: [1000, 460],
    end: 1.2,
    shapes: [
      arrow('e0', 166, 200, 273, 200),
      ...[80, 200, 320].flatMap((y, i) => [arrow('e1' + i, 406, 200, 513, y), arrow('e2' + i, 726, y, 833, 200)]),
      box('api', 'API', 40, 145, 120, 110, 100, 175),
      frame('queue', 'Queue', 280),
      ...['A', 'B', 'C'].map((n, i) => box('w' + n, 'Worker ' + n, 520, 40 + i * 120, 200, 80, 585, 86 + i * 120)),
      frame('results', 'Results', 840),
      ...phases.map((text) => ({ text, id: text, at: [500, 420], size: 20, weight: 600, anchor: 'middle' })),
      ...N.map((i) => ({
        id: 'j' + (i + 1),
        group: [
          { rect: [80, 195, 40, 40], r: 7, fill: 'muted', id: 't' + (i + 1) },
          { text: String(i + 1), at: [100, 221], size: 17, weight: 700, anchor: 'middle', fill: 'bg' },
        ],
      })),
    ],
    steps: [
      ...phase('Start', { show: 'api, queue, wA, wB, wC, results', stagger: 0.08 }, { show: 'e*' }),
      ...phase('Enqueue', ...N.map((i) => ({ show: 'j' + (i + 1), move: { ['j' + (i + 1)]: queue(i) }, dur: 0.5, hold: 0.6 }))),
      ...phase(
        'Work',
        { move: { j1: worker(0), j2: worker(1), j3: worker(2) }, set: { 'w*Box': stroke('blue') } },
        { set: { 't1, t3': fill('green'), t2: fill('red'), wBBox: stroke('red') } },
        { move: { j1: result(0), j3: result(1) }, set: { 'wABox, wCBox': stroke('line') } },
      ),
      ...phase(
        'Retry',
        { move: { j2: queue(1) }, set: { t2: fill(amber), wBBox: stroke('line') } },
        { move: { j4: worker(0), j5: worker(2) }, set: { 'wABox, wCBox': stroke('blue') } },
        { move: { j4: result(2), j5: result(3) }, set: { 't4, t5': fill('green'), 'wABox, wCBox': stroke('line') } },
      ),
      ...phase(
        'Done',
        { move: { j2: worker(1) }, set: { wBBox: stroke('blue') } },
        { set: { t2: fill('green') } },
        { move: { j2: result(4) }, set: { wBBox: stroke('line') } },
      ),
    ],
  }
}
