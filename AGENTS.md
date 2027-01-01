# AGENTS.md

Graphics and clips as data, for agents: a small file becomes an animated (or static) SVG, or a clip drawn frame by frame.
No new drawing language: a small runtime and a library of **kinds**, programs written once that take a tiny data file and
make the whole graphic. This file is for working **on** formmotion. What is planned, what was measured and what the owner
decided: `docs/design.md`.

## Commands

```bash
bun install
bun test                      # all tests; one file: bun test test/kinds.test.ts
bun run typecheck             # bun check
bun run lint                  # warnings fail
bun run fmt                   # single quotes, no semicolons, 120 columns
bun run build                 # dist/ with types (bun build --dts) and the command dist/cli.js
bun run kinds                 # src/kinds.ts again from kinds/ (a test fails when it is stale)
bun src/cli.ts file.draw.yaml # one drawing: --check writes nothing, -o names the SVG
bun src/cli.ts file.clip.js   # one clip: a page that plays it; then the two lines it prints (framesheet, the video)
bun scripts/clips.ts          # the snapshots in fixtures/clips again
bun scripts/fixtures.ts       # the snapshots in fixtures/drawings and of the kinds (fixtures/sequence, …) again; says which changed
```

## Layout

- The sandbox is the package [madmanscript](https://github.com/phil65/madmanscript) (`generatorOf`): it runs a program
  somebody else wrote, `export default function name(input, dice)`, with no clock, no chance but the dice, and only the
  functions it was given (`src/host.ts`). What is wrong in it is fixed there, not here.
- `src/drawing/`: `compile(data)` makes the SVG from the data of a drawing and says what is wrong with them. `compile.ts`
  calls the stages in order: reading (`theme`, `nodes`, `edges`, `specs`, `groups`), placing (`layered` and `route-wires`: the layered layout, for a diagram
  without `ranks`; `ranks`, `layout`, `detours`, `ports`, `wires`, `labels`: the nodes as `ranks` writes them; `canvas`, `sides`,
  `self-loops`), shapes (`shapes`, `shape-kinds`, `shape-lines`, `shape-parts`, `path`, `origin`), what can be named (`targets`), motion (`motion`,
  `motion-verbs`: all the time; `steps`, `timeline`, `play-steps`, `reveal`, `clock`: one after another), writing (`sheet`,
  `style`, `write`). The order counts: ids, keyframes and messages come out in the order in which they are made.
- `src/vendor/pele/`: a copy of the layout of [pele](https://github.com/obsidianmd/pele) (MIT), which the package does
  not export: `layered.ts` and `compound.ts` as they are there in `src/layout/`, `route.ts` cut out of its
  `src/svg/edges.ts`. The first lines of each file say which version. Never edit them: take a newer copy, keep the
  header, run the tests and `fuzz_layout.ts` (see `docs/design.md`). Lint, format and type check skip the folder.
- `src/source.ts`: from a file to those data (`drawingOf`): YAML as it stands, a `.draw.ts` program by running it, a
  `kind: name` file through its kind. `src/measure.ts`: `measure` and `wrap`, which every program may call (the host
  hands them in), because a program cannot ask a page how wide a text is.
- `kinds/<name>.kind.ts` with its guide for writers `<name>.md`: the kinds of the package. They are programs for the
  sandbox, not modules: nothing imports them, the type check, lint and format leave them alone, and their test is their
  fixtures. `src/kinds.ts` carries them as texts (written by `bun run kinds`).
- `src/clip/`: a clip is a program with `clip = {size, seconds, fps}` and `frame(t)`, which gives one SVG as text.
  `program.ts` runs it in the sandbox (many frames in one run), `check.ts` looks at every frame, `page.ts` writes the
  page that plays them. `scripts/clip.py` (Python through uv: framesheet's headless browser, ffmpeg) makes the video.
- `src/host.ts`: what every program may call.
- `docs/format.md`, `docs/clips.md`, `kinds/<name>.md`: the guides agents write from; `formmotion guide <name>` prints
  them. They are the product as much as the code: keep each short (a kind's guide about 500 tokens) and true.
- `src/cli.ts`: the command `formmotion`. The library itself reads no files.
- `fixtures/`: what agents wrote in the trial (`drawings/`, `clips/`) and each kind's own test files (`<kind>/`), each
  with the SVG (`.svg`) and the messages (`.txt`) it gives; of a clip three frames. `test/drawing.test.ts` compares them byte for byte: when a change is
  meant to alter the output, look at the new SVGs (framesheet) before the snapshots are written again.
- `src/index.ts` is the public API, name by name.
- `test/`: `bun test`.

## Rules

- Bun does everything: install, tests, lint, format, type check, the package build and scripts. No Node-only scripts, no
  `tsc`. Python (through uv) only for scripts that drive a browser or ffmpeg.
- Runtime dependencies are `madmanscript` and `yaml`, nothing else. No `==` pins.
- Same input, same output, byte for byte: no clock, no `Math.random`; chance comes from named dice.
- `version: 0` or none means trial: the format may change without a migration.
- Errors and warnings are read by agents: say what is wrong **and what to write instead**.
- A field gets into the types only when it works.
- English first. Relative imports in `src` end in `.js`. Comments are plain sentences and only where they say something
  the code doesn't. Short modules, small functions.
- Browser checks run off screen (headless), never in a window on somebody's desktop.
- User-visible changes get a line under `[Unreleased]` in `CHANGELOG.md`.
- A new kind or helper needs a reason from what agents wrote without it (`docs/design.md`, "Why"): it must take decisions away,
  not shorten syntax.

## Releases

The version is in `package.json`. A pushed tag `vX.Y.Z` publishes to npm through Trusted Publishing (the `release` job
in `ci.yml`) and makes a GitHub release; `[Unreleased]` in `CHANGELOG.md` gets the version and the date in the commit
that bumps it. `bun run test:pack` installs the packed file in an empty folder and runs the command there.
