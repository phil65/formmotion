export default function draw() {
  const frames = [115, 133, 187, 133, 115, 133].flatMap((y, i) => {
    const rect = [576 + 96 * i, 90, 84, 120]
    return [
      { rect, r: 8, fill: 'panel', stroke: 'line' },
      { rect, r: 8, fill: 'accent/40', stroke: 'accent', id: `lit${i}` },
      { circle: [618 + 96 * i, y, 10], fill: 'text' },
    ]
  })
  return {
    version: 0,
    size: [1200, 300],
    shapes: [
      { text: 'framesheet', at: [60, 158], size: 72, weight: 800 },
      { text: 'See every frame of your animation', at: [63, 200], size: 22, fill: 'muted' },
      ...frames,
      { line: [570, 74, 570, 226], stroke: 'accent', width: 3, cap: 'round', id: 'playhead' },
    ],
    motion: [
      { move: 'playhead', by: [576, 0], dur: 4 },
      { flash: 'lit*', dur: 4, stagger: 4 / 6, low: 0 },
    ],
  }
}
