# Drawings as data (trial, version 0)

One file says what is to be seen and how it moves; a tool turns it into one animated SVG (CSS + SMIL, no script).
Layout, look, arrowheads, text sizes, loop timing and the usual SVG traps are the tool's job.

```bash
formmotion file.draw.yaml -o out.svg   # or file.draw.ts; --check writes nothing
```

It prints `ok …` with the size and how long to look at it, or errors that say what to write. Two kinds of file, same data:

- `name.draw.yaml`: the data itself.
- `name.draw.ts`: a program, `export default function draw(input, dice) { return { version: 0, … } }`. Use it when loops or
  maths save writing (many similar shapes, positions from numbers). It runs in a sandbox: no imports, no clock, no
  `Math.random` (`dice.between('name', 0, 1)`, `dice.pick('name', list)` instead). It can call
  `measure(text, size, {bold, font: 'mono'})` for the width of a text in px (an estimate, rather too wide) and
  `wrap(text, max, size)` for its lines.
- A file that begins with `kind: name` holds only the data of one type of graphic, and the kind makes the drawing:
  `formmotion guide` lists the guides, one for each kind (`sequence`, `waterfall`). Take a kind whenever it fits: it
  is far less to write.

## Diagrams: nodes and edges, no coordinates

```yaml
version: 0
title: Orders                       # optional heading, top left
nodes:                              # id: label, or "label | second line", or {label, sub, color, fill, border, shape}
  shop: Shop
  api: Orders API | v2
  db: {label: Orders DB, color: green}
edges:                              # one per line; lists on either side, chains allowed
  - shop > api: POST /orders        # ": text" is a label
  - api > pay, mail                 # api to both
  - api -- db                       # ">" arrow, "--" line, "<>" both ways
  - cache > api: {label: hit, dashed: true, color: yellow}
groups:                             # dashed frame with its name around nodes
  backend: api, pay, mail, db
```

- An id that only `edges` names is a node with the id as its label (ids may have spaces): `- Lint > Types > Tests` is a
  whole diagram. `nodes` is only for those that need another label, a second line or a colour.
- `shape: box` (default), `pill`, `circle`, or `dot`: a small filled circle without a label, for the start of a state
  machine (`start: {shape: dot}` and `- start > Idle`); it stands right before the node it points at, `ranks` need
  not name it.
- `color` on a node colours its border and tints its fill; `fill` is a fill of its own (`{color: red, fill: panel}` is a
  red border and nothing else; the label keeps its colour, so take a pale one like `green/30`). `border: double` is a second outline inside the first, for an end state. A node is at
  least 104 px wide, whatever its label.
- Two nodes have one edge in each direction (`a > b` and `b > a`, drawn side by side); two texts for the same one go into
  one label. `a > a` is a small loop at the node.
- `size: [width, height]` is optional here: the gaps between the nodes grow towards it, to at most about twice, or
  shrink towards it, to what a label and an arrow need (the nodes keep their size), and the rest stays empty around
  them. When the diagram needs more, a warning says how much and what brings it in.
- Placement follows the edges, left to right (`dir: down` for top to bottom), beginning at the node that nothing points
  at, else at the first one of the first edge; an edge back to an earlier node (`ready > idle`) does not move it. The
  nodes of a column are put in the order in which the fewest edges cross, a long edge is led past the nodes between
  its ends, a label stands on its line, and the nodes of a group stay together in its frame (a group inside another:
  all its nodes are in that one too). A long chain with labels can need more width than the `size` has (a state
  machine with edges back): then `ranks` with two or three nodes in each brings it in.
- To place by hand, `ranks` lists the columns (rows with `dir: down`) in order, each as `- a, b, c` (stacked in that
  order); `_` is a place that stays empty (`- idle, _` and `- busy, failed` keep `idle` level with `busy`). Then the
  nodes stand as written: the longest columns (rows) as a grid, place by place in line, a shorter one centred on them.
  An edge with nodes between its ends goes around them in an arc, labels stand beside their lines, and a group needs
  its nodes next to each other (a group inside another: all its nodes are in that one too).
- `theme: dark` (default, own dark card), `light`, or `auto` (no background, follows the page). `accent: purple` or a CSS colour.
  `background: "#dcf0fb"` is the card's colour and what `bg` names from then on (not with `auto`; of colours that run
  into each other, `bg` is the one in the middle).
- Colour names: text, muted, line, panel, bg, accent, blue, green, red, yellow, purple, orange, pink, teal; `green/20` is 20 % opaque.
  Any CSS colour works too, also for a node (`tomato`, `"#ffb31f/50"` at 50 %).
- A fill can run from one colour into another: `fill: {down: [blue, "#05070d"]}` from top to bottom, `{right: […]}`,
  `{radial: [white, blue/0]}` from the middle out; two colours or more, evenly spread. On shapes, as a node's `fill`
  and as the `background`.

### animate: the usual motion of a diagram, in one line

```yaml
animate: build                      # it builds up in reading order: edges draw themselves, the newest nodes have the
                                    # accent border, the ones before turn green; at the end all are green, then it
                                    # fades out and starts again
animate: flow                       # a dot runs along every edge, all the time, edges side by side out of step
                                    # (goes with motion, and with steps)
animate: {walk: "idle > loading > ready > idle", every: 1}   # a dot from node to node along the edges, each marked in turn
```

`every` is the seconds from one step to the next (`{build: true, every: 2}`; 1.4, for `walk` 1.2) or for a dot to
cross an edge (`{flow: true, every: 1}`; 1.6). `build` and `walk` write the `steps`: for anything else (captions, other
orders) write `steps` yourself, as below.

## Shapes: with coordinates

For what is no box-and-arrow diagram. Needs `size: [width, height]` unless there are nodes. A `title` takes the top 64 px.

```yaml
shapes:
  - {rect: [x, y, w, h], r: 8, fill: panel, stroke: line, id: card}
  - {circle: [cx, cy, r], fill: accent}
  - {ellipse: [cx, cy, rx, ry]}
  - {line: [x1, y1, x2, y2], stroke: muted, width: 2, dash: true, cap: round}
  - {path: "M0 0C…", stroke: accent, arrow: end} # any SVG path data; arrow: end | start | both, also on a line
  - {poly: [[x, y], [x, y], [x, y]], fill: green}
  - {text: Hello, at: [x, y], size: 14, weight: 600, anchor: middle, font: mono, fill: muted}   # y is the baseline
  - {group: [ …shapes… ], at: [x, y], id: robot}   # moves and animates as one
  - {svg: "<g>…</g>"}                           # raw SVG, when nothing else fits; takes id, opacity, under
```

Common keys: `id`, `fill`, `stroke`, `width` (1.5), `opacity`, `dash`, `cap`, `rotate` (degrees, around its centre), `under: true` (behind the diagram),
`origin` (the pivot for turning and scaling: `[x, y]` in the shape's own coordinates (in a group with `at`: counted from there), or `bottom`, `top left`, …; default: its centre),
`blur: 40` (blurred that many px: a soft glow), `shadow: true` (a soft shadow below it; a number is how soft, 8; also on a node).
Text defaults to the text colour, other shapes to muted, lines and paths to a thin line in `line`, the colour of edges and
node borders. Ids inside groups can be animated too.

Shapes lie on each other in the order they are written, the first at the back: a background, what stands in the
middle and what is in front need nothing but that order. What reaches past the card is cut off at its round corners
(with a warning, unless it is blurred: a glow is meant to). Raw SVG may hold `<defs>`, filters and SMIL; its ids stay
as written, so `fill: "url(#mine)"` on another shape finds them.

Over a diagram, a shape hangs on a node (or on a group, by its name) instead of on coordinates read off the result:

```yaml
shapes:
  - {text: cache hit, on: api, side: right, at: [8, 4]}       # the shape's own numbers count from that point
  - {circle: [0, 0, 6], on: db, side: top right, fill: red}   # a badge on the corner
  - {line: [api.bottom 0 6, legend.top], dash: true}          # a name is a point, wherever one is written
  - {rect: [db.top left -4 -4, 30, 16], r: 8}                 # "name.side dx dy": that far from it
```

`side`: `center` (default), `left`, `right`, `top`, `bottom`, `top left`, `top right`, `bottom left`, `bottom right`.
`on` works for every kind of shape; a text on a node needs no `at`: it stands a little off that side, begins at a right
side and ends at a left one; on a side where edges end it stands beside them (above the line next to a node, right of
it above or below one). The drawing keeps room for such shapes: a group's frame holds the notes of its nodes and the
nodes around move away for one (`room: false` on a shape keeps none for it). In `steps` and with `animate` each comes
and goes with its node unless a step shows, hides, draws, grows or wipes it. One shape takes `on` or names as points, not both. Not inside a group that has `at` or
`on` (write it on the group), and not inside path data.

## Motion: all the time

Each entry is one verb on ids. Ids may be a list (`a, b`), a pattern (`dot*`, only `*`, not inside an edge) or edges
(`a > b`; a comma in it fans out, `a > b, c`, so several edges are a YAML list: `[a > b, c > d]`). `dur` is seconds per round. `stagger: 0.2` puts each one 0.2 s behind the one before (not for `flow`: its
dots are out of step by themselves), `delay: 0.5` the whole entry (not `glow`, `dash`); the rounds are already under way at t = 0. Several
verbs on one id combine. Defaults are in the comments.

```yaml
motion:
  - {flow: "web, cli > hub > db"}          # dots along edges (also "--" ones) or a path / line id, spread out by
                                           # themselves; dur: 1.6 per edge, dots: 1, r: 3.5, color, reverse, delay
  - {glow: hub}                            # soft pulsing halo behind it; dur: 3, color
  - {pulse: hub}                           # grows and shrinks; scale: 1.06, dur: 2
  - {blink: led}                           # opacity to 0.3 and back; to, dur: 2
  - {flash: "dot*", stagger: 0.1}          # full opacity at once, then down to low: 0.25 within decay: dur / 2 seconds; dur: 1.2
  - {spin: gear}                           # dur: 6, reverse: true
  - {move: ball, by: [0, -40], yoyo: true} # there and back in dur: 4; without yoyo it sweeps at constant speed and restarts
  - {dash: "a > b"}                        # marching dashes; a dashed one keeps its own pattern
  - {anim: arm, prop: rotate, values: [0, 25, 0], times: [0, 0.3, 1], dur: 4}
  - {anim: can, prop: rotate, values: [0, 35, 35, 0], at: [1, 1.6, 3.4, 4]}   # at: the moments in seconds
```

`anim` is the escape hatch: any CSS property, `values` at `times` (fractions of `dur`, from 0 to 1; evenly spread without)
or `at` moments in seconds: then the first value is there from the start of a round and the last one to its end, and a
round takes `dur`, else as long as `loop` says, else until the last moment. Constant speed unless `ease` says otherwise (`ease-in-out`, `ease-in`, any CSS easing). Numbers for `rotate` are degrees, `[x, y]` for `translate` is pixels, `scale` is
`1.2` or `"1 0.5"`. `once: true` plays one round and keeps the last value; `alternate: true` goes back and forth.

## Steps: one after another

A list of steps, played in order, then (unless `loop: false`) held for `end` seconds (1.5; `end: 2` beside `steps`, also
with `animate`), faded out in 0.6 s and started again. What a `show`, `draw`, `grow` or `wipe` names is hidden until then; everything else is there from the start,
and what no step names at all stays through the fade-out too (a background, a glow that drifts in `motion`). Each step lasts
`hold` seconds (default 1, longer if it needs it), then the next begins.

`fade: false` beside `steps` is for a scene that goes on without a break: a round ends where the steps do (`end` is 0
then), nothing fades out, and all is at once as it began. So let the last steps bring back what the round changed.

For things that overlap or have fixed times, give a step `at: seconds` (from the start of the loop): it begins then, whatever
came before, and steps after it follow on from it. `loop: 8` makes the whole loop 8 s long (fade-out included; at least 1 s).

```yaml
steps:
  - {show: Plan, mark: Plan, say: First a plan}       # say: caption below; stays until the next say ("" ends it);
                                                      # caption: {size: 18, color: text} at the top level is its look
  - {draw: Plan > Code, show: Code, mark: Code, done: Plan}
  - {flow: Plan > Code, hold: 2}                      # one dot runs over the edge during this step
  - {grow: "bar*", from: left, stagger: 0.15}         # from: left | right | top | bottom | center
  - {wipe: headline, from: left, dur: 1}              # uncovered from that side: a text that is written out, a bar that fills
  - {move: {job: [120, 0]}, set: {lamp: {fill: green}, note: {opacity: 0.3}}, dur: 0.8}
  - {move: {job: [120, 80]}}                          # on from there: 80 down; [0, 0] is back where it is drawn
  - {along: {job: way}, dur: 1.2}                     # its middle goes along a line or path (by id) or along edges
  - {along: {token: a > b > c}, reverse: true}        # ("a > b > c": one after the other); reverse: from the end
  - {glow: lamp, color: orange, hold: 1.5}            # a soft halo behind it while the step lasts
  - {hide: job}
```

- In one step, `draw` (an edge, path or line draws itself in `dur`, 0.5 s, dashed ones too) comes first, then the
  rest of that step.
- `mark`: accent border on a node for this step; what the last step marks stays marked while the end is held. `done`:
  green border from the start of this step on. Nodes only; for shapes use `set`.
- An edge that no step names is there when both its nodes are: it comes after them and goes with one that is hidden.
  A group's frame that no step names is there while one of its nodes is.
- `move` is counted from where the shape is drawn, every time (not from where the last `move` left it), and stays;
  `set` tweens opacity, translate, scale, rotate, fill, stroke. A key of `move` and `set` may name several: `"a, b"` or `job*`.
  Both take `dur` (0.6); so do `grow` (which scales from one side, also groups), `wipe` (which keeps the size and
  shows more of it) and `along` (the shape jumps to the start of the line and stays at its end, like after a `move`;
  slow at both ends of a bent way unless `ease: linear`). `ease: linear` on a step gives its
  `draw`, `grow`, `move` and `set` constant speed (they ease out otherwise). At the end of a loop what moved or grew
  fades out with the rest and starts the next round in place; colours stay until that is done.
- `stagger` works on `show`, `hide`, `draw`, `grow`, `wipe`: `{at: 0.6, show: "value*", stagger: 0.15}` shows each value 0.6 s
  after the bar that a `{grow: "bar*", stagger: 0.15}` started.

`motion` and `steps` can be used together. Without either, the drawing is static.
