export default function draw() {
  const dark = '#2B2D42', shadows = [], marks = [], balls = [], motion = [], steps = []
  const text = (text, x, y, size, more = {}) => ({ text, at: [x, y], size, fill: dark, anchor: 'middle', ...more })
  const labels = [text('Same drop, different bounce', 640, 72, 40, { weight: 700 })]

  // balls: name, share, colour, x, at rest
  for (const [name, r, fill, x, rest] of [
    ['Lively', 0.6, '#EF476F', 320, 6.6], ['Calm', 0.4, '#FFB703', 640, 4.1], ['Heavy', 0.2, '#118AB2', 960, 2.9],
  ]) {
    const frames = Array.from({ length: Math.round(rest * 30) + 1 }, (_, i) => {
      const t = Math.max(1, i / 30) + 1e-6
      let start = 0.3, top = 360, dur = 1.4
      while (t >= start + dur && top > 0.5) { start += dur; top *= r; dur *= Math.sqrt(r) }
      const u = (t - start) / dur, press = Math.max(0, 1 - (t - start) / 0.1)
      return {
        h: Math.max(0, 4 * top * u * (1 - u) * (1 - press)),
        flat: 0.36 * Math.sqrt(top / r / 360) * press,
      }
    })
    const anim = (id, prop, f) => motion.push({ anim: id, prop, dur: rest, once: true, values: frames.map(f) })
    const n = (v) => +v.toFixed(3)
    shadows.push({ ellipse: [x, 548, 46, 6], fill: dark, id: name + 'Shadow' })
    marks.push({ line: [x - 80, 504 - 360 * r, x + 80, 504 - 360 * r], stroke: fill, width: 4, dash: [14, 10], id: name + 'Peak' })
    balls.push({ circle: [x, 144, 36], fill, origin: 'bottom', id: name })
    labels.push(text(`${name} ${r * 100} %`, x, 594, 26, { weight: 600 }), text('at rest', x, 626, 20, { id: name + 'Rest' }))
    anim(name, 'translate', ({ h }) => [0, n(360 - h)])
    anim(name, 'scale', ({ flat }) => `${n(1 + flat * 0.7)} ${n(1 - flat)}`)
    anim(name + 'Shadow', 'scale', ({ h }) => n(1 - h / 600))
    anim(name + 'Shadow', 'opacity', ({ h }) => n(0.45 - h / 1200))
    steps.push({ at: 1.7 + 0.7 * Math.sqrt(r), show: name + 'Peak' }, { at: rest, show: name + 'Rest' })
  }

  // clock: one text per tenth
  for (let i = 0; i <= 56; i++) {
    const last = i < 56 ? 0 : 1
    labels.push(text((i / 10).toFixed(1) + ' s', 640, 684, 32, { font: 'mono', id: 'clock' + i }))
    motion.push({ anim: 'clock' + i, prop: 'opacity', dur: 8, once: true, ease: 'step-end',
      values: [i ? 0 : 1, 1, last, last], times: [0, (0.99 + i / 10) / 8, (1.09 + i / 10) / 8, 1] })
  }

  return {
    version: 0, size: [1280, 720], theme: 'auto', loop: false,
    shapes: [{ rect: [0, 0, 1280, 720], fill: '#FFF8EC' }, ...shadows,
      { line: [160, 540, 1120, 540], stroke: dark, width: 4, cap: 'round' }, ...marks, ...balls, ...labels],
    motion, steps: steps.sort((a, b) => a.at - b.at),
  }
}
