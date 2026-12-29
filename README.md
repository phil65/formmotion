# formmotion

Graphics and clips as data, for agents: a small file becomes an animated (or static) SVG for a README or docs, or a clip
drawn frame by frame.

**State: a trial** (`version: 0`: the format may change without a migration). The plan, and the measurements it rests
on, are in [docs/design.md](docs/design.md).

```bash
bun add formmotion                              # the command needs Bun; the library runs in a browser too
bunx formmotion guide                           # what can be written: format, clips, and the kinds
bunx formmotion login.draw.yaml -o login.svg    # a drawing as data, or a kind (`sequence`, `waterfall`) with a few lines
bunx formmotion intro.clip.js                   # a clip: frame(t) gives one SVG; writes a page that plays it
```

The idea in short: writing SVG by hand costs an agent many tokens and several rounds, and a shorter syntax for the same
decisions saves little. What saves is a **kind**: a program written once that takes a tiny data file (who talks to whom,
which bars, which steps) and makes the whole graphic with its layout, look and motion. Where no kind fits, the agent
writes a short JavaScript program against one of two plain layers: a timeline that becomes an animated SVG, or a function
of time that returns one frame.

It belongs with [formcad](https://github.com/phil65/formcad), [formhouse](https://github.com/phil65/formhouse) and
[formfolk](https://github.com/phil65/formfolk).

## Development

```bash
bun install
bun test
```

More in [AGENTS.md](AGENTS.md).

## License

MIT. The layout of diagrams is a copy of [pele](https://github.com/obsidianmd/pele)'s (MIT, see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).
