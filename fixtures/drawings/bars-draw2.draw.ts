export default function draw() {
  const data = { core: 12.4, cli: 8.1, docs: 21.7, web: 34.9, sdk: 5.3, plugins: 16 }
  return {
    version: 0,
    title: 'Build time per package (s)',
    size: [720, 300],
    shapes: Object.entries(data).flatMap(([name, v], i) => {
      const y = 72 + i * 36
      return [
        { text: name, at: [90, y + 17], anchor: 'end' },
        { rect: [100, y, v * 16, 24], r: 4, fill: name == 'web' ? 'accent' : 'muted', id: 'bar' + i },
        { text: v.toFixed(1), at: [108 + v * 16, y + 17], id: 'value' + i },
      ]
    }),
    loop: false,
    steps: [
      { grow: 'bar*', from: 'left', stagger: 0.15 },
      { at: 0.6, show: 'value*', stagger: 0.15 },
    ],
  }
}
