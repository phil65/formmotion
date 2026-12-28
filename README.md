# formmotion

Graphics and clips as data, for agents: a small file becomes an animated (or static) SVG for a README or docs, or a clip
drawn frame by frame.

**State: nothing to use yet.** The plan, and the measurements it rests on, are in [PLAN.md](PLAN.md).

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

MIT
