export default function draw() {
  const ink = '#101418', paper = '#F4F1EA', orange = '#FF6B35'
  // the whole line is set each time, only `on` is painted: words and letters land exactly where the font puts them
  const part = (id, before, on, after, x, y) => ({ id, svg: `<text x="${x}" y="${y}" font-size="110" font-weight="700" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" text-anchor="middle" fill="none">${before}<tspan fill="${paper}">${on}</tspan>${after}</text>` })
  const line = 'Less waiting.', letters = [...line].map((_, i) => i).filter(i => line[i] != ' ')
  return {
    version: 0, size: [1280, 720], loop: false,
    shapes: [
      { rect: [0, 0, 1280, 720], fill: ink },
      { id: 'first', group: [
        ...letters.map(i => part('l' + i, line.slice(0, i), line[i], line.slice(i + 1), 640, 524)),
        { rect: [0, 428, 1280, 130], fill: ink },
        { id: 'strike', line: [568, 372, 957, 372], stroke: orange, width: 12 },
      ] },
      part('more', '', 'More', ' building.', -260, 399),
      part('building', 'More ', 'building.', '', 1540, 399),
      { id: 'disc', circle: [640, 360, 740], fill: orange },
      { id: 'tarn', text: 'Tarn 2.0', at: [640, 370], size: 170, weight: 700, anchor: 'middle', fill: ink },
      { id: 'rule', line: [400, 416, 880, 416], stroke: ink, width: 8 },
      { id: 'out', text: 'Out today', at: [640, 478], size: 36, font: 'mono', anchor: 'middle', fill: ink },
    ],
    motion: [
      { anim: 'first', prop: 'translate', values: [[0, 0], [0, 0], [0, -440]], times: [0, 2.2 / 2.6, 1], dur: 2.6, ease: 'ease-in', once: true },
      { anim: 'tarn', prop: 'scale', values: [0.7, 0.7, 1], times: [0, 0.88, 1], dur: 5, ease: 'cubic-bezier(.34,1.56,.64,1)', once: true },
      { anim: 'tarn', prop: 'opacity', values: [0, 0, 1, 1], times: [0, 0.879, 0.88, 1], dur: 5, once: true },
    ],
    steps: [
      ...letters.map(i => ({ at: 0.4 + i * 0.045, move: { ['l' + i]: [0, -125] }, dur: 0.36 })),
      { at: 1.8, draw: 'strike', dur: 0.4 },
      { at: 2.6, move: { more: [900, 0], building: [-900, 0] }, dur: 0.5 },
      { at: 3.9, grow: 'disc', from: 'center', dur: 0.5 },
      { at: 5, draw: 'rule', dur: 0.5 },
      { at: 5.5, show: 'out' },
    ],
  }
}
