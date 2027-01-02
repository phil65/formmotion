# Changelog

## [Unreleased]

## [0.1.2] - 2027-01-02

- Drawings: colours, easings and values that would end their CSS rule too early are errors (strings such as `path("…")`
  are fine), and the CSS is written as XML, so `url(#a&b)` no longer breaks the file. Errors too for an `opacity` outside
  0 to 1, numbers that are none (`true`, an empty text), a negative `hold`, `dur` or `stagger`, more than 100 `dots`, a
  node that stands in `ranks` twice, a `background` that is no colour, and a `loop` that is no time without `steps` as well.
- Drawings: a dot that flows in a step stays within it however short it is, and a warning says when that is too short to
  be seen; a path that is closed with `Z` is followed back to where it began; very long paths, large frames and `along`
  over many lines no longer take all the time and memory.
- `wrap()` no longer runs for ever at a huge width; its lines are the same as before. Programs may ask `measure` and `wrap`
  for up to 100,000 px.
- Clips: `clip.size` is at most 8192 px a side, there is always a frame at 0, and the page shows the last one of a very
  short clip; `export default` is told what to write instead; HTML in a frame (`foreignObject`, `iframe`) and `javascript:`
  written in entities are refused. The page runs only its own script, known by its hash.
- Clips: a label may say what only an attribute must not: "JavaScript: 40%", "case one = 3", "@keyframes".
- The kinds refuse a `size`, `every` or `width` that is no finite number, and the command says so when it cannot write the SVG.

## [0.1.1] - 2027-01-02

- Programs run in the sandbox of the package `madmanscript` instead of a copy in this one; what they may do and what they
  give is the same. Any version from 0.6 up to 1.0 will do.

## [0.1.0] - 2026-12-29

- The project begins. `formmotion file.draw.yaml` makes an animated SVG from a drawing as data (nodes and edges without
  coordinates, shapes, motion, steps), from a `.draw.ts` program that returns such data, or from a `kind: sequence` file.
- Programs can call `measure(text, size)` and `wrap(text, max, size)`.
- `formmotion file.clip.js` checks every frame of a clip (`frame(t)` gives one SVG) and writes a page that plays it;
  `scripts/clip.py` makes a video of the page.
- `formmotion guide [name]` prints the guides for writers.
- `arrow: end | start | both` puts arrowheads on `line` and `path` shapes; `a > a` is a loop at the node, `a > b` with
  `b > a` two edges side by side.
- `rotate` works on lines, paths and circles, `draw` on dashed lines, any CSS colour on nodes (`tomato`, `rgb(…)/50`).
- Loops: colours and drawn lines hold until the end, what `hide` took away is there again when the next round starts, and a
  shape's own `opacity` is kept by `show`, `hide`, `move` and `set`.
- Errors instead of silence for a `size` or `loop` that is none, a `loop` under 1 s, a line without a width, a second
  edge between two nodes, an unknown verb.
- The `ok` line of a drawing with only `motion` says how long its longest round is.
- A diagram with a circle (`idle > loading > ready > idle`) begins where it is written to begin, and an edge with nodes
  between its ends goes around them in an arc instead of behind them.
- An edge that no step names goes with a node that is hidden; `mark` and `done` give a coloured node its colour back;
  `dash` on a dashed line, `blink` and `flash` on a pale shape do what they say.
- Errors instead of silence for `times` that are none and for `fill` and its like on a group or on raw SVG.
- `animate: build`, `animate: flow` and `animate: {walk: "a > b > c"}` write the usual steps or motion of a diagram.
- A frame holds the arcs of the edges between its nodes.
- `size` keeps nodes of different heights in line when it spreads them, and `animate: flow` moves the dots of edges
  side by side out of step.
- Nodes: `shape: dot` (a start marker), `border: double` (an end state), `fill` (a fill of its own). Edges that come
  and go at one side of a node no longer meet in one point.
- `ranks`: `_` is a place that stays empty, and a start dot need not be named. The label of a slanted edge stands
  beside it, not on it.
- A diagram without `ranks` is placed by pele's layered layout (a copy, MIT): the nodes of a rank stand in the order in
  which the fewest edges cross, long edges go past nodes instead of behind them, labels have their room on the lines,
  a group keeps its nodes together and a group inside another lies inside its frame, and `size` also brings the nodes
  nearer. With `ranks` the nodes stand as written, as before.
- The warning for a `size` that is too small names `ranks` as a way out when the nodes are not placed by hand yet.
- Shapes can hang on a node or a group: `on: api, side: right` moves a shape there (its numbers count from that point),
  and `api.right` or `api.right 8 4` is a point wherever one is written. The drawing keeps room for them, and they
  come and go with their node in steps. A text on a node without `at` stands a little off the side it is on. A note on
  a node has room: the frame of its group holds it and the nodes around move away, along the flow too; `room: false`
  keeps none. A text on a side where edges end stands beside them.
- `kind: waterfall`: bars on one axis from `name: start duration` lines, nested rows indented; a request trace, a plan
  or a timeline, replayed with a line that sweeps across when `animate: true`.
- A group's frame that no step names is there while one of its nodes is: from the start, until the last one is hidden,
  and again when one comes back. Nodes that a step grows count from then on, for frames, edges and hanging shapes.
- What a step grows has its full colour from the first moment of a loop, and fades out together with what was shown.
- `kind: sequence` and `kind: waterfall` fade out once, at the end of the round, which is 0.4 s shorter
  (`loop` = `play + end + 0.6` for a waterfall).
- With `ranks`: groups side by side or in neighbouring ranks keep apart, a group inside another has its frame inside
  that one's, the columns (rows) with the most places stand as a grid, a box does not grow with a circle beside it, an
  edge takes the straight way where its arc would run behind nodes, and a label moves along its line off nodes, lines
  and other labels.
- The name of a frame stands at the right when an edge runs through it at the left, and an edge through it stops at
  the letters.
- Edges at a circle end at points of their own, on its outline: two edges between two circles run side by side.
- With `ranks`, a `size` smaller than the diagram brings the gaps between the ranks to their least; the warning names
  what the diagram needs then. The label of an edge keeps off the border of a frame.
- What the last step marks stays marked while the end is held (the last state of `animate: {walk}` too), and for good
  when the drawing plays once.
- The warning for a `size` that is too small along written `ranks` names fewer ranks as a way out.
- A round lasts until its last step has done what it began, also with `hold: 0`: played once (`loop: false`), and in a
  loop whose length is not written.
- Looks for scenes: a fill that runs from one colour into another (`fill: {down: [a, b]}`, `right`, `radial`; on
  shapes, nodes and as the `background`), `background` for the card, `blur` and `shadow` on shapes (`shadow` on nodes
  too). What reaches past the card is cut off at its round corners.
- Steps: `wipe` uncovers a shape from one side. Something shown inside a group that is shown fades out once at the end
  of a round, not twice, and the last caption of a round goes with the rest.
- `anim` takes its moments in seconds (`at: [1, 1.6, 4]`).
- `formmotion guide <name>` says where it looked when the guide's file is not there.
- Steps: `along` takes a shape along a line, a path or edges; `glow` is a halo for the time of a step; `fade: false`
  lets rounds follow each other without fading out; a step lasts as long as its tween. `caption: {size, color}` is
  the look of the captions. A `background` of several colours gives `bg` (and the outline of edge labels) its middle one.
