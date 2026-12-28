export default function draw() {
  const ink = '#1E2A44', blue = '#3B6EF5', green = '#1FA971', white = '#fff'
  const box = { fill: white, stroke: ink, width: 3 }
  const text = (text, x, y, size, more = {}) => ({ text, at: [x, y], size, weight: 600, anchor: 'middle', fill: ink, ...more })
  const card = { rect: [-88, -32, 176, 64], r: 14 }
  const captions = [
    [0, 'Signing in without a password'],
    [1.5, '1. The website sends a challenge'],
    [3.5, '2. You unlock your phone'],
    [5.5, '3. The phone signs the challenge'],
    [7.5, '4. The website checks the signature'],
    [9, 'The key never leaves your phone'],
  ]
  const ridges = [0, 1, 2, 3, 4].map(i => {
    const r = 10 + 10 * i, y = 58 - 2 * i * i
    return { path: `M${-r * 0.85} ${y - 6}Q${-r} ${y / 2} ${-r} 0A${r} ${r * 1.15} 0 0 1 ${r} 0Q${r} ${y / 2} ${r * 0.8} ${y + 4}`, id: `ridge${i + 1}` }
  })
  const finger = [{ path: 'M0 0V62', id: 'ridge0' }, ...ridges].map(p => ({ ...p, stroke: blue, width: 4.5, cap: 'round' }))

  return {
    version: 0, size: [1280, 720], theme: 'auto', loop: false,
    shapes: [
      { rect: [0, 0, 1280, 720], fill: '#F5F7FB' },
      { id: 'phone', at: [-220, 350], group: [
        text('Your phone', 0, -212, 26),
        { rect: [-100, -190, 200, 380], r: 30, ...box },
        { rect: [-88, -178, 176, 356], r: 20, fill: '#E6ECFA', id: 'screen' },
        { line: [-20, -164, 20, -164], stroke: ink, width: 5, cap: 'round' },
        { group: finger, id: 'finger' },
        text('Welcome back', 0, 8, 22, { fill: white, id: 'welcome' }),
      ] },
      { id: 'server', at: [1500, 350], group: [
        text('Website', 0, -212, 26),
        ...[-124, 0, 124].flatMap((y, i) => [
          { rect: [-100, y - 55, 200, 110], r: 14, ...box },
          { circle: [-70, y, 9], fill: '#C3CBDB', id: `light${i}` },
          { line: [66, y - 14, 66, y + 14], stroke: '#C3CBDB', width: 5, cap: 'round' },
          { line: [80, y - 14, 80, y + 14], stroke: '#C3CBDB', width: 5, cap: 'round' },
        ]),
        { id: 'tick', group: [
          { circle: [0, 0, 46], fill: green, stroke: white, width: 5 },
          { path: 'M-20 1L-6 15L20 -13', stroke: white, width: 8, cap: 'round' },
        ] },
      ] },
      { id: 'ask', at: [1000, 350], group: [{ ...card, fill: blue }, text("Prove it's you", 0, 8, 22, { fill: white })] },
      { id: 'signed', at: [280, 350], group: [
        { ...card, fill: green },
        { circle: [-56, 0, 9], stroke: white, width: 4, fill: 'none' },
        { path: 'M-47 0H-22V9M-32 0V7', stroke: white, width: 4, cap: 'round' },
        text('Signed', 26, 8, 22, { fill: white }),
      ] },
      ...captions.map(([, c], i) => text(c, 640, 650, 34, { id: `cap${i}` })),
    ],
    motion: [{ anim: 'tick', prop: 'scale', values: [0, 0, 1.2, 1, 1], times: [0, 8.15 / 11, 8.4 / 11, 8.55 / 11, 1], dur: 11, once: true }],
    steps: [
      ...captions.map(([at], i) => ({ at, show: `cap${i}`, ...(i && { hide: `cap${i - 1}` }) })),
      { at: 0, move: { phone: [500, 0], server: [-500, 0] }, dur: 1.2 },
      { at: 1.5, show: 'ask' },
      { at: 1.8, move: { ask: [-720, 0] }, dur: 1.6, ease: 'ease-in-out' },
      { at: 3.5, set: { ask: { scale: 0 } }, dur: 0.3 },
      { at: 3.7, draw: 'ridge*', stagger: 0.14, dur: 0.5 },
      { at: 4.95, set: { 'ridge*': { stroke: green } }, dur: 0.3 },
      { at: 5.5, show: 'signed' },
      { at: 5.8, move: { signed: [720, 0] }, dur: 1.4, ease: 'ease-in-out' },
      { at: 7.2, set: { signed: { scale: 0 } }, dur: 0.3 },
      ...[0, 1, 2].map(i => ({ at: 7.5 + i * 0.2, set: { [`light${i}`]: { fill: green } }, dur: 0.2 })),
      { at: 9, set: { screen: { fill: green } }, hide: 'finger', dur: 0.4 },
      { at: 9.3, show: 'welcome' },
    ],
  }
}
