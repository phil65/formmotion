// Waterfall charts and timelines: one bar per row on a shared axis, nested rows indented. Guide for writers: waterfall.md.
// From the host: measure(text, size, {bold}) gives a width in px.

type Row = { name: string; level: number; start: number; span: number; color?: string };

const KEYS = ['title', 'rows', 'unit', 'values', 'tick', 'from', 'to', 'theme', 'accent', 'width', 'size', 'animate', 'play', 'end', 'loop'];
const HOW = 'write "name: start duration" (or "name: start..end"), one row per line, nested rows indented';
const MARGIN = 32;
const INDENT = 14; // a nested name stands this much further right
const GAP = 16; // between the names and the chart
const LEVELS = ['accent', 'purple', 'teal', 'orange', 'pink', 'yellow']; // one colour per nesting level
const FADE = 0.6; // the tool fades everything out in the last seconds of a round

const round = (n: number) => Math.round(n * 10) / 10;
/** A number as a person writes it: 0.30000000000000004 is 0.3. */
const plain = (n: number) => String(Number(n.toPrecision(12)));
const millis = (seconds: number) => Math.round(seconds * 1000) / 1000;

function number(input: any, key: string, min: number): number | undefined {
  const value = input[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || !(value >= min)) throw new Error(`${key}: write a number, at least ${min}`);
  return value;
}

/** "20 90", "20..110", "20 90 red" or [20, 90] as where a bar starts and how long it is; what follows is its colour. */
function bar(value: unknown, name: string, nr: number): { start: number; span: number; color?: string } {
  const where = `row ${nr} (${name})`;
  const parts = Array.isArray(value)
    ? value.map((v) => String(v))
    : String(value ?? '')
        .trim()
        .split(' ')
        .filter((part) => part !== '');
  const range = (parts[0] ?? '').split('..');
  const numbers = range.length === 2 ? range : parts.slice(0, 2);
  const [a, b] = numbers.map((text) => (text.trim() === '' ? NaN : Number(text)));
  const color = parts.slice(range.length === 2 ? 1 : 2).join(' ') || undefined;
  if (!Number.isFinite(a) || !Number.isFinite(b))
    throw new Error(`${where}: "${parts.join(' ')}" is no start and duration; ${HOW}`);
  const span = range.length === 2 ? b - a : b;
  if (span < 0) throw new Error(`${where}: it ends before it starts; ${HOW}`);
  return { start: a, span, color };
}

/** The rows of a text: the deeper a line is indented, the deeper it is nested. */
function rowsOfText(text: string): Row[] {
  const rows: Row[] = [];
  const indents: number[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    const indent = line.length - line.trimStart().length;
    while (indents.length && indents[indents.length - 1] > indent) indents.pop();
    if (!indents.length || indents[indents.length - 1] < indent) indents.push(indent);
    const colon = line.lastIndexOf(': ');
    if (colon < 0) throw new Error(`row ${rows.length + 1} (${line.trim()}): no ": " in it; ${HOW}`);
    const name = line.slice(0, colon).trim();
    rows.push({ name, level: indents.length - 1, ...bar(line.slice(colon + 2), name, rows.length + 1) });
  }
  return rows;
}

function rowsOf(input: unknown): Row[] {
  if (typeof input === 'string') return rowsOfText(input);
  if (!Array.isArray(input)) throw new Error(`rows: ${HOW}; begin with "rows: |"`);
  return input.map((item, i) => {
    if (typeof item === 'string') {
      const [row, more] = rowsOfText(item);
      if (!row || more) throw new Error(`row ${i + 1}: ${HOW}`);
      return row;
    }
    const entries = item !== null && typeof item === 'object' && !Array.isArray(item) ? Object.entries(item) : [];
    if (entries.length !== 1) throw new Error(`row ${i + 1}: ${HOW}`);
    const [name, value] = entries[0] as [string, unknown];
    // in a list nothing is indented: a third number says how deep the row is nested
    const nested = Array.isArray(value) && typeof value[2] === 'number';
    if (nested && !(Number.isInteger(value[2]) && value[2] >= 0))
      throw new Error(`row ${i + 1} (${name}): the third number says how deep the row is nested: 0, 1, 2`);
    return { name, level: nested ? value[2] : 0, ...bar(nested ? [value[0], value[1], ...value.slice(3)] : value, name, i + 1) };
  });
}

/** The step between grid lines: 1, 2 or 5 times a power of ten, with at most `most` of them. */
function stepFor(length: number, most: number): number {
  let unit = 1;
  while (unit * 10 <= length) unit *= 10;
  while (unit > length) unit /= 10;
  for (const scale of [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5]) if (length / (unit * scale) <= most) return unit * scale;
  return unit;
}

/** Seconds of the replay, hold at the end and length of the whole round; undefined for a static drawing. */
function timing(input: any) {
  const once = input.loop === false;
  const loop = typeof input.loop === 'boolean' ? undefined : number(input, 'loop', 1);
  let play = number(input, 'play', 0.5);
  let end = number(input, 'end', 0);
  const animate = input.animate ?? (loop ?? play ?? end) !== undefined;
  if (typeof animate !== 'boolean') throw new Error('animate: write true or false; the seconds of the replay are "play"');
  if (!animate) return undefined;
  const rest = FADE;
  if (loop !== undefined) {
    if (play !== undefined && end !== undefined) throw new Error('give two of play, end and loop; the third follows');
    if (play !== undefined) end = loop - rest - play;
    else play = loop - rest - (end ??= Math.min(2, loop / 4));
    // 2.3 - 1 - 1.3 is a hair below 0
    [play, end] = [millis(play), millis(end!)];
    if (play < 0.5 || end < 0) throw new Error(`loop: ${loop} s is too short; loop = play + end + ${rest}`);
  }
  play ??= 4;
  end ??= 2;
  // one length for all that moves: steps and motion must not drift apart
  return { play, end, once, total: millis(play + end + rest) };
}

export default function kind(input: any, _dice: unknown) {
  const unknown = Object.keys(input).filter((k) => k !== 'kind' && k !== 'version' && !KEYS.includes(k));
  if (unknown.length) throw new Error(`unknown key ${unknown.join(', ')}; a waterfall has ${KEYS.join(', ')}`);
  const rows = rowsOf(input.rows);
  if (!rows.length) throw new Error(`rows: there are none; ${HOW}`);
  const title = input.title === undefined || input.title === null ? '' : String(input.title);
  const unit = input.unit === undefined || input.unit === null ? '' : ` ${String(input.unit).trim()}`;

  if (input.values !== undefined && typeof input.values !== 'boolean') throw new Error('values: write false to leave the lengths out');
  const values = input.values !== false;

  // The axis: from where to where, and a grid line every `tick`
  const [first, last] = [Math.min(...rows.map((r) => r.start)), Math.max(...rows.map((r) => r.start + r.span))];
  const near = first >= 0 && first <= last - first; // the bars begin near 0: then the axis does
  for (const key of ['from', 'to'])
    if (input[key] !== undefined && !(typeof input[key] === 'number' && Number.isFinite(input[key])))
      throw new Error(`${key}: write the number the axis ${key === 'from' ? 'starts' : 'ends'} at`);
  let tick = number(input, 'tick', 0);
  if (tick === 0) throw new Error('tick: write the step between grid lines, like 200');
  const rough = (input.to ?? last) - (input.from ?? (near ? 0 : first));
  tick ??= stepFor(rough > 0 ? rough : 1, 7);
  const from: number = typeof input.from === 'number' ? input.from : near ? 0 : Math.floor(first / tick) * tick;
  const to: number = typeof input.to === 'number' ? input.to : Math.max(from + tick, Math.ceil(last / tick - 1e-9) * tick);
  // 0.1 + 0.2 is a hair above 0.3
  const hair = (to - from) * 1e-9;
  if (first < from - hair || last > to + hair || to <= from)
    throw new Error(`the rows go from ${plain(first)} to ${plain(last)}, the axis from ${plain(from)} to ${plain(to)}; widen from / to or leave them out`);
  if ((to - from) / tick > 40) throw new Error(`tick: ${plain(tick)} gives more than 40 grid lines; write a larger step or leave it out`);

  // Size: `size` fixes both, `width` only the width
  if (
    input.size !== undefined &&
    !(Array.isArray(input.size) && input.size.length === 2 && input.size.every((n: any) => typeof n === 'number' && Number.isFinite(n) && n > 0))
  )
    throw new Error('size: write [width, height], or only "width: 800"');
  const width: number = input.size?.[0] ?? number(input, 'width', 100) ?? 900;
  const fixedHeight: number | undefined = input.size?.[1];
  const top = title ? 76 : 24;
  const AXIS = 24; // the labels of the grid lines stand above the chart
  const BOTTOM = 28;

  function layout(font: number) {
    const names = Math.max(...rows.map((r) => r.level * INDENT + measure(r.name, font, { bold: r.level === 0 })));
    const left = MARGIN + Math.ceil(names) + GAP;
    const texts = rows.map((r) => `${plain(r.span)}${unit}`);
    // a moment has no length to say, and without `values` nobody has
    const wide = texts.map((text, i) => (values && rows[i].span > 0 ? measure(text, font - 1) : -6));
    // the axis may end at the margin, less what the label of its last grid line reaches past it
    const most = width - MARGIN - left - Math.max(0, measure(`${plain(to)}${unit}`, 11) / 2 - 12);
    // a text stands right of its bar, and the axis ends early enough for that. Only a bar that reaches the end of the
    // axis has its text inside, when it has the room
    const whole = (i: number) => rows[i].start + rows[i].span - from >= 0.995 * (to - from);
    const fitsIn = (scale: number, i: number) => whole(i) && rows[i].span * scale >= wide[i] + 12;
    let scale = most / (to - from);
    // again when the axis got shorter: a text that had room in its bar may have none now
    for (let again = true; again; ) {
      again = false;
      for (let i = 0; i < rows.length; i++) {
        const end = rows[i].start + rows[i].span - from;
        const fits = (most - 6 - wide[i]) / end;
        if (end > 0 && !fitsIn(scale, i) && fits < scale) [scale, again] = [fits, true];
      }
    }
    const inside = (i: number) => fitsIn(scale, i) && (rows[i].start + rows[i].span - from) * scale + 6 + wide[i] > most;
    return { font, left, texts, wide, scale, chart: scale * (to - from), inside: rows.map((_, i) => inside(i)) };
  }
  const L = [13, 12, 11].map(layout).find((l) => l.chart >= Math.min(300, width * 0.4));
  if (!L) throw new Error(`width ${width} is too small for these names; write shorter ones or a larger width`);
  const { font, left, scale } = L;

  const pitch = fixedHeight === undefined ? 28 : Math.min(44, (fixedHeight - top - AXIS - BOTTOM) / rows.length);
  if (pitch < font + 3)
    throw new Error(`size: too low for ${rows.length} rows; height at least ${Math.ceil(top + AXIS + BOTTOM + rows.length * (font + 3))}, or write only "width: ${width}"`);
  const height = fixedHeight ?? Math.ceil(top + AXIS + rows.length * pitch + BOTTOM);
  const high = Math.round(Math.min(22, pitch * 0.62));
  const head = top + AXIS;
  const foot = round(head + rows.length * pitch);
  const x = (value: number) => round(left + (value - from) * scale);

  // Grid lines with their labels, and the names
  const grid: any[] = [];
  for (let n = 0; from + n * tick <= to + tick * 1e-6; n++) {
    const value = from + n * tick;
    grid.push({ line: [x(value), head - 4, x(value), foot], stroke: 'line' });
    grid.push({ text: `${plain(value)}${unit}`, at: [x(value), head - 10], size: 11, anchor: 'middle', fill: 'muted' });
  }
  const names = rows.map((r, i) => ({
    text: r.name, at: [MARGIN + r.level * INDENT, round(head + i * pitch + pitch / 2 + font * 0.35)], size: font,
    weight: r.level === 0 ? 600 : undefined, fill: r.level === 0 ? 'text' : 'muted',
  }));

  // Bars with their durations
  const time = timing(input);
  const seconds = (value: number) => ((value - from) / (to - from)) * (time?.play ?? 0);
  const drawn: any[] = [];
  const steps: any[] = [];
  rows.forEach((r, i) => {
    const color = r.color ?? LEVELS[r.level % LEVELS.length];
    const [a, b] = [x(r.start), x(r.start + r.span)];
    const y = round(head + i * pitch + (pitch - high) / 2);
    const [barId, textId] = [`bar${i}`, `value${i}`];
    // a row without a length is a moment: a diamond
    if (r.span === 0) drawn.push({ poly: [[a, y - 1], [a + high / 2 + 1, y + high / 2], [a, y + high + 1], [a - high / 2 - 1, y + high / 2]], fill: color, id: barId });
    else drawn.push({ rect: [a, y, Math.max(1.5, round(b - a)), high], r: Math.min(3, high / 2, (b - a) / 2), fill: color, id: barId });
    // its length as a text: inside the bar, or right of it on a patch that keeps the grid lines out of it
    const said = values && r.span > 0;
    const base = round(y + high / 2 + (font - 1) * 0.35);
    if (said && L.inside[i])
      drawn.push({ text: L.texts[i], at: [b - 6, base], size: font - 1, anchor: 'end', fill: 'bg', weight: 600, id: textId });
    else if (said)
      drawn.push({
        group: [
          { rect: [Math.max(b, a + 1.5) + 3, round(y + high / 2 - font / 2 - 1), round(L.wide[i] + 6), font + 2], fill: 'bg' },
          { text: L.texts[i], at: [Math.max(b, a + 1.5) + 6, base], size: font - 1, fill: 'muted' },
        ],
        id: textId,
      });
    if (!time) return;
    const dur = seconds(r.start + r.span) - seconds(r.start);
    // each step ends by itself: nothing waits for the next one
    if (dur < 0.02) steps.push({ at: seconds(r.start), show: barId, hold: 0 });
    else steps.push({ at: seconds(r.start), grow: barId, from: 'left', dur, ease: 'linear', hold: 0 });
    if (said) steps.push({ at: seconds(r.start + r.span), show: textId, hold: 0 });
  });

  const drawing: any = {
    version: 0,
    title: title || undefined,
    theme: input.theme,
    accent: input.accent,
    size: [width, height],
    shapes: [...grid, ...names, ...drawn],
  };
  if (time) {
    // a thin line sweeps across at constant speed, and each bar grows exactly behind it
    const sweep = { line: [left, head - 4, left, foot], stroke: 'text', width: 1.5, id: 'sweep' };
    drawing.shapes = [...grid, ...names, ...drawn, sweep];
    // the line has done its work when it is across. Played once, a step says so: the drawing lasts until then
    if (time.once) steps.push({ at: time.play, hide: 'sweep', hold: 0 });
    steps.sort((a, b) => a.at - b.at);
    drawing.steps = steps.map((s) => ({ ...s, at: millis(s.at), dur: s.dur && millis(s.dur) }));
    drawing.loop = time.once ? false : time.total;
    const across = round(L.chart);
    const [dur, once, done] = [time.total, time.once || undefined, time.play / time.total];
    drawing.motion = [
      { anim: 'sweep', prop: 'translate', dur, once, values: [[0, 0], [across, 0], [across, 0]], times: [0, done, 1] },
    ];
    // in a loop it is back only when the next round starts: a step would bring it back before, at the far end
    if (!time.once)
      drawing.motion.push({ anim: 'sweep', prop: 'opacity', dur, values: [1, 1, 0, 0], times: [0, done, done + 0.3 / dur, 1] });
  }
  return JSON.parse(JSON.stringify(drawing));
}
