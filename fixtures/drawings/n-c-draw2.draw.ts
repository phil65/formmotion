const x = (i) => 56 + i * 52, y = (v) => 372 - v * 17
const label = { size: 12, fill: 'muted' }

const series = (id, name, fill, at, values) => ({
  shapes: [
    { path: 'M' + values.map((v, i) => `${x(i)} ${y(v)}`).join('L'), id, stroke: fill, width: 2 },
    ...values.map((v, i) => ({ circle: [x(i), y(v), 3.5], fill, id: `${id}-${i}` })),
    { text: `${name} ${values[11]}`, at: [x(11) + 12, y(values[11]) + 4], size: 13, weight: 600, fill, id: `${id}Name` },
  ],
  // left to right in 1.5 s; the draw step always takes 0.5 s
  motion: {
    anim: id, prop: 'clip-path', once: true, dur: at + 1.5, times: [0, at / (at + 1.5), 1],
    values: ['inset(-5px 100% -5px -5px)', 'inset(-5px 100% -5px -5px)', 'inset(-5px)'],
  },
  steps: [
    { at, show: `${id}-*`, stagger: 1.5 / 11 },
    { at: at + 1.5, show: `${id}Name` },
  ],
})

export default function draw() {
  const all = [
    series('off', 'Without cache', 'muted', 0.3, [9.2, 9.6, 10.1, 9.8, 10.7, 11.3, 11.0, 12.1, 12.6, 12.4, 13.3, 13.8]),
    series('on', 'With cache', 'accent', 2.3, [9.0, 8.1, 7.4, 6.2, 5.9, 5.1, 5.4, 4.6, 4.3, 4.5, 3.9, 3.7]),
  ]
  return {
    version: 0,
    size: [800, 420],
    title: 'Build time per week',
    shapes: [
      { text: 'minutes, median', at: [32, 74], size: 13, fill: 'muted' },
      ...[0, 4, 8, 12, 16].flatMap((v) => [
        { line: [x(0), y(v), x(11), y(v)], width: 1 },
        { text: `${v}`, at: [44, y(v) + 4], anchor: 'end', ...label },
      ]),
      ...Array.from({ length: 12 }, (_, i) => ({ text: `W${i + 1}`, at: [x(i), 394], anchor: 'middle', ...label })),
      ...all.flatMap((s) => s.shapes),
    ],
    motion: all.map((s) => s.motion),
    steps: all.flatMap((s) => s.steps),
    loop: false,
  }
}
