export default function draw() {
  const data = { // later ones pass in front
    Kiln: ['#F94144', 40, 48, 55, 60, 62, 64],
    Quill: ['#F9C74F', 15, 28, 44, 50, 52, 50],
    Moss: ['#90BE6D', 30, 42, 60, 82, 95, 104],
    Ember: ['#F3722C', 5, 8, 14, 30, 58, 90],
    Harbor: ['#4CC9F0', 22, 24, 30, 45, 80, 130],
  }
  const names = Object.keys(data), fill = 'white', others = names.slice(0, 4)
  const ease = x => (x = Math.min(1, Math.max(0, x)), x * x * (3 - 2 * x))
  const value = (n, t) => {
    const y = Math.max(0, (t - 1) / 1.6), i = Math.min(4, Math.floor(y + 1e-9)), d = data[n]
    return (d[i + 1] + (d[i + 2] - d[i + 1]) * (y - i)) * ease(t)
  }
  const passed = names.flatMap(a => names.map(b => { // when b overtakes a
    for (let t = 1; t < 9; t += 0.01) if (value(a, t) > value(b, t) && value(a, t + 0.01) <= value(b, t + 0.01)) return [a, b, t]
  })).filter(Boolean)
  const row = (n, t) => names.filter(m => value(m, 1) > value(n, 1)).length
    + passed.reduce((s, [a, b, c]) => s + ((a == n) - (b == n)) * ease((t - c) / 0.4 + 0.5), 0)
  const anim = (id, prop, f) => ({ anim: id, prop, dur: 9, once: true, values: Array.from({ length: 136 }, (_, i) => f(i / 15)) })
  const px = x => +x.toFixed(1)
  const width = (n, t) => px(value(n, t) * 860 / Math.max(40, ...names.map(m => value(m, t))))
  const number = (id, x, y, w, h, css) => ({ id, svg: `<foreignObject x="${x}" y="${y}" width="${w}" height="${h}"><div xmlns="http://www.w3.org/1999/xhtml" class="n" style="font-size:${h}px;line-height:1;${css}"/></foreignObject>` })
  return {
    version: 0, size: [1280, 720], loop: false,
    shapes: [
      { svg: '<style>@property --n{syntax:"&lt;integer>";inherits:true;initial-value:0}text,.n{font-family:system-ui,sans-serif}.n{font-variant-numeric:tabular-nums}.n::after{counter-reset:n var(--n);content:counter(n)}</style>' },
      { rect: [0, 0, 1280, 720], fill: '#0F1B2D' },
      { id: 'title', text: 'Weekly downloads, in thousands', at: [48, 70], size: 38, weight: 700, fill },
      ...names.map(n => ({ id: n, group: [
        { id: n + 'Name', text: n, at: [48, 142], size: 30, weight: 600, fill },
        { id: n + 'Bar', rect: [170, 104, 0, 56], r: 6, fill: data[n][0] },
        number(n + 'Value', 184, 116, 100, 32, 'color:#fff;font-weight:600'),
      ] })),
      number('year', 832, 550, 400, 150, 'color:#66758c;font-weight:800;text-align:right'),
      { id: 'note', text: 'Harbor: 6x in five years', at: [1232, 540], anchor: 'end', size: 40, weight: 700, fill: data.Harbor[0] },
    ],
    motion: [
      ...names.flatMap(n => [
        anim(n, 'translate', t => [0, px(78 * row(n, t))]),
        anim(n + 'Bar', 'width', t => width(n, t) + 'px'),
        anim(n + 'Value', 'translate', t => [width(n, t), 0]),
        anim(n + 'Value', '--n', t => Math.round(value(n, t))),
      ]),
      anim('year', '--n', t => 2019 + Math.max(0, Math.floor((t - 1) / 1.6 + 1e-9))),
    ],
    steps: [
      { at: 0, show: ['title', 'year', '*Name', '*Value'] },
      { at: 9, set: Object.fromEntries(others.map(n => [n, { opacity: 0.35 }])), dur: 0.5 },
      { at: 9.5, show: 'note' },
    ],
  }
}
