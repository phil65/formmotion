export default function draw() {
  const data = { core: 12.4, cli: 8.1, docs: 21.7, web: 34.9, sdk: 5.3, plugins: 16 }
  return {
    version: 0,
    title: 'Build time per package (s)',
    size: [720, 314],
    shapes: Object.entries(data).flatMap(([name, s], i) => {
      const y = 76 + i * 38
      return [
        { text: name, at: [86, y + 17], anchor: 'end' },
        { rect: [96, y, s * 16, 24], id: `bar${i}`, ...(name === 'web' && { fill: 'accent' }) },
        { text: s.toFixed(1), at: [104 + s * 16, y + 17], id: `value${i}` },
      ]
    }),
    steps: [{ grow: 'bar*', from: 'left', stagger: 0.15, dur: 0.6 }],
    motion: Object.keys(data).map((_, i) => {
      const dur = 0.9 + i * 0.15
      return { anim: `value${i}`, prop: 'opacity', values: [0, 0, 1], times: [0, 1 - 0.3 / dur, 1], dur, once: true }
    }),
    loop: false,
  }
}
