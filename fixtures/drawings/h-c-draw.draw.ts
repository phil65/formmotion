const rows: [number, string, number, number][] = [ // level, name, start, duration
  [0, 'GET /orders', 0, 800], [1, 'auth', 20, 90], [2, 'parse token', 30, 30], [2, 'load user', 65, 40],
  [1, 'list orders', 120, 330], [2, 'query', 130, 180], [2, 'map rows', 315, 45], [2, 'cache write', 365, 75],
  [1, 'prices', 460, 210], [2, 'fetch rates', 470, 150], [2, 'convert', 625, 40], [1, 'render', 680, 110]]
const colors = ['blue', 'teal', 'orange'], x = ms => 210 + ms * 0.77, y = i => 98 + i * 30
const dur = 6.6, at = s => s / dur

export default () => ({
  version: 0, title: 'Request trace', size: [900, 480],
  shapes: [
    ...[0, 200, 400, 600, 800].flatMap(t => [
      { line: [x(t), 90, x(t), 458], width: 1 },
      { text: `${t} ms`, at: [x(t), 82], size: 12, anchor: 'middle', fill: 'muted' }]),
    ...rows.map(([l, name], i) => ({ text: name, at: [32 + l * 18, y(i) + 15], size: 14 })),
    { group: [
      { group: rows.map(([l, , s, d], i) => ({ rect: [x(s), y(i), d * 0.77, 20], r: 3, fill: colors[l] })), id: 'bars' },
      ...rows.map(([, , s, d], i) => ({
        text: `${d} ms`, at: [x(s + d) + (i ? 12 : -8), y(i) + 15], size: 12, id: `d${i}`,
        ...(!i && { anchor: 'end', fill: 'bg', weight: 600 }) })),
      { line: [x(0), 90, x(0), 458], stroke: 'text', id: 'now' }], id: 'run' }],
  motion: [
    { anim: 'bars', prop: 'clip-path', values: ['inset(0 100% 0 0)', 'inset(0 0 0 0)', 'inset(0 0 0 0)'], times: [0, at(4), 1], dur, ease: 'linear' },
    { anim: 'now', prop: 'translate', values: ['0 0', '616px 0', '616px 0'], times: [0, at(4), 1], dur, ease: 'linear' },
    ...rows.map(([, , s, d], i) => ({
      anim: `d${i}`, prop: 'opacity', values: [0, 0, 1, 1], times: [0, at((s + d) / 200), at((s + d) / 200 + 0.1), 1], dur })),
    { anim: 'run', prop: 'opacity', values: [1, 1, 0], times: [0, at(6), 1], dur }],
})
