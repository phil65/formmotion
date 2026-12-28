# Changelog

## [Unreleased]

- The project begins. `formmotion file.draw.yaml` makes an animated SVG from a drawing as data (nodes and edges without
  coordinates, shapes, motion, steps), from a `.draw.ts` program that returns such data, or from a `kind: sequence` file.
- Programs can call `measure(text, size)` and `wrap(text, max, size)`.
