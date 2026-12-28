// Sequence diagrams: participants with lifelines, messages from top to bottom. Guide for writers: sequence.md.

type Person = { id: string; name: string; sub: string; box: number };
type Message = { from: number; to: number; reply: boolean; text: string; color?: string };
type Row = Message & { lines: string[]; width: number };
type Layout = { font: number; gaps: number[]; rows: Row[]; left: number; right: number; width: number; height: number };

const KEYS = ['title', 'participants', 'messages', 'theme', 'accent', 'width', 'size', 'animate', 'every', 'end', 'loop'];
const MARGIN = 32;
const HEAD = 9; // length of an arrowhead
const LOOP = { out: 34, high: 24 }; // the arrow of a message to oneself
const FADE = 0.4; // the messages fade out, then a pause as long as the tool's own fade-out (0.6 s)
const DASH = 10; // period of the tool's dash pattern (5 5)

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const round = (n: number) => Math.round(n * 10) / 10;

/** Estimated width of a text in the tool's sans-serif font; rather too wide than too narrow. */
function measure(text: string, size: number, bold = false): number {
  let em = 0;
  for (const c of text) {
    const code = c.codePointAt(0)!;
    if (code >= 0x1f000) em += 1.35;
    else if (code >= 0x2e80) em += 1;
    else if ("iljI.,:;'|!".includes(c)) em += 0.27;
    else if (' ftr()[]{}-/\\"`*'.includes(c)) em += 0.36;
    else if ('mwMW@%'.includes(c)) em += 0.88;
    else if (c >= 'A' && c <= 'Z') em += 0.66;
    else em += 0.565;
  }
  return em * size * (bold ? 1.07 : 1.02);
}

/** Breaks a text into lines of at most `max` px, evenly filled. */
function wrap(text: string, max: number, size: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const fill = (limit: number) => {
    const lines: string[] = [];
    for (const word of words) {
      const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && measure(longer, size) <= limit) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    return lines;
  };
  let best = fill(max);
  for (let limit = max - 8; limit > 40; limit -= 8) {
    const lines = fill(limit);
    if (lines.length > best.length) break;
    best = lines;
  }
  return best;
}

/** Raises the smallest gaps first until all of them together are `extra` larger. */
function spread(gaps: number[], from: number, to: number, extra: number) {
  while (extra > 0.01) {
    const part = gaps.slice(from, to);
    const low = Math.min(...part);
    const next = Math.min(...part.filter((g) => g > low + 0.01));
    const lowest = part.filter((g) => g <= low + 0.01).length;
    const by = Math.min(extra / lowest, next - low);
    for (let i = from; i < to; i++) if (gaps[i] <= low + 0.01) gaps[i] += by;
    extra -= by * lowest;
  }
}

function people(input: unknown): { id: string; label: string }[] {
  const entry = (id: string, label: unknown) => {
    if (label !== null && typeof label === 'object')
      throw new Error(`participant "${id}": write "${id}: Its label" (quote a label that starts with { or [)`);
    return { id: id.trim(), label: String(label ?? id).trim() };
  };
  if (typeof input === 'string') return input.split(',').map((id) => entry(id, id));
  if (Array.isArray(input))
    return input.flatMap((item) =>
      item !== null && typeof item === 'object'
        ? Object.entries(item).map(([id, label]) => entry(id, label))
        : [entry(String(item), item)],
    );
  if (input !== null && typeof input === 'object') return Object.entries(input).map(([id, label]) => entry(id, label));
  throw new Error('participants: write a map of "id: Label" lines, or a list of names');
}

/** "a --> b" as ["a", "-->", "b"]. */
function splitArrow(text: string): [string, string, string] {
  let from = text.split('').findIndex((c) => c === '<' || c === '>');
  if (from < 0) return ['', '', ''];
  let to = from + 1;
  if (text[from] === '>') while (text[from - 1] === '-') from--;
  else while (text[to] === '-') to++;
  while (text[to] === '>') to++;
  return [text.slice(0, from).trim(), text.slice(from, to), text.slice(to).trim()];
}

function parse(item: any, nr: number) {
  const where = `message ${nr}`;
  const how = 'write "- from > to: text", "- from --> to: text" for a reply';
  let key = item;
  let value: any = '';
  if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
    const entries = Object.entries(item);
    if (entries.length !== 1) throw new Error(`${where}: one message per list entry; ${how}`);
    [key, value] = entries[0] as [string, any];
  } else if (typeof item === 'string') {
    const colon = item.indexOf(': ');
    if (colon > 0) [key, value] = [item.slice(0, colon), item.slice(colon + 2)];
  }
  const [a, arrow, b] = splitArrow(typeof key === 'string' ? key : '');
  if (!a || !b || a.includes('<') || (b + a).includes('>') || b.includes('<'))
    throw new Error(`${where} (${JSON.stringify(item)}): one arrow between two names; ${how}`);
  if (arrow.startsWith('<') && arrow.endsWith('>'))
    throw new Error(`${where} (${key}): write two messages, "${a} > ${b}: …" and "${b} --> ${a}: …"`);
  let color: string | undefined;
  if (value !== null && typeof value === 'object') {
    const extra = Object.keys(value).filter((k) => k !== 'label' && k !== 'color');
    if (Array.isArray(value) || extra.length)
      throw new Error(`${where} (${key}): quote a text that starts with { or [; options are {label: text, color: red}`);
    color = value.color === undefined ? undefined : String(value.color);
    value = value.label;
  }
  const [from, to] = arrow.startsWith('<') ? [b, a] : [a, b];
  return { from, to, reply: arrow.includes('--'), text: String(value ?? '').trim(), color };
}

function number(input: any, key: string, min: number): number | undefined {
  const value = input[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !(value >= min)) throw new Error(`${key}: write a number, at least ${min}`);
  return value;
}

/** Seconds per message, hold at the end and length of the whole round; undefined for a static drawing. */
function timing(input: any, count: number) {
  const once = input.loop === false;
  const loop = typeof input.loop === 'boolean' ? undefined : number(input, 'loop', 1);
  let every = number(input, 'every', 0.2);
  let end = number(input, 'end', 0);
  const animate = input.animate ?? (loop ?? every ?? end) !== undefined;
  if (typeof animate !== 'boolean') throw new Error('animate: write true or false; the seconds between messages are "every"');
  if (!animate) return undefined;
  const rest = FADE + 0.6;
  if (loop !== undefined) {
    if (every !== undefined && end !== undefined) throw new Error('give two of every, end and loop; the third follows');
    if (every !== undefined) end = loop - rest - count * every;
    else every = (loop - rest - (end ??= Math.min(2, loop / 4))) / count;
    if (every < 0.2 || end! < 0)
      throw new Error(`loop: ${loop} s is too short for ${count} messages; loop = messages × every + end + ${rest}`);
  }
  every ??= 1;
  end ??= 2;
  return { every, end, once, total: count * every + end + rest };
}

export default function kind(input: any, _dice: unknown) {
  const unknown = Object.keys(input).filter((k) => k !== 'kind' && k !== 'version' && !KEYS.includes(k));
  if (unknown.length) throw new Error(`unknown key ${unknown.join(', ')}; a sequence has ${KEYS.join(', ')}`);
  if (!Array.isArray(input.messages) || !input.messages.length)
    throw new Error('messages: write a list with one "- from > to: text" per message');

  // Who talks to whom
  const listed = input.participants !== undefined && input.participants !== null;
  const known = listed ? people(input.participants) : [];
  const find = (name: string, nr: number) => {
    let at = known.findIndex((p) => p.id === name);
    if (at < 0) at = known.findIndex((p) => p.label.toLowerCase() === name.toLowerCase());
    if (at < 0 && listed)
      throw new Error(`message ${nr}: no participant "${name}"; add it to participants (${known.map((p) => p.id).join(', ')})`);
    return at < 0 ? known.push({ id: name, label: name }) - 1 : at;
  };
  const messages: Message[] = input.messages.map((item: any, i: number) => {
    const m = parse(item, i + 1);
    return { ...m, from: find(m.from, i + 1), to: find(m.to, i + 1) };
  });
  const title = input.title === undefined || input.title === null ? '' : String(input.title);
  const last = known.length - 1;

  // Size: `size` fixes both, `width` only the width
  if (input.size !== undefined && !(Array.isArray(input.size) && input.size.length === 2 && input.size.every((n: any) => n > 0)))
    throw new Error('size: write [width, height], or only "width: 800"');
  const fixedWidth: number | undefined = input.size?.[0] ?? number(input, 'width', 100);
  const fixedHeight: number | undefined = input.size?.[1];

  const top = title ? 76 : 24;
  const hasSub = known.some((p) => p.label.includes('|'));

  function layout(font: number, cap: number) {
    const boxHigh = hasSub ? font * 3 + 12 : font + 22;
    const persons: Person[] = known.map(({ id, label }) => {
      const [name, sub = ''] = label.split('|').map((s) => s.trim());
      return { id, name, sub, box: Math.max(76, measure(name, font, true) + 28, measure(sub, font - 2) + 28) };
    });
    const rows: Row[] = messages.map((m) => {
      const lines = m.text ? wrap(m.text, cap * Math.max(1, Math.abs(m.to - m.from)), font) : [];
      return { ...m, lines, width: Math.max(0, ...lines.map((l) => measure(l, font))) };
    });

    // Columns: as far apart as names and texts need
    const gaps = persons.slice(1).map((p, i) => (p.box + persons[i].box) / 2 + 24);
    let right = persons[last].box / 2;
    for (const r of [...rows].sort((a, b) => Math.abs(a.to - a.from) - Math.abs(b.to - b.from))) {
      if (r.from === r.to) {
        const need = LOOP.out + 8 + r.width;
        if (r.from === last) right = Math.max(right, need);
        else gaps[r.from] = Math.max(gaps[r.from], need + 14);
        continue;
      }
      const [a, b] = [Math.min(r.from, r.to), Math.max(r.from, r.to)];
      spread(gaps, a, b, r.width + 2 * HEAD + 14 - sum(gaps.slice(a, b)));
    }
    const left = persons[0].box / 2;
    const need = Math.ceil(2 * MARGIN + left + sum(gaps) + right);
    const titleNeed = title ? Math.ceil(measure(title, 20, true) + 2 * MARGIN) : 0;
    if (fixedWidth === undefined) for (let i = 0; i < gaps.length; i++) gaps[i] = Math.max(gaps[i], 150);
    const width = fixedWidth ?? Math.max(titleNeed, Math.ceil(2 * MARGIN + left + sum(gaps) + right));
    const free = width - 2 * MARGIN - left - sum(gaps) - right;
    if (free > 0 && gaps.length) spread(gaps, 0, gaps.length, free);

    // Rows: the space above each message is `pitch` plus its own text
    const lineHigh = Math.round(font * 1.35);
    const high = rows.map((r) =>
      r.from === r.to ? Math.max(LOOP.high, r.lines.length * lineHigh) : r.lines.length * lineHigh + (r.lines.length ? 6 : 0),
    );
    const start = top + boxHigh;
    const needHigh = Math.ceil(start + sum(high) + 14 * rows.length + 20 + 24);
    const roomy = start + sum(high) + 20 * rows.length + 24 + 24;
    const height = fixedHeight ?? Math.ceil(roomy);
    const pitch = Math.min(110, (height - 24 - 22 - start - sum(high)) / rows.length);
    const fits = width >= Math.max(need, titleNeed) && height >= needHigh;
    return { font, lineHigh, persons, rows, gaps, left, width, height, high, start, boxHigh, pitch, fits, need: Math.max(need, titleNeed), needHigh };
  }

  // The largest text that fits, breaking long texts before making them small
  const fixed = fixedWidth !== undefined;
  const tries = [
    ...(fixedHeight !== undefined ? [[16, 280]] : []),
    ...[14, 13].flatMap((f) => [280, 220, 170].map((cap) => [f, cap])),
    ...[13, 12, 11].flatMap((f) => [170, 130, 100, 75].map((cap) => [f, cap])),
  ];
  let L = layout(14, 280);
  if (fixed) {
    const all = tries.map(([font, cap]) => layout(font, cap));
    const fit = all.find((l) => l.fits);
    if (!fit) {
      const wide = all.filter((l) => l.width >= l.need);
      throw new Error(
        wide.length
          ? `size: too low for ${messages.length} messages; height at least ${Math.min(...wide.map((l) => l.needHigh))}, or write only "width: ${fixedWidth}"`
          : `width ${fixedWidth} is too small for these names and texts; at least ${Math.min(...all.map((l) => l.need))}, or leave it out`,
      );
    }
    L = fit;
  }

  const { font, lineHigh, persons, rows, start } = L;
  const time = timing(input, rows.length);
  const x: number[] = [gapless(L) ? L.width / 2 : MARGIN + L.left];
  for (const gap of L.gaps) x.push(x[x.length - 1] + gap);
  const bottom = L.height - 24;

  // Messages
  const drawn: any[] = [];
  const steps: any[] = [];
  const motion: any[] = [];
  const breaks: { col: number; from: number; to: number; row: number }[] = []; // lifelines pause behind a text that crosses them
  let y = start;
  rows.forEach((r, i) => {
    const self = r.from === r.to;
    const newest = i === rows.length - 1;
    const color = r.color ?? (time && newest ? 'accent' : 'muted');
    const textColor = r.color ?? (time ? color : 'text');
    const [line, head] = [`line${i}`, `head${i}`];
    const texts = r.lines.map((_, n) => `text${i}_${n}`);
    y += L.pitch;
    const a = x[r.from];
    const dir = r.to >= r.from ? 1 : -1;
    const at = round(y + (self ? (L.high[i] - LOOP.high) / 2 : L.high[i])); // height of the arrow (its first line)
    const tip = self ? at + LOOP.high : at;
    const base = x[r.to] + (self ? HEAD : -dir * HEAD);
    const end = x[r.to] + (self ? 1 : -dir);
    const textX = self ? a + LOOP.out + 8 : (a + x[r.to]) / 2;
    const firstLine = self ? y + (L.high[i] - r.lines.length * lineHigh) / 2 : y;
    if (self) {
      const out = a + LOOP.out;
      drawn.push({
        path: `M${round(a)} ${at}H${round(out - 6)}q6 0 6 6V${tip - 6}q0 6 -6 6H${round(base)}`,
        stroke: color, dash: r.reply || undefined, id: line,
      });
    } else drawn.push({ line: [round(a), at, round(base), at], stroke: color, dash: r.reply || undefined, id: line });
    drawn.push({ poly: [[round(end), tip], [round(base), tip - 4.5], [round(base), tip + 4.5]], fill: color, id: head });
    r.lines.forEach((text, n) =>
      drawn.push({
        text, at: [round(textX), round(firstLine + n * lineHigh + font)], size: font,
        anchor: self ? undefined : 'middle', fill: textColor, id: texts[n],
      }),
    );
    if (!self && r.lines.length)
      x.forEach((cx, col) => {
        if (Math.abs(cx - textX) >= r.width / 2 + 4 || col === r.from || col === r.to) return;
        breaks.push({ col, from: Math.floor((firstLine - start) / DASH) * DASH, to: Math.ceil((at - 4 - start) / DASH) * DASH, row: i });
      });
    y += L.high[i];

    if (!time) return;
    const t = i * time.every;
    const dur = Math.min(0.5, time.every * 0.6);
    if (!r.color) {
      const paint = (c: string) => Object.fromEntries([[line, { stroke: c }], ...[head, ...texts].map((id) => [id, { fill: c }])]);
      if (!newest) {
        steps.push({ at: t, set: paint('accent'), dur: 0.01 });
        steps.push({ at: t + time.every, set: paint('muted'), dur: 0.3 });
      }
    }
    if (texts.length) steps.push({ at: t, show: texts.join(', ') });
    if (self) {
      steps.push({ at: t, draw: line, dur });
      steps.push({ at: t + dur * 0.8, show: head });
    } else {
      steps.push({ at: t, grow: line, from: dir > 0 ? 'left' : 'right', dur, ease: 'linear' });
      steps.push({ at: t, show: head });
      const far = round(a - base);
      motion.push({
        anim: head, prop: 'translate', dur: time.total, once: time.once || undefined,
        values: [[far, 0], [far, 0], [0, 0], [0, 0]], times: [0, t / time.total, (t + dur) / time.total, 1],
      });
    }
  });

  // Lifelines, in pieces where a text crosses them
  const life: any[] = [];
  const piece = (col: number, from: number, to: number, id?: string) =>
    to - from > 1 && life.push({ line: [round(x[col]), round(start + from), round(x[col]), round(start + to)], stroke: 'line', dash: true, id });
  persons.forEach((_, col) => {
    let from = 0;
    for (const b of breaks.filter((b) => b.col === col)) {
      piece(col, from, b.from);
      if (time) {
        const id = `gap${b.row}_${col}`;
        piece(col, b.from, b.to, id);
        // There until its message comes, back in the pause (or never, if the drawing plays once)
        const t = (b.row * time.every) / time.total;
        const back = 1 - 0.6 / time.total;
        motion.push({
          anim: id, prop: 'opacity', dur: time.total, once: time.once || undefined,
          ...(time.once
            ? { values: [1, 1, 0, 0], times: [0, t, t + 0.1 / time.total, 1] }
            : { values: [1, 1, 0, 0, 1, 1], times: [0, t, t + 0.1 / time.total, back, back + 0.3 / time.total, 1] }),
        });
      }
      from = b.to;
    }
    piece(col, from, bottom - start);
  });

  const boxes = persons.flatMap((p, col) => [
    { rect: [round(x[col] - p.box / 2), top, round(p.box), L.boxHigh], r: 8, fill: 'panel', stroke: 'line' },
    { text: p.name, at: [round(x[col]), round(top + (p.sub ? font + 9 : L.boxHigh / 2 + font * 0.35))], size: font, weight: 600, anchor: 'middle' },
    ...(p.sub ? [{ text: p.sub, at: [round(x[col]), round(top + font * 2 + 14)], size: font - 2, anchor: 'middle', fill: 'muted' }] : []),
  ]);

  const drawing: any = {
    version: 0,
    title: title || undefined,
    theme: input.theme,
    accent: input.accent,
    size: [L.width, L.height],
    shapes: [...life, ...boxes, ...(time ? [{ group: drawn, id: 'messages' }] : drawn)],
  };
  if (time) {
    steps.sort((a, b) => a.at - b.at);
    drawing.steps = steps.map((s) => ({ ...s, at: Math.round(s.at * 1000) / 1000 }));
    drawing.loop = time.once ? false : Math.round(time.total * 1000) / 1000;
    if (!time.once) {
      // The messages are gone before the tool resets the round, so no arrow is seen going back
      const gone = [time.total - 0.6 - FADE, time.total - 0.6].map((s) => s / time.total);
      motion.push({ anim: 'messages', prop: 'opacity', values: [1, 1, 0, 0], times: [0, ...gone, 1], dur: time.total });
    }
    drawing.motion = motion;
  }
  return JSON.parse(JSON.stringify(drawing));
}

function gapless(l: { gaps: number[] }) {
  return l.gaps.length === 0;
}
