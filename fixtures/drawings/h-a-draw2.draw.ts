export default function draw() {
  const layers = [
    ['Apps', 'blue', 'desktop, web, cli'],
    ['Features', 'purple', 'editor, export, sync, search'],
    ['Core', 'green', 'theme, model, storage'],
    ['Base', 'orange', 'types, utils, logger'],
  ]
  return {
    version: 0,
    title: 'Package graph',
    size: [1000, 640],
    theme: 'light',
    dir: 'down',
    nodes: Object.fromEntries(layers.flatMap(([, color, ids]) => ids.split(', ').map(id => [id, { color }]))),
    ranks: layers.map(l => l[2]),
    edges: [
      'web > editor, search, sync',
      'cli > search, export',
      'desktop > editor, sync, export',
      'editor > theme, model',
      'search > storage',
      'sync > model, storage',
      'export > model',
      { 'theme, model > types': { dashed: true } },
      'storage > utils, logger',
    ],
    shapes: [
      ...layers.flatMap(([name, color], i) => [
        { rect: [24, 66 + i * 158.67, 952, 72], r: 12, fill: color + '/10', under: true },
        { text: name, at: [40, 107 + i * 158.67], weight: 600, fill: color },
      ]),
      { rect: [812, 550, 152, 56], r: 8, fill: 'bg', stroke: 'line' },
      { line: [824, 568, 860, 568], stroke: 'muted' },
      { text: 'runtime', at: [870, 572], size: 12 },
      { line: [824, 588, 860, 588], stroke: 'muted', dash: true },
      { text: 'types only', at: [870, 592], size: 12 },
    ],
  }
}
