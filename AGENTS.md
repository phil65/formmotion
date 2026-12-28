# AGENTS.md

Graphics and clips as data, for agents: a small file becomes an animated (or static) SVG, or a clip drawn frame by frame.
No new drawing language: a small runtime and a library of **kinds**, programs written once that take a tiny data file and
make the whole graphic. This file is for working **on** formmotion. What is planned, what was measured and what the owner
decided: `PLAN.md` (it moves into `docs/design.md` later).

## Commands

```bash
bun install
bun test                      # all tests; one file: bun test test/sandbox.test.ts
bun run typecheck             # bun check
bun run lint                  # warnings fail
bun run fmt                   # single quotes, no semicolons, 120 columns
bun run build                 # dist/ with types (bun build --dts)
```

## Layout

- `src/sandbox/`: runs a program somebody else wrote (psychoscript): `export default function name(input, dice)`, no clock,
  no chance but the dice, and only the host's functions it was given (`functions`). Copied from formhouse's `src/sandbox`;
  when formhouse fixes something there, take it over.
- `src/index.ts` is the public API, name by name.
- `test/`: `bun test`.

## Rules

- Bun does everything: install, tests, lint, format, type check, the package build and scripts. No Node-only scripts, no
  `tsc`. Python (through uv) only for scripts that drive a browser or ffmpeg.
- Runtime dependencies are `psychoscript` and `yaml`, nothing else. No `==` pins.
- Same input, same output, byte for byte: no clock, no `Math.random`; chance comes from named dice.
- `version: 0` or none means trial: the format may change without a migration.
- Errors and warnings are read by agents: say what is wrong **and what to write instead**.
- A field gets into the types only when it works.
- English first. Relative imports in `src` end in `.js`. Comments are plain sentences and only where they say something
  the code doesn't. Short modules, small functions.
- Browser checks run off screen (headless), never in a window on somebody's desktop.
- User-visible changes get a line under `[Unreleased]` in `CHANGELOG.md`.
- A new kind or helper needs a reason from what agents wrote without it (`PLAN.md`, "Why"): it must take decisions away,
  not shorten syntax.
