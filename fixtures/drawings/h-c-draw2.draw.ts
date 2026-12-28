const rows = `GET /orders 0 800
 auth 20 90
  parse token 30 30
  load user 65 40
 list orders 120 330
  query 130 180
  map rows 315 45
  cache write 365 75
 prices 460 210
  fetch rates 470 150
  convert 625 40
 render 680 110`.split('\n').map(l => l.match(/^( *)(.+) (\d+) (\d+)$/))

export default function draw() {
  const x = ms => 180 + ms * 0.8
  const shapes = [0, 200, 400, 600, 800].flatMap(t => [
    { line: [x(t), 92, x(t), 460], opacity: 0.5 },
    { text: `${t} ms`, at: [x(t), 82], size: 12, anchor: 'middle', fill: 'muted' },
  ])
  const trace = [], motion = []
  // values at seconds of the 6.6 s loop: 4 s replay, 2 s hold, 0.6 s fade
  const anim = (id, prop, values, secs) =>
    motion.push({ anim: id, prop, values, times: [...secs.map(s => s / 6.6), 1], dur: 6.6 })
  rows.forEach(([, { length: level }, name, start, dur], i) => {
    const y = 98 + i * 30, s = +start, d = +dur, end = (s + d) / 200
    shapes.push({ text: name, at: [32 + level * 16, y + 16], size: 13 })
    trace.push(
      { rect: [x(s), y, d * 0.8, 22], r: 3, fill: ['blue', 'purple', 'teal'][level], id: `bar${i}`, origin: 'left' },
      { text: `${d} ms`, at: [x(s + d) + (i ? 12 : -12), y + 16], size: 12, id: `ms${i}`, ...(!i && { anchor: 'end', fill: 'bg' }) },
    )
    anim(`bar${i}`, 'scale', ['0 1', '0 1', 1, 1], [0, s / 200, end])
    anim(`ms${i}`, 'opacity', [0, 0, 1, 1], [0, end, end + 0.1])
  })
  trace.push({ line: [180, 92, 180, 460], stroke: 'text', id: 'now' })
  anim('now', 'translate', [[0, 0], [640, 0], [640, 0]], [0, 4])
  anim('trace', 'opacity', [1, 1, 0], [0, 6])
  shapes.push({ group: trace, id: 'trace' })
  return { version: 0, title: 'Request trace', size: [900, 480], shapes, motion }
}
