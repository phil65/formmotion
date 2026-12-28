export default function draw() {
  const ink = '#22223B', violet = '#6C5CE7'
  const text = (text, x, y, o = {}) => ({ text, at: [x, y], size: 16, fill: ink, ...o })
  const button = (id, label, x, y, w) => ({
    id, group: [{ rect: [x, y, w, 34], r: 8, fill: violet }, text(label, x + w / 2, y + 22, { size: 14, weight: 600, anchor: 'middle', fill: 'white' })],
  })
  const card = (id, label, x, y, extra = []) => ({
    id,
    group: [
      { svg: `<rect x="${x}" y="${y + 1}" width="290" height="60" rx="10" fill="#22223B" opacity=".18" style="filter:blur(2px)"/>` },
      ...extra, { rect: [x, y, 290, 60], r: 10, fill: 'white' }, text(label, x + 18, y + 36, { id: id + 'Text' }),
    ],
  })
  // window, in its own coordinates; it stands at (120, 70)
  const typed = 'Email beta testers', letters = [...typed, '']
  const win = [
    { svg: '<rect y="14" width="1040" height="580" rx="16" fill="#22223B" opacity=".35" style="filter:blur(18px)"/>' },
    { rect: [0, 0, 1040, 580], r: 16, fill: 'white' },
    ...[28, 48, 68].map(x => ({ circle: [x, 30, 6], fill: '#C9C9D3' })),
    text('Launch plan', 520, 36, { size: 18, weight: 600, anchor: 'middle' }),
    button('new', '+ New task', 900, 13, 116),
    ...['To do', 'Doing', 'Done'].flatMap((name, i) => [
      { rect: [24 + 337 * i, 60, 318, 496], r: 12, fill: '#EFEFF4' }, text(name, 42 + 337 * i, 94, { weight: 600 }),
    ]),
    card('log', 'Write changelog', 38, 112),
    card('demo', 'Record demo', 38, 184),
    card('mail', typed, 38, 256),
    card('fix', 'Fix login bug', 375, 112, [
      { id: 'shadow', svg: '<rect x="379" y="130" width="282" height="60" rx="10" fill="#22223B" opacity=".45" style="filter:blur(12px)"/>' },
    ]),
    { circle: [972, 142, 12], fill: '#22B573', id: 'tick' },
    { path: 'M966 142L970.500 146.500L978.500 138', stroke: 'white', width: 2.5, cap: 'round', id: 'check' },
    { rect: [0, 0, 1040, 580], r: 16, fill: ink + '/40', id: 'dim' },
    { id: 'dialog', group: [
      { rect: [300, 185, 440, 210], r: 14, fill: 'white' },
      text('New task', 324, 226, { size: 20, weight: 600 }),
      { rect: [324, 250, 392, 48], r: 8, fill: 'white', stroke: violet, width: 2 },
      ...letters.map((_, i) => text(typed.slice(0, i) + '|', 340, 280, { id: 'typed' + i, size: 17 })),
      button('add', 'Add', 636, 336, 80),
    ] },
  ]
  // cursor, window and held card: positions on the canvas
  const cur = (x, y) => [x - 1300, y - 740]
  const press = (at, id) => [{ at, set: { [id]: { scale: 0.9 }, cursor: { scale: 0.85 } }, dur: 0.12 }, { at: at + 0.14, set: { [id]: { scale: 1 }, cursor: { scale: 1 } }, dur: 0.2 }]
  return {
    version: 0, size: [1280, 720], theme: 'auto', loop: false,
    shapes: [
      { rect: [0, 0, 1280, 720], fill: violet },
      text('Plan less. Ship more.', 640, 630, { size: 48, weight: 700, anchor: 'middle', fill: 'white', id: 'claim' }),
      { group: win, at: [120, 740], id: 'win' },
      { id: 'cursor', at: [1300, 740], origin: [0, 0], group: [{ path: 'M0 0V27L6.500 21L11 31L15.500 29L11 19.500H20Z', fill: 'black', stroke: 'white' }] },
    ],
    motion: letters.map((_, i) => ({
      anim: 'typed' + i, prop: 'opacity', once: true, dur: 12, ease: 'step-end',
      ...(i < 18 ? { values: [i ? 0 : 1, 1, 0, 0], times: [0, (2.9 + 0.1 * i) / 12, (3 + 0.1 * i) / 12, 1] } : { values: [0, 1, 1], times: [0, 4.7 / 12, 1] }),
    })),
    steps: [
      { at: 0, move: { win: [0, -670] }, dur: 1 },
      { at: 1.1, move: { cursor: cur(1086, 106) }, dur: 1 },
      ...press(2.2, 'new'),
      { at: 2.5, show: 'dim' },
      { at: 2.5, grow: 'dialog', from: 'center', dur: 0.35 },
      { at: 4.6, move: { cursor: cur(804, 430) }, dur: 0.6 },
      ...press(5.3, 'add'),
      { at: 5.5, hide: 'dialog, dim' },
      { at: 5.6, grow: 'mail', from: 'center', dur: 0.35 },
      // drag
      { at: 6, move: { cursor: cur(665, 214) }, dur: 0.6 },
      { at: 6.65, show: 'shadow', set: { fix: { rotate: 4 }, cursor: { scale: 0.85 } }, dur: 0.2 },
      { at: 6.85, move: { cursor: cur(1002, 214), fix: [337, 0] }, dur: 1 },
      { at: 8, hide: 'shadow', set: { fix: { rotate: 0 }, cursor: { scale: 1 } }, dur: 0.25 },
      { at: 8.3, move: { cursor: cur(1090, 330) }, dur: 0.5 },
      { at: 8.6, grow: 'tick', from: 'center', set: { fixText: { fill: '#A0A0AE' } }, dur: 0.3 },
      { at: 8.8, draw: 'check', dur: 0.3 },
      { at: 9.5, move: { win: [0, -730], cursor: cur(1310, 380) }, set: { win: { scale: 0.8 } }, dur: 0.9 },
      { at: 10.5, show: 'claim', dur: 0.6 },
    ],
  }
}
