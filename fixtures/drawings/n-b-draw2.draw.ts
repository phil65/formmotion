export default function draw() {
  const box = (label, x, y, fill = 'panel', stroke = 'muted') => [
    {rect: [x, y, 130, 48], r: 10, fill, stroke},
    {text: label, at: [x + 65, y + 29], size: 15, weight: 600, anchor: 'middle'},
  ]
  // line d ends at x, y; the head points on from there in direction dx, dy
  const arrow = (d, x, y, dx, dy, label = '', at = [0, 0], anchor = 'middle') => [
    {path: `${d}L${x} ${y}`, stroke: 'muted'},
    {poly: [[x + 8 * dx, y + 8 * dy], [x + 5 * dy, y + 5 * dx], [x - 5 * dy, y - 5 * dx]], fill: 'muted'},
    ...(label ? [{text: label, at, size: 13, anchor}] : []),
  ]
  return {
    version: 0,
    size: [960, 480],
    theme: 'light',
    shapes: [
      box('Idle', 40, 150),
      box('Connecting', 290, 150),
      box('Connected', 540, 150, 'green/30', 'green'),
      box('Closed', 790, 150),
      {rect: [786, 146, 138, 56], r: 14, fill: 'none', stroke: 'muted'},
      box('Failed', 290, 330, 'panel', 'red'),
      box('Reconnecting', 540, 330),
      {circle: [105, 96, 7], fill: 'text'},
      arrow('M105 103', 105, 142, 0, 1),
      arrow('M170 174', 282, 174, 1, 0, 'open()', [230, 164]),
      arrow('M420 174', 532, 174, 1, 0, 'handshake ok', [480, 164]),
      arrow('M670 174', 778, 174, 1, 0, 'close()', [728, 164]),
      arrow('M355 198', 355, 322, 0, 1, 'timeout', [365, 268], 'start'),
      arrow('M585 150V120Q585 104 605 104Q625 104 625 120', 625, 142, 0, 1, 'heartbeat', [605, 94]),
      arrow('M585 198', 585, 322, 0, 1, 'connection lost', [575, 268], 'end'),
      arrow('M625 330', 625, 206, 0, -1, 'resumed', [635, 268], 'start'),
      arrow('M540 354', 428, 354, -1, 0, '5 tries failed', [480, 344]),
      arrow('M290 354H121Q105 354 105 338', 105, 206, 0, -1, 'reset()', [115, 268], 'start'),
    ].flat(),
  }
}
