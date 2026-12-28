export default function draw() {
  const dots = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6
    return { circle: [120 + 80 * Math.sin(a), 120 - 80 * Math.cos(a), 9], fill: 'accent', id: `dot${i}` }
  })
  return {
    version: 0,
    size: [240, 240],
    theme: 'auto',
    accent: '#3b82f6',
    shapes: [...dots, { rect: [96, 96, 48, 48], r: 10, fill: 'accent', id: 'box' }],
    motion: [{ flash: 'dot*', stagger: 0.1 }, { spin: 'box' }, { pulse: 'box', scale: 1.12 }],
  }
}
