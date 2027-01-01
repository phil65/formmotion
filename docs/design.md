# formmotion: design, state and plan

What formmotion is for, what was measured before it was built, what the owner decided, what is built and what comes
next. Begun 2026-12-28 as the plan before the first line of code; kept current since.

## What it is

Graphics and clips as data, for agents: a small file becomes an animated (or static) SVG for a README or docs, or a
clip rendered frame by frame. Not a new drawing language. A small runtime and a library of **kinds**: a kind is a program
written once that takes a tiny data file and makes the whole graphic (layout, look, motion). Where no kind fits, the
agent writes a short program in JavaScript against one of two plain bottom layers.

It belongs to the family of formcad, formhouse and formfolk: a declarative file, optionally a sandboxed program
(madmanscript) that returns the same data, `version: 0` as trial, errors that say what to write.

## Why (measured)

Two measurements came before the first line of code (Claude Opus 5.6 as writer, one run per cell, 20 tasks). The trial
is not in this repo: it is in the owner's workspace under `experiments/compact-drawings` (its `README.md` has the
tables). In short:

- Recoding SVG as YAML or JSON saves nothing (+11 to 28 % / about equal).
- A general format won only on box-and-arrow diagrams (whole run 5 031 output tokens against 9 239 for one-off scripts);
  on everything else it tied with a script or lost.
- A kind: a sequence diagram for about 1 200 output tokens instead of 6 500, right at the first try. Writing the kind
  cost 28 610 once: paid back from the sixth use.
- Clips: a function of time (`frame(t)` returns one SVG) cost 47 995 over six clips, an animated SVG by hand 73 292,
  Remotion the same as the frame function on its three tasks. A helper kit on top saved nothing.
- A frame function runs unchanged in the psychoscript sandbox (identical output, 11 to 22 ms a frame on a busy laptop).
- Every way lacked one thing: measuring text.
- The file is the small part of a run: about 800 output tokens are fixed, plus about three per token of source, and a fresh
  agent reads about 36 000 input tokens before the brief. A way pays by "right at the first try" for one graphic, and by
  source size and thinking per token when one agent makes many.

## Which kinds and helpers (from what agents wrote)

An agent read the 49 sources that agents wrote in the trial when nothing was provided (29 of them code) and looked for
what repeats. "Saves" is the output of a one-off run minus the 1 200 tokens a `sequence` run took; "pays after" assumes
every kind costs what `sequence` cost to write (28 610). Both are borrowed from that one kind.

| Kind | Tasks in the trial | Saves per use | Pays after | Against it |
| --- | --- | --- | --- | --- |
| `sequence` (there) | 2 | about 5 300 | 6 uses | |
| `flow`: nodes, edges, groups; dots that flow, or steps (there, as `animate` in the format) | 3 to 4 | about 1 900 | about 15 | a script is already cheap here |
| `waterfall`: bars on one axis, nested rows; a timeline too (there) | 1 | about 4 200 | about 7 | one example |
| `states`, as an extension of `flow` (there: `animate: {walk}`) | 1 | about 2 100 | about 14 | self-loops and opposite arrows are where the trial format failed |
| `chart`: bars, lines | 2 | about 1 300 | about 21 | worth it for a consistent look, not for tokens |
| `race`: a table over time, for clips | 1 | about 5 400 | about 5 | rare |
| walkthrough: a UI mock with a cursor | 1 | | | wait for a second example |

Not kinds: title card, stations and tokens, illustration, map, loader.

The most repeated code is the cheapest: clamped ramps (13 of 15 clip files) and easings are one-liners, and a helper kit
that offered them saved nothing. The cost sits in the layout and timing of a known type of graphic, which only a kind
takes away. The kinds that are easy to justify by how often they occur save the least per use, and those that save much
rest on one task each: briefs from outside should come before many kinds are built.

Helpers, mainly for those who write kinds: `measure` with `wrap` (8 of 29 code files hard-code a text's width; done);
a loop clock (seconds to keyframes with stagger, hold, fade-out: 7 of 9 looping scripts do this arithmetic); a connector
(side anchors, S-curve, arrowhead, label spot, drawing itself, dashed too: 8 of 14); a page (card, fonts, colour roles
for light and dark; rounds and escapes by itself); a label box. None of the 29 code files escapes its label texts, and a
dashed line that draws itself has no standard recipe (four files, four workarounds).

## Decided by the owner (2026-12-28)

- The name is `formmotion` (free on npm, PyPI, crates.io that day). Static graphics are in: the case where nothing moves.
- A greenfield project, public on GitHub (the free CI is wanted).
- Direction: runtime plus kinds, no new language.
- Benchmarks and evals go on, **a little at a time**, not many series at once.
- The kinds should come from patterns in what agents write when nothing is provided.

## Decided by the owner (2026-12-29)

- First target: complex SVGs, animated and in several layers (illustrations, banners, stories in phases), the aim the
  project began with. Diagrams and the kinds stay what they are; what is built next is judged by that target.
- No blind judging of the 33 clips: the owner looks at them live some time.
- Publishing on npm waited at first; later that day the owner asked for a first release (0.1.0).
- A core in Rust with bindings (TypeScript one of them, so nothing is built twice) is a candidate for later, when the
  first user outside JavaScript is there. What it costs: the port (the fixtures say byte for byte when it is done),
  pele's layout by hand from then on instead of a copy, a slower loop while the format still moves, the kinds in Rust
  too. Programs and clips stay with the JavaScript binding: a program only returns data.

## What is built (2026-12-28)

Steps 1 to 8 below and the writers' guides of step 9: the sandbox, the trial's compiler with every file agents wrote as
a fixture (byte for byte), split into short modules (38 files, the longest about 200 lines), kinds in the package and beside
a drawing, `measure` and `wrap`, clips with their page and video, the command with `guide`. The faults known from the trial
are fixed (the last, node positions for shapes, with `on` and names as points; Gemini reviewed it and found five
faults, all true and fixed: `on` together with a name moved a point twice, a pivot did not count from the node, a
shape that a step grows was hidden by its node, shapes in one group shared their nodes, and a text on an unknown name
got a second error); the ones seen since are
listed below. Of step 10, `animate` stands for the kinds `flow` and `states`, and `waterfall` is there (measured: see "Evals"; Gemini reviewed it, ten findings, nine fixed: an example in the guide that did not run, numbers a hair off,
endless numbers, tiny numbers, short bars drawn as moments, colours with spaces, a text that left the drawing, a
warning without a pause at the end, the list form; the tenth is in the list below). Next: the rest of the fault list; further kinds after briefs from outside.

The split was held against the original on 5 624 hand-written drawings (every line of both reached) and 60 000 mutated
ones: same SVG, same errors and warnings. Two things were dropped as dead code (an unused helper, an unused field).

## What it was built from

The trial's folder (`experiments/compact-drawings` in the owner's workspace, not in this repo) had:

| What | Where | Becomes |
| --- | --- | --- |
| The trial compiler: data to animated SVG (nodes and edges with automatic layout, shapes, ambient motion, steps on one loop clock), CLI, `.draw.ts` programs, `kind:` files | `tool/draw.ts` (about 900 lines, one file) | `src/drawing/` |
| Its guide for writers | `tool/FORMAT.md` | `docs/format.md` |
| The kind `sequence` and its guide | `tool/kinds/sequence.kind.ts`, `sequence.md`, tests in `tool/kinds/try/` | `kinds/sequence.*` |
| Frame functions: contract, check and MP4 through framesheet and ffmpeg | `tool/clip.py`, `tool/clips/frames.md` | `src/clip/`, `scripts/clip.py` |
| A frame function inside the sandbox | `tool/sandbox_frames.ts` | `src/clip/` |
| Helper kit for frame functions | `tool/kit.js` | not taken (did not pay), except what `measure` needs |
| Agent-written files as fixtures: 23 `.draw.yaml` / `.draw.ts` (`runs/*/draw`, `draw2`), 6 more (`runs/c-*/draw`), 2 kind files (`runs/n-a/kind`, `runs/n-d/kind`), 6 `clip.js` (`runs/c-*/frames`) | `runs/` | `test/fixtures/` |
| Patterns in what agents wrote | `PATTERNS.md` | the section above |

The sandbox was first a copy of formhouse's (`src/sandbox/`, about 500 lines on `psychoscript`). Since 2027-01-01 it is the
package `madmanscript`, made from the same code; formmotion uses `generatorOf`, `CodeError` and the type `Functions` of it.

## Known faults of the compiler

Found in the trial and while the compiler was split. A fix may change snapshots: look at the new SVGs before writing them
(`bun scripts/fixtures.ts`).

| Fault | Where it lives |
| --- | --- |
| Self-loops and opposite edge pairs overlapped | fixed: a small loop at the node with room for it and its label; the two edges of a pair run side by side with their labels outside |
| Labels on vertical edges sat on the line | fixed: the edge's own direction counts: beside one that goes up or down, above one that goes sideways, with room for it between two nodes of a row |
| No arrowheads on `line` / `path` shapes | fixed: `arrow: end`, `start` or `both`, in the colour of the stroke, also when `set` changes it |
| `draw` on dashed lines only faded them in | fixed: a mask draws itself, and the dashes show through it (Chromium and Firefox) |
| `set` colours and drawn lines reset while the loop's fade-out still ran | fixed: drawn lines hold to the end, colours and borders go back in the last 0.1 s |
| `hide` left things missing at the start of the next loop | fixed: they come back, in their place, in the last 0.1 s of the round |
| The printed duration ignored `motion` (0 without steps) | fixed: without steps it is the longest round of the motion, and the `ok` line says so |
| `size` was only a minimum: with a frame around them, nodes were spread over more room than there was | fixed: frames count when the nodes are spread; when the content needs more, a warning says how much and what was taken |
| Look-alike node ids warned falsely ("Connecting" / "Reconnecting") | fixed: only a slip of one letter warns, and not another number ("node 1", "node 2") |
| An error thrown by a kind was reported as the writer's line | fixed: `KindError` names the kind |
| The same `say` three times in a row disappeared after the second | fixed |
| An empty entry in `ranks` gave `NaN` coordinates without an error | fixed: it is an error |
| `loop: 0` gave `NaN%` keyframes and no error | fixed: anything but seconds above 0, true or false is an error |
| A `motion` entry with an inherited name as its verb (`{toString: …}`) was accepted, or threw | fixed: only own keys count, in `motion`, in `set` and among the colours; an unknown verb is named |
| `size: big` was ignored silently when there are nodes | fixed: everything but two numbers above 0 is an error |
| A second edge between the same two nodes was dropped with its label, without a message | fixed: an error when something would get lost (another label, look or kind); the same edge again is fine |
| A node colour that is a CSS name (`tomato`) gave an invalid fill, `red/x` gave `#f85149NaN` | fixed: what is no hex colour is made less opaque with `color-mix`; a bad opacity is an error |
| `show` on a shape with `opacity: 0.4` brought it to 1 | fixed: every step starts from and comes back to its own opacity (0 counts as hidden until `show`) |
| `rotate` on `line` and `path` (and `circle`, `svg`) was ignored without a message | fixed: their points are turned, so that dots along them follow; raw SVG and a path that cannot be read are an error |
| `blink` or `flash` on something that `show` or `hide` also controls: the later one won | fixed: the second rule for the opacity goes on an element around the first, so both count |
| `draw` twice on one thing: only the last counted; `draw` plus `dash` on one path: two dash rules that did not fit | fixed: it is drawn each time; a line with marching dashes is drawn through a mask, like a dashed one |
| Two elements could get the same id (nodes `a` and `ar`; a shape `dot1` and the dot of a `flow`) | fixed: every id comes from the id maker, which also keeps the endings of inner elements and the ids in raw SVG free; without a collision they are as before |
| A `loop` shorter than a fade, or a negative `end`, gave keyframes out of order | fixed: a round takes at least 1 s, a shorter `loop` and a negative `end` are errors |
| `show` or `hide` on something whose opacity a `set` changed took it back to the shape's own | fixed: the opacity that was set counts as its full one |
| What moved or grew, was hidden and shown again, jumped back in view at the end of a round | fixed: it fades out with the rest first |
| A `draw` shorter than 0.12 s put the arrowhead before the line | fixed |
| Loops at nodes of two neighbouring columns or rows could touch | fixed: both nodes' reach counts in the gap |
| `width: 0` or a negative one on a line gave a broken arrowhead | fixed: an error |
| An edge back to an earlier node turned the reading order around: the start state ended at the bottom | fixed: the walk begins at a node nothing points at, else at the first one written, and the edge that leads back into it closes the circle |
| A long edge ran behind the nodes between its ends and hid their labels | fixed: it goes around them in an arc (`detours.ts`, `curves.ts`), back above and forward below (beside, in a column), the longer ones around the shorter ones and their labels. Of 12 839 edges in 4 000 random diagrams 1 238 ran behind a node, now 219: those with a node right beyond the foot on both sides. Arcs that would cross take different sides, and the arcs at one side of a node have feet of their own |
| `{dash}` on a dashed edge hopped | fixed: dashes of its own keep their pattern and move on by one round of it |
| `mark` / `done` on a coloured node turned it grey | fixed: the border goes back to the node's own colour |
| `hide` on a node left its edges; an edge of a node that was hidden and shown again was missing until then | fixed: an edge nobody names is there when both its nodes are |
| `blink` / `flash` on a pale shape went to opacity 1 | fixed: they go from its own opacity to a part of it |
| `anim` with `times` that are no numbers gave `NaN` | fixed: an error, also for times that fall or leave 0 to 1 |
| Raw `svg` shapes and groups ignored the style keys | fixed: `opacity` counts on both; `fill`, `stroke`, `width`, `dash`, `cap` are an error that says where to write them |
| `size` moved a node of another height out of line with its neighbours (a hub with a second line stood 2.6 px above the middle row, its wires bent) | fixed: the middles are spread, not the corners |
| `animate: flow` moved the dots of edges that leave one rank as one | fixed: they are spread over a round |
| A state machine needed shapes with coordinates for the start dot, the double border of an end state and a border in a colour without its tint; both writers of the measurement below read the coordinates out of the SVG | fixed: `shape: dot` (stands right before its node, comes with it in `build`), `border: double`, `fill` on a node |
| Two edges at one side of a node met in one point (`timeout` arrived where `reset()` left), so both writers drew one of them by hand | fixed (`ports.ts`): where edges come and go at one side, the two groups have a point each; one that runs straight keeps the middle. A fan still shares the middle |
| Placed by itself, a diagram stood as written: edges crossed that need not (random diagrams without `ranks`: 887 pairs of 10 536 edges), 297 ran behind a node, the state machine `n-b` had edges across two labels, a frame covered nodes that are not in it (2 041 times in 904 diagrams with groups), and a chain of 2 000 nodes took about 3 s | fixed: a diagram without `ranks` is placed by pele's layered layout (`layered.ts`, `route-wires.ts`, `src/vendor/pele`): 13 crossing pairs, 0 behind a node, 0 frames over a foreign node, 0.65 s for the chain. See "pele's layout as the placement" below |
| Node positions were not available to shapes laid over a diagram: writers read coordinates out of the SVG | fixed, both ways the owner was offered (`anchors.ts`): `on: <node or group>, side: <word>` moves a shape to that point, and `name.side` (with `dx dy` after it) is a point wherever one is written. The drawing keeps room for such shapes (with a `size` the nodes are placed once more with less room), and one that no step names comes and goes with what it hangs on |
| A frame nobody named came with the first of its nodes that was shown, also when others were there from the start, and stayed when all were hidden | fixed: it is there while one of its nodes is. A node that a step grows is there from then on, for its frame, its edges and what hangs on it |
| The kinds `sequence` and `waterfall` faded out early by themselves, and then the compiler did it again | fixed: they leave it to the compiler, so a round is 0.4 s shorter (`messages × every + end + 0.6`, `play + end + 0.6`). The line that sweeps across a `waterfall` has its opacity from `motion`, so that it is back only when the next round starts |
| In a loop, what a step grew without showing it faded in during the first 0.3 s of a round: bars of a `waterfall` that start then were pale while they grew | fixed: it is there in full at once, as it has no size before it grows. At the end it goes at the same pace as what was shown |
| With `ranks`, the gaps between nodes knew nothing of frames: the frame of one group lay over the nodes of the next (random diagrams with `ranks` and groups: 139 times in 1 464), a frame inside another shared its border line (189 times), and a frame grew by a name's height above an arc inside it | fixed (`layout.ts`: `framingOf`; `groups.ts`): the gaps count the frames that end between two nodes, a frame goes around the frames inside it, and an arc inside needs 8 px. In the same diagrams 0 frames over a foreign node, 0 overlaps, 0 shared borders, the mean area 3 % larger |
| A frame's name could stand on an edge that runs through its upper edge | fixed: the name stands at the right when a line runs through it at the left and none there (`placeNames`); frames are written after the edges and the name has the outline of an edge label, so that an edge through it stops at the letters. Names with a line through them, with `ranks`: 324 of 2 090, now 253 and readable; placed by the layout: 130, now 78 |
| With `ranks`: an arc whose both sides are blocked ran behind a node, and a dot lined up with its node could stand on such an edge | fixed (`wires.ts`: `drawWires`): where the arc still runs behind nodes, the edge takes the straight way when fewer nodes are in that, with its own point at each end. Random diagrams: 35 of 2 687 edges behind a node or dot, now 0 |
| With `ranks`: labels stood on nodes and on other edges, those of an edge pair on the other edges of a fan | fixed (`labels.ts`): a label that stands on a node, a line or another label goes to the first free place along its own line; where none is free, off the nodes and labels at least. Random diagrams, 1 407 labels: on a line 373, now 172; on a node 237, now 35 |
| With `ranks`: a loop or a note at one node moved it out of line with the node beside it in the next rank; a box grew as high as a circle in its row | fixed: the ranks with the most places are a grid (`placesIn`), and only boxes and pills take each other's size, in both layouts |
| Placed by the layout: all the edges at a circle or at the round end of a pill met in one point, so the two edges of a pair between two circles ran twisted and an arrowhead stood on the start of the other (random diagrams without `ranks`: 401 times) | fixed (`layered.ts`: `spanOf`, `reachOutline`): they share out the middle half of the side and go on to the outline. Now 0 times, and 12 labels on a line instead of 36 |
| A drawing that plays once ended with its last step: when that step held nothing (`hold: 0`), what it showed came in over the whole time instead of at its moment (two keyframes at 100 %) | fixed: it lasts until all that the steps began has come to rest |
| Found by Gemini's review of the three changes above (ten findings, nine true; the tenth, a shorter rank that stands centred so that a frame reaches over a node, was so before and has its warning) | fixed: a `sequence` of under a second holds until a round of 1 s is over, and takes a `loop` that is exactly as long as its messages (a hair below 0 in floating point); a round, looped or once, lasts until `done`, `say`, a drawn line and a long `set` of the last step are over, unless `loop` is written; an edge does not come when one of its ends goes in the 0.15 s before it would (`Timeline.unseen`); a straight way behind nodes takes no point of its own that leads it behind more; a start dot keeps off the frames of its node; an empty place `_` inside a group takes no room for a frame; a `waterfall` that plays once lasts until its line is across; of two groups around the same nodes the first written is the outer one, in the layered layout too |
| With `ranks`, a `size` only spread the nodes: a state machine that needs 965 px stayed 5 px wider than the 960 asked (eval of 2026-12-28, one of its two extra rounds). And a label stood on the border of a frame | fixed: when the diagram as it is turns out larger than the `size`, it is placed once more with the gaps that way at their least (48 px between columns, 40 between rows, a label's width times 1.15 plus 24 instead of 56) and spread over the size as before; that stays when it takes something off what is too much (not when a title is what is too wide). The compiler decides it from what the drawing needs, not the layout from the nodes alone: Gemini's review found four cases where that estimate shrank a diagram that fitted (a start dot whose edge has a label, a title above, a title wider than the size, two groups that share a node); the warning names what is needed at the least gaps (the state machine: 869 px, `arch-zones` with five columns 1 030 instead of 1 158). The border of a frame is a line for the labels: one moves off it, to a place on it rather than on an edge when nothing is free. Random diagrams with `ranks`: labels on a node 35 → 24 of 1 407, on a line 172 → 172; with groups 40 → 29 and 169 → 178 |

Still open, in the order they will be taken. The first two are limits of a layered layout and are not planned: it has
one rank per step along the edges, and a group is a box of its own.

| Fault | Where it lives |
| --- | --- |
| Placed by itself, the state machine `n-b` is 1 236 px wide where 960 is asked: six ranks with the labels on their lines do not fit at the smallest gaps. The warning says so; `ranks` (two rows by hand) is the way out | `layered.ts`: `LEAST`, `labelBox` |
| A diagram with groups is larger than it was (random diagrams: mean area 203 000 px² instead of 179 000): the edges into a group need room at its border. A group that shares only some of its nodes with another is not kept together: its frame comes afterwards, with the warning when it covers others. With `ranks` the writer keeps a group together: its nodes next to each other | `layered.ts`: `nested`; pele's `compound.ts` |
| With `ranks`: an edge keeps the middle of a side, on the start of another one, when its own point there would lead it behind a node, also with the point at one end only (random diagrams: 11 arrowheads on the start of another edge in 2 687 edges). On a dot there is no room for two points: meant so | `wires.ts`: `drawWires`, `ports.ts` |
| With `ranks`: a label that finds no free place stays on a line (172 of 1 407 in random diagrams); a name of a frame as wide as the frame has a line through it wherever it stands | `labels.ts`, `groups.ts`: `placeNames` |
| With `ranks`: the rank gap knows nothing of arcs, so a frame with an arc inside comes within 8 px of the next rank | `layout.ts` |
| In a loop, something that grows and whose opacity a `set` changes does not fade out at the end: it goes back to its full opacity and is gone at once | `play-steps.ts`: `playReturns` skips what has a setting for its opacity |
| A frame whose only node was moved, hidden and shown again stays, empty, while that node fades out in the last 0.6 s of a round | `play-steps.ts`: `hideMovedAtEnd`; `followers.ts` |
| With `ranks` and a `size`, the nodes of one rank move at most 1.6 times as far apart: two rows in a high drawing leave room above and below (a writer filled it with `_` places) | `layout.ts`: `layOut` |
| `wipe` and the cut at the card use CSS `clip-path` with `inset()` on SVG elements and `clip-path` on a group: seen in Chromium only | `play-steps.ts`: `playWipe`; `looks.ts` |

## Steps

Each step ends with `bun test`, `bun run typecheck`, `bun run lint`, `bun run fmt:check` and `bun run build` passing, and a commit.

1. **Skeleton**, modelled on formfolk: `package.json` (`formmotion`, 0.0.0, MIT, Bun >= 1.5, dependencies `psychoscript`
   and `yaml`, no `==` pins), `tsconfig.json`, `bunfig.toml`, `.oxfmtrc.json`, `.gitignore`, `.github/workflows/ci.yml`
   (build and test only, no release job yet), `AGENTS.md` (no `CLAUDE.md`), `README.md`, `LICENSE`, `CHANGELOG.md`.
2. **Sandbox**: formhouse's three files into `src/sandbox/`, plus one option: helper source put before a program (for `measure`).
3. **Fixtures first**: compile every agent-written file with the experiment's tool and keep the outputs as snapshots.
4. **The compiler** into `src/drawing/`: first as it is, byte-identical to the snapshots; then split into short modules
   (palette, parsing of nodes and edges, layout, edge geometry, shapes, timeline, ambient motion, writer), still
   byte-identical. Public: `compile(drawing)` returns `{svg, errors, warnings, width, height, seconds}`.
5. **Programs and kinds**: a `.draw.ts` program and `kind:` files as in the experiment; kinds live in `kinds/<name>.kind.ts`
   with `<name>.md` and test files; `sequence` comes over. An error from a kind names the kind's file.
6. **`measure(text, size, options)`** from a table of character widths (the sequence kind has one), in the host and inside
   the sandbox; the kind uses it instead of its own table.
7. **Clips**: `export const clip = {size, seconds, fps}` and `export default function frame(t)`, run through the sandbox;
   `frames` on the CLI; `scripts/clip.py` for the check and the MP4 (framesheet, ffmpeg). Rendering without a browser
   (resvg) is not taken up for now (owner, 2026-12-29): a browser shows what a reader will see (resvg sets text with the
   machine's fonts) and also seeks the animated SVGs, which resvg can not; formshot has a kind that draws SVGs and clip
   pages through the browser it keeps (since 2026-12-29: `formshot x.svg --at 1.5`, `formshot x.svg -o x.mp4`, `formshot
   name.html -o name.mp4`, and the sources in one step with `--lib <this checkout, built>`). resvg only if a measurement
   shows the browser in the way. Open, on the owner's word: the command's hint and `docs/clips.md` still name framesheet
   and `scripts/clip.py`; they could name formshot once it is on npm, and `scripts/clip.py` could go then.
8. **CLI**: `formmotion <file> [-o out.svg] [--check]`, exit codes, errors that say what to write.
9. **Docs**: `docs/design.md` (what was measured, the decisions, this plan's rest), `docs/format.md`, the kinds' guides, README.
10. **More kinds, one at a time**, in the order of the table above. Each: a guide of about 500 tokens, three test
    files, checked with framesheet, and one small measurement (two fresh agents use it from the guide alone).

Done differently than written above (2026-12-28, while building):

- Step 2: not helper source before a program but **functions of the host** that a program may call (`functions` in
  `generatorOf`): no text to splice in, and `measure` runs natively. The copied files are gone since: `madmanscript`.
- Step 4: files are read with the `yaml` package, not Bun's own YAML, so the library also runs in Node and on a page.
  The fixtures came out the same.
- Step 5: kinds are not type-checked, linted or formatted (they are sandbox programs, written fast; the strict index
  checks alone gave 29 errors in `sequence`). The package carries them as texts in `src/kinds.ts`, written by a script.
  The command also finds kinds of a project in `kinds/` beside the drawing.
- Step 6: `measure(text, size, {bold, font})` and `wrap(text, max, size)` are the sequence kind's own, moved to the host.
- Step 7: a clip is `export const clip` and `export function frame(t)` (as agents wrote it in the trial, no default
  export), in a file `name.clip.js`. Frames run 30 to a run of the sandbox: 0.7 to 5.6 ms a frame instead of 11 to 22.
  The sandbox cuts `Math.sin` and its like to 12 digits, so frames differ from a plain run in the last digits (up to
  2e-7 in one clip), nothing to be seen. The command writes one page with every frame in it; `scripts/clip.py` makes
  the video from that page, so the browser never runs the program itself.
- Step 8 has `formmotion guide [name]` too: the guides come with the package.
- Step 10, the rows `flow` and `states`: not kinds but a key of the drawing format, `animate: build | flow |
  {walk: "a > b > c"}` (`presets.ts`). The compiler knows the ranks and the edges; a kind in the sandbox would have to
  parse the edges and rank the nodes once more. It writes steps and motion as a writer would (the tests hold the two
  against each other), so everything after it is as before. What agents wrote by hand for it in the trial: the six
  step lines of `pipeline-draw2`, the repeated edge list of `arch-draw2`. Since loops at a node, opposite pairs and
  edges back are drawn as they should be, a state diagram is a diagram like any other. Not measured yet.

Left out on purpose: a general SVG shorthand, a helper kit for frame functions, recoding in YAML or JSON, anything that
needs Remotion.

## Rules for the repo (as in formfolk)

Bun does everything (install, tests, lint, format, type check, build with `bun build --dts`); no `tsc`, no Node-only
scripts; Python through uv only for `scripts/clip.py`. No runtime dependency beyond `madmanscript` and `yaml`. Same input,
same output: no clock, no `Math.random`, chance from named dice. `version: 0` or none means trial. Errors and warnings
say what is wrong and what to write instead. A field gets into the types only when it works. English first; relative
imports in `src` end in `.js`; short modules, small functions; comments only where they say what the code doesn't.
Browser checks run headless. Agent instructions in `AGENTS.md` only. Subagents use Opus; another vendor's model reviews
non-trivial changes (skill `cross-review`).

## Evals, a little at a time

One at a time, announced before it starts.

**Done 2026-12-28: `animate` from the guide alone.** Two fresh agents (Claude Opus 5.6), each made the trial's briefs
`arch`, `pipeline` and `n-b` in a row (the second one in the order `n-b`, `pipeline`, `arch`), with the brief, `formmotion
guide format` and `uvx framesheet inspect`, nothing else; neither looked at anything else. Held against the trial's second
draft of the format, where every graphic had a fresh agent of its own. Material: `experiments/compact-drawings/runs/_animate/`,
counted with `tool/in_a_row.py` (per graphic from the transcript; rounds are the writes that happened, not the report).

| | draft 2 | agent A | agent B |
| --- | ---: | ---: | ---: |
| output tokens: arch | 1 414 | 1 519 (first) | 636 (third) |
| pipeline | 1 917 | 1 309 | 1 174 |
| n-b | 5 950 | 3 810 (third) | 4 542 (first) |
| reading the guide, the report | in the above | 158 + 1 430 | 159 + 1 571 |
| all three | 9 281 | 8 226 | 8 082 |
| source tokens: arch / pipeline / n-b | 85 / 169 / 736 | 109 / 32 / 324 | 89 / 176 / 343 |
| rounds: arch / pipeline / n-b | 1 / 1 / 2 | 3 / 2 / 4 | 1 / 1 / 4 |

- **The run got 11 to 13 % cheaper, not more.** A graphic that is not the first costs clearly less (arch 636, pipeline
  1 174 to 1 309), the report for three is as long as three reports.
- **`animate` was used in one of four animated graphics**, and there only in a second round, to shorten steps that were
  already right (176 tokens of source became 32). B wrote the steps by hand because the guide did not say that `build`
  turns finished steps green. For `arch` neither took `animate: flow`: the brief wants the dots out of step, and
  `flow` moved those of one rank as one. Both are changed now (the guide, and `flow` spreads them).
- **`n-b` is a diagram now**: nodes, edges and `ranks` in YAML, half the source of the program with coordinates it was.
  It still took four rounds each and five or six shapes with coordinates read out of the SVG: the start dot, the double
  border, a border without tint, and the edge `Failed > Idle`, which the tool attaches where another edge already is.
  These are in the list of faults above. Without the last one the tool's own picture with two given rows is right.
- More rounds than in draft 2 (2.0 and 3.0 against 1.3): A tried a key the guide seemed to promise (`stagger` on `flow`)
  and rewrote a right file to make it shorter; the rest is `n-b`.
- The pictures: all six are right and clean. Seen by the agents and confirmed: a hub with a second line stood 2.6 px
  above its row (fixed).

**The same three again, 2026-12-28, after the changes that run led to** (one agent, formmotion at `7bbb759`; material in
`runs/_animate2/`): the guide's new words, `flow` out of step, `shape: dot`, `border: double`, `fill`, points of their
own for edges at one side.

| | draft 2 | A and B before | after |
| --- | ---: | ---: | ---: |
| output tokens: arch | 1 414 | 1 519 / 636 | 494 |
| pipeline | 1 917 | 1 309 / 1 174 | 555 |
| n-b | 5 950 | 3 810 / 4 542 | 2 289 |
| all three, with guide and report | 9 281 | 8 226 / 8 082 | 4 807 |
| source tokens: arch / pipeline / n-b | 85 / 169 / 736 | 109 / 32 / 324, 89 / 176 / 343 | 66 / 32 / 171 |
| rounds: arch / pipeline / n-b | 1 / 1 / 2 | 3 / 2 / 4, 1 / 1 / 4 | 1 / 1 / 3 |

`animate` was taken for both animated graphics, at the first try. `n-b` has no coordinate left: 25 lines of nodes, edges
and `ranks`. Its two extra rounds went into `ranks` (the automatic placement is too wide; the dot had to be named). What
the writer still missed is built since: `_` as an empty place in `ranks` (the main path was not straight without it),
a dot that `ranks` leaves out, and labels beside slanted edges instead of on them. One run, so the size of the gain is
a hint, not a number to quote.

**Mermaid as the way, 2026-12-28** (the column the trial never had). The same three briefs, written as Mermaid and drawn
by `mmd-viz` (the owner's tool: Mermaid text through pele's layouter to an animated SVG without script, 33 diagram
types; at `e135472`). Two fresh agents: A with the command's help alone, B also with its `DIAGRAMS.md` (1 370 tokens).
Material in `runs/_mermaid/`.

| | formmotion, last run | Mermaid A (help) | Mermaid B (help and guide) |
| --- | ---: | ---: | ---: |
| output tokens: arch | 494 | 3 593 | 1 232 |
| pipeline | 555 | 2 071 | 1 386 |
| n-b | 2 289 | 2 702 | 4 480 |
| all three, with guide and report | 4 807 | 10 442 | 9 292 |
| source tokens: arch / pipeline / n-b | 66 / 32 / 171 | 101 / 75 / 163 | 57 / 70 / 146 |
| rounds: arch / pipeline / n-b | 1 / 1 / 3 | 4 / 3 / 4 | 2 / 2 / 4 |

- **The files are as small, the runs cost twice as much.** The rounds went into what a writer cannot say there: a width
  (both bent `rankSpacing` until the picture was about 960 wide), a title at the top left, a glow, a double border, a
  white background without tint. Styles the tool does not know vanish without a message, so each try needs a look.
- **`pipeline` is not what the brief asks for** in either run: all five steps stand there from the start and a dot runs
  along the arrows. Steps over time are not in Mermaid, and the tool's motion is fixed per diagram type.
- **The layout is the strong part.** `n-b` placed by itself: no edge through a box, no label crossed, labels in small
  plates on their lines. Its main path climbs instead of running in one row, and it is 1 064 and 1 122 px wide.
- So for a brief that says how it should look and move, Mermaid is not the cheaper way; for "draw this state machine,
  I don't care how" it probably is (not measured: these briefs were written with full control in mind).
- What follows for this project: keep the format (size, node words, `animate`, steps), and take the placement from
  pele's layouter instead of growing an own one. `layered(nodes, edges, options)` is in the package (nodes and edges
  in, positions and edge points out, MIT) but not among its exports.

**pele's layout as the placement, 2026-12-28** (the owner said yes to the trial). `src/vendor/pele` holds a copy of
pele 1.13.0's `layered.ts` and `compound.ts` (3 200 lines, no imports, MIT) and its `routePath`; `layered.ts` here feeds
them and reads the result, `route-wires.ts` makes the edges. A diagram that writes no `ranks` goes this way; with
`ranks` the own layout stays, with its arcs and ports. What the glue adds: the nodes go in in reading order (so a
circle is cut where the own layout cut it), the nodes of a rank get one width, a loop gets its room, groups go in as
groups when they lie inside each other or apart, and with a `size` the gaps are set so that the diagram fills it (read
off a second layout with doubled gaps, between 0.6 and 4 times the usual gap between ranks, then checked: of 1 500
random diagrams with a size larger than they need, none says "too small"). The ranks that `animate` counts are the
reader's (one behind the last node that points at it), not the columns of the layout.

Gemini reviewed the glue (`d7c279f..5edf194`, own code only) and found four faults, all true and fixed: the room of
a loop was taken before the ranks were known (its label could leave the drawing), the fit to a `size` could overshoot
and then say "too small", a wide node beside a frame joined the ranks inside it, and a node named twice in a group
counted twice.

4 000 random diagrams (`tool/fuzz_layout.ts`), own layout at `d7c279f` against this one:

| | Own layout | pele's layout |
| --- | --- | --- |
| Errors, edges that leave the drawing | 0, 0 | 0, 0 |
| Edges behind a node, of 10 536 in diagrams without `ranks` | 297 | 0 |
| Pairs of edges that cross, same diagrams | 887 | 13 |
| Frames over a node that is not theirs, 904 diagrams with groups | 2 041 | 0 |
| Mean width and area of a drawing without `size` | 548 px, 173 000 px² | 553 px, 185 000 px² |
| The same with groups in three of ten | 553 px, 179 000 px² | 570 px, 203 000 px² |
| A chain of 2 000 nodes | about 3.5 s | 0.65 s |

The six fixture diagrams that changed (`arch`, `pipeline`, `static`, each twice) were looked at before and after: the
same pictures, with edges side by side at the hub instead of in one point and labels on the lines. `n-b` without
`ranks`: no crossing, no edge behind a node, labels free, 1 236 px wide.

The same three graphics again with it (one agent, `b17e256`, material in `runs/_animate3/`): 861 / 518 / 1 530 output
tokens, all 4 204 (before: 494 / 555 / 2 289, all 4 807), sources of 66 / 32 / 175 tokens, rounds 2 / 1 / 3. `n-b`
still took three rounds and still ends with `ranks`: at 960 px the machine has to stand in two rows, and no layout
that follows the edges in one direction gives that. The writer saw the warning (1 287 px needed), wrote `ranks` at
once without looking at the picture, and was done but for a colour. So the layout did not save this brief a round;
what it saves is every diagram that fits (crossings, edges behind nodes, frames). Changed from the run: the warning
now names `ranks` as a way out, the guide says when a diagram will be too wide and that a label keeps its colour on
a fill. The extra round in `arch` was the writer's slip (`*` inside an edge), the message was enough.

### `on` and `waterfall`, from the guides alone (2026-12-28)

One agent, three graphics in a row at `5a0b2b6` (material in `runs/_animate4/`): the trace waterfall `h-c`, a new
brief `arch-notes` (a diagram with a badge, a dot and two notes on nodes, all appearing with their nodes) and the
sequence diagram `n-d`. It got the format guide and what `formmotion guide` prints, and read the list, then the
guides of `waterfall` and `sequence`.

| Graphic | Output tokens | Rounds | Source, tokens | In the trial |
| --- | ---: | ---: | ---: | --- |
| `h-c` (kind `waterfall`) | 657 | 1 | 138 | 5 384 to 7 950 output, sources of 707 to 1 862 |
| `arch-notes` (`on`, `ranks`, steps) | 2 740 | 3 | 306 | new brief |
| `n-d` (kind `sequence`) | 862 | 1 | 101 | 1 099 with the kind, 6 797 to 7 109 without |

All 5 559 with the start and the report. Both kinds were found through the list and right at the first try. Every
note in `arch-notes` is written with `on`: no coordinate was read out of a result, and the notes come with their
nodes without a step naming them. Its three rounds: a comma between two edges in one `draw` (a list was needed, the
message did not say so), and a note that ran into its node. Changed from the run: a text on a node without `at`
stands 6 px off the side it is on (it sat on the border), the guide says how several edges are named in one step,
when a frame comes. The note that crossed the frame line led to room for what hangs on one node (owner: decide
yourself, perhaps optional): the first drawing of the shapes says how far each reaches past its node, more than 12 px
becomes room of the node (`hung`, part of `past` like the room of a loop), and the nodes are placed once more. So the
frame of its group holds a note and the nodes around move away. `room: false` on a shape keeps none.

Each shape that hangs is counted by itself, those inside a group too, and only one that hangs with all of its points:
a line from a node to a place written in numbers stands in the drawing and gets no room. With a `size`, what stands
around the nodes (arcs, frames, shapes on frames) can need more than the nodes were spread for: the nodes are placed
again with that much less, up to three times, and when it still does not fit they stand as without a size, where that
fits.

The layered layout keeps the room on all sides. Across the flow the place of a node grows on both sides, so that the
node stays in its middle. Along the flow (owner 2026-12-28: build it) it grows by what the largest of its rank needs
before and behind, so the nodes of a rank stay in line, and each edge goes straight on from the end of the place to
the node (`layered.ts`: `endsOf`, `nodeIn`, `reachNode`); the label of a loop has its room the same way. A frame of
the layout stands around the places of its nodes and so would hold the room of a whole rank: along the flow it comes
in to what its own nodes take (`tighten`). A text that is left to itself on a side where edges end would lie on them:
it stands past the last end, above the line beside a node and right of it above or below one (`anchors.ts`: `endsOn`,
`besideFor`). Where the ends are is read off the wires as they are drawn (`Wire.ends`), before the shapes are; with
written `ranks` the edges fan out right at the node, so there the text stands at the corner of the side. Before the
room along the flow, frames had to grow by themselves for what the layout kept no room for (`holdRooms`, with rules
for foreign nodes, frames beside and around); now the frames of the layout hold it, and only a frame that the layout
knows nothing of (one that shares some of its nodes with another) still grows side by side where no foreign node
comes under it (`placeFrames`). The price: a note along the flow moves the next rank away by its length.

Gemini reviewed the room along the flow (`dbb5d87`) and found six faults, all true and fixed: the ranks were read
after the nodes of a rank got one width, so a wide node joined the wrong rank; a room shorter than an arrowhead bent
the edge back on itself (the end itself moves there now); where the ends of edges lie was guessed from the ranks and
was wrong for wide nodes, for edges the layout turns round and for written `ranks` (now read off the wires); a frame
the layout knows nothing of came over the node above a note; and a frame held the empty room of a note outside it.

Gemini reviewed the first commit and found eight faults. Two were gone with the second commit (a false "too small"
with nested frames, loose frames over foreign nodes); six were true and are fixed: an inner frame grew out of its outer
one, a note above a node lay on the name of the frame, a frame grew into the frame beside it, `room` inside a group
shape did nothing, a line with one fixed point got room at its node, and a dot right before its node lost the room of
its note. 3 000 random diagrams with notes (`tool/fuzz_notes.ts`): no error, no `NaN`; frames over nodes that are not
in them 403 with notes against 411 without; a size 40 px larger than needed called "too small" in 0 cases (275 before
the change, an older fault with arcs and written ranks); of 4 535 notes on nodes 158 lay over a node that is not
theirs before the room along the flow, none after it.


After that:

1. Blind judging of the 33 clips: `experiments/compact-drawings/tool/judge_sheets.py` writes two contact sheets per
   video under a letter into `judge/<task>/<letter>/` and the key into `judge/key.json` (run it again before use, it
   skips what is there). Six judges, one per task, hold the sheets against the brief.
2. The kind `sequence` on briefs written by an agent that does not know it.
3. An agent that finds no kind writes one, then uses it: the realistic cost.
4. One agent, many graphics in a row (the fixed cost is paid once).
5. Another vendor's model as the writer.

How a measurement is run is in the trial's folder: `tool/usage.py`, `split.py`, `notes.py`, `measure.py`, and
`in_a_row.py` for one agent that makes several graphics. Also there, for
the layout: `tool/fuzz_layout.ts <repo>` (4 000 random diagrams: errors, `NaN`, edges that leave the drawing or run
behind a node) and `tool/chain.ts <repo> <n>` (the time for a chain of n nodes); `examples-2026-12-28/` has the five
drawings the arcs and `animate` were looked at with.

### Notes again, `walk` and nested frames (2026-12-28)

One agent, three graphics in a row at `2955e94` (material in the private workspace, `runs/_animate5/`): `arch-notes`
again, the new brief `states-walk` (the state machine of `n-b` with a token that goes through one run, each state
marked while the token is there) and the new static brief `arch-zones` (a region's frame with the frames of two zones
inside it, eight labelled edges). It got the format guide alone.

| Graphic | Output tokens | Rounds | Source, tokens | Before |
| --- | ---: | ---: | ---: | --- |
| `arch-notes` (`on`, `ranks`, steps) | 1 176 | 1 | 288 | 2 740 output, 3 rounds, source of 306 |
| `states-walk` (`animate: {walk}`, `ranks`) | 2 473 | 2 | 197 | `n-b` without motion: 1 530 to 2 289, 3 rounds |
| `arch-zones` (three groups, `ranks`) | 1 768 | 2 | 179 | new brief |

All 7 101 with the start and the report (1 522). All three pictures are right and framesheet reports nothing. `walk`
was taken at the first try and no coordinate is in the state machine; `arch-notes` needed no second round (the note
that ran into its node has its room now). Both second rounds came from a width: the state machine needs 965 px where
960 were asked, and `arch-zones` with a column for each of its five steps needs 1 158 px; the agent put two nodes into
one column, which the warning did not name as a way. One run: a hint.

Changed from the run: the warning names fewer ranks as a way out when `ranks` are written; what the last step marks
stays marked while the end is held (the last state of a walk lost its mark for the 1.5 s the picture stood); the guide
shows `end` as a key and no longer says that gaps shrink towards a `size`. Built after it: gaps that go to their least where the `size` is smaller (the state machine fits 960 px
now), and labels that keep off the borders of frames. Left open: a frame nobody names comes at its full size with its
first node.

### Scenes in layers (2026-12-29)

The first series for the owner's target. One agent, three graphics in a row at `e97047a`, from the format guide alone
(material in the private workspace, `runs/_animate6/`): `h-b` again (the job queue in phases), the new brief `h-e` (an
edge cache as a scene in three layers: a card whose fill runs from blue to black with two blurred glows that drift,
three cards with a shadow, glowing dots that travel, a bar and a headline that are uncovered) and `h-d` again (the
robot, an illustration, for comparison).

| Graphic | Output tokens | Rounds | Source, tokens | Before (a run of its own) |
| --- | ---: | ---: | ---: | --- |
| `h-b` (shapes, steps with `at`) | 8 698 | 2 | 1 642 | 7 891 output, source of 1 299 |
| `h-e` (raw SVG, steps, `anim`) | 6 942 | 2 | 1 588 | new brief |
| `h-d` (`anim` throughout) | 9 536 | 2 | 2 068 | 12 430 output, source of 1 846 |

All 27 209 with the start and the report. All three pictures are right. What it shows:

- No layers of their own were needed: the order of the shapes, and that what no step names stays through the
  fade-out, was enough for a background that goes on while the scene restarts.
- In `h-e`, 617 of the 1 588 source tokens were raw SVG: two gradients, a blur, a shadow, a clip to the card and SMIL
  for the drift (the agent took it that verbs do not reach ids inside raw SVG). Both uncoverings were `anim` on
  `clip-path` with times worked out as parts of the loop.
- `h-d` used no steps: they fade out at the end of a round, which a scene without a break cannot have. All of it is
  `anim` with a helper that turns seconds into parts of the loop.
- `h-b` cost what it did before: the thinking goes into where the tiles stand, and each trip beside a curved arrow is
  two or three `move`s.
- Small things: a word shown inside a card that was shown faded out twice as fast as the card; the caption went a
  moment before the rest; `guide format` failed in the run's folder (its bundle looks for `docs/` beside itself, the
  message named `format` as missing and as there in one line).

Built from it: fills that run from one colour into another, `background`, `blur`, `shadow`, the cut at the card,
`wipe`, `at` in seconds for `anim`, the single fade, the caption that goes with the rest, the clearer message. The
same scene written with them is 1 097 tokens instead of 1 588, without raw SVG (`fixtures/drawings/h-e-draw`). Not
measured again yet. Built after that, without a series of its own (owner: what is obvious need not be measured): `fade: false` for
rounds without the fade-out, `along` for a shape on a line, a path or edges, `glow` in a step, `caption` for the look
of the captions, and `bg` as the middle colour of a background that runs from one into another. Open: a halo does not
follow a shape that moves, and lies behind all shapes.

Gemini reviewed this too: nine findings, all true and fixed. `along` (and `move`) on a turned shape went in the turned
direction; something inside a group that stands elsewhere went from the group's own numbers, and its halo lay at the
origin; `bg` among the colours of a background became their middle; a caption in colours that run had no gradient in
the defs; a way that turns back on itself was taken as straight; a list of edges lost its direction; a short halo was
cut at the end; a closed path was not gone around, and an empty way said nothing; with `fade: false` a caption ended
at the very end stayed. Open: `along` knows nothing of a group around the shape that is turned, and a way inside a
group with `at` counts from the group.

The same three graphics again with all of it (2026-12-29, one fresh agent, at `58740ce`, from the guide alone):

| | output tokens before | now | rounds before | now | source tokens before | now |
| --- | --- | --- | --- | --- | --- | --- |
| `h-b` (queue and workers) | 8 698 | 6 200 | 2 | 2 | 1 642 | 1 268 |
| `h-e` (the scene in layers) | 6 942 | 4 294 | 2 | 1 | 1 588 | 1 098 |
| `h-d` (robot and plant) | 9 536 | 8 207 | 2 | 2 | 2 068 | 1 832 |
| all, with start and report | 27 209 | 20 048 | | | | |

All three pictures are right, the tool printed no error. `h-e` has no raw SVG left and came out in one round; its
source is as long as the one written by hand for the fixture (1 097). Taken: `background`, fills that run, `blur`,
`shadow`, `wipe` (twice), `caption`, `anim` with `at` in seconds (all of `h-d`'s motion, no helper for the times any
more). Not taken: `along` (the dots go straight, `move` is enough), `glow` in a step, `fade: false`. One writer and
one run each: the size of the step counts, not the last per cent. The second rounds were a larger caption (`h-b`) and
a wider pot (`h-d`). Three things the agent found unsaid are in the guide now: one key of `move` and `set` for several
ids, every `move` counts from the drawn place, any CSS easing.

Gemini reviewed it: eight findings, all true and fixed. A `background` that is no colour gave an SVG beside its
error; `wipe` was through before its time on short shapes (the open edge went on past the shape); the filter of a
group cut off parts that turn or move, and that of a line its stroke and arrowheads; a caption that the next one
follows at the end of a round lay over it; trying out shapes on nodes took ids for their fills; two values of an
`anim` at one moment were a ramp, not a jump; a fill took `none`, lists and nothing as colours; `blur: true` was 1 px.
