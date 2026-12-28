export default function draw() {
  const dots = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6
    return { circle: [120 + 84 * Math.sin(a), 120 - 84 * Math.cos(a), 10], fill: 'accent', id: `dot${i}` }
  })
  return {
    version: 0,
    theme: 'auto',
    accent: '#3b82f6',
    size: [240, 240],
    shapes: [...dots, { rect: [98, 98, 44, 44], r: 10, fill: 'accent', id: 'core' }],
    motion: [
      { flash: 'dot*', dur: 1.2, stagger: 0.1 },
      { spin: 'core', dur: 6 },
      { pulse: 'core', scale: 1.12, dur: 2 },
    ],
  }
}
