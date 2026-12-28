export default function draw() {
  const frames = [118, 140, 184, 150, 128, 152].flatMap((cy, i) => {
    const rect = [600 + 92 * i, 100, 80, 100]
    return [
      { rect, r: 8, fill: 'panel', stroke: 'line' },
      { rect, r: 8, fill: 'accent/40', id: `lit${i}` },
      { circle: [640 + 92 * i, cy, 9], fill: 'text' },
    ]
  })
  return {
    version: 0,
    size: [1200, 300],
    shapes: [
      { text: 'framesheet', at: [60, 156], size: 76, weight: 700 },
      { text: 'See every frame of your animation', at: [63, 198], size: 24, fill: 'muted' },
      ...frames,
      { line: [600, 84, 600, 216], stroke: 'accent', width: 3, cap: 'round', id: 'playhead' },
    ],
    motion: [
      { move: 'playhead', by: [552, 0] },
      { flash: 'lit*', low: 0, dur: 4, decay: 1, stagger: 4 / 6 },
    ],
  }
}
