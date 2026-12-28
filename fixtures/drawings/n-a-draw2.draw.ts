export default function draw() {
  const X = [110, 330, 550, 770], shapes = [], steps = []
  ;['CLI', 'Browser', 'Auth server', 'API'].forEach((name, i) => shapes.push(
    { line: [X[i], 72, X[i], 572], dash: true },
    { rect: [X[i] - 70, 28, 140, 44], r: 8, fill: 'panel', stroke: 'line' },
    { text: name, at: [X[i], 55], weight: 600, anchor: 'middle' }))
  ;[[0, 2, 'request device code'], [2, 0, 'code + URL'], [0, 1, 'open URL'], [1, 2, 'enter code, approve'],
    [0, 2, 'poll for token'], [2, 0, 'access token'], [0, 3, 'GET /me'], [3, 0, '200 OK']].forEach(([a, b, text], i) => {
    const y = 126 + i * 57, x = X[b], d = Math.sign(b - a), at = i * 1.2
    // two columns apart: label in the sender's gap, off the lifeline in the middle
    const mid = Math.abs(b - a) == 2 ? X[a] + d * 110 : (X[a] + x) / 2
    shapes.push(
      { line: [X[a], y, x - d * 7, y], id: 'l' + i, stroke: 'accent', width: 2, dash: b < a },
      { poly: [[x, y], [x - d * 10, y - 5], [x - d * 10, y + 5]], id: 'h' + i, fill: 'accent' },
      { text, at: [mid, y - 9], id: 't' + i, anchor: 'middle', fill: 'accent' })
    if (i) steps.push({ at, set: { ['l' + (i - 1)]: { stroke: 'muted' }, ['h' + (i - 1)]: { fill: 'muted' }, ['t' + (i - 1)]: { fill: 'muted' } } })
    // grow, not draw: a drawn line loses its dashes
    steps.push({ at, grow: 'l' + i, from: d > 0 ? 'left' : 'right', dur: 0.5 }, { at: at + 0.5, show: `h${i}, t${i}` })
  })
  return { version: 0, size: [880, 600], theme: 'light', shapes, steps, loop: 12 }
}
