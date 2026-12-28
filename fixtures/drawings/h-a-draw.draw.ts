export default function draw() {
  const layers = [
    ['Apps', 'blue', 'desktop, web, cli'],
    ['Features', 'purple', 'editor, export, sync, search'],
    ['Core', 'green', 'theme, model, storage'],
    ['Base', 'orange', 'types, utils, logger'],
  ]
  const nodes = {}
  for (const [, color, ids] of layers) for (const id of ids.split(', ')) nodes[id] = { label: id, color }
  return {
    version: 0, title: 'Package graph', theme: 'light', dir: 'down', size: [1000, 640], nodes,
    ranks: layers.map(l => l[2]),
    edges: [
      'web > editor, search, sync', 'cli > search, export', 'desktop > editor, sync, export',
      'editor > theme, model', 'search > storage', 'sync > model, storage', 'export > model',
      { 'theme, model > types': { dashed: true } }, 'storage > utils, logger',
    ],
    shapes: [
      ...layers.flatMap(([name, color], i) => [
        { rect: [24, 142 + i * 108, 952, 72], r: 12, fill: color + '/10', under: true },
        { text: name, at: [44, 184 + i * 108], size: 16, weight: 600, fill: color },
      ]),
      { line: [700, 596, 740, 596] }, { text: 'runtime', at: [750, 601] },
      { line: [840, 596, 880, 596], dash: true }, { text: 'types only', at: [890, 601] },
    ],
  }
}
