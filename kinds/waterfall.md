# kind: waterfall

Bars on one axis, a row each: a request trace, a build, a plan, a timeline. No coordinates.

```yaml
kind: waterfall
title: Request trace                # optional
unit: ms                            # optional: after the numbers ("200 ms")
animate: true
rows: |
  GET /orders: 0 800
    auth: 20 90
      load user: 65..105
    render: 680 110 red
  done: 800 0
```

```bash
formmotion trace.draw.yaml -o trace.svg
```

- **Rows** stand top to bottom as written, one per line after `rows: |` (a text: no `#` comments in it). A line is
  `name: start duration` or `name: start..end`, then a colour of its own if it has one. The name ends at the last `: `.
  An indented row is nested: its name stands further right, and each level has its colour. A row without a duration
  (`done: 800 0`) is a moment, drawn as a diamond.
- **Axis**: from 0 (or from the first start, when that is far from 0) to the last end, with grid lines at a round step.
  `tick: 200` sets the step, `from: 2020` and `to: 2030` the ends.
- **Lengths** stand right of each bar (inside one that reaches the end of the axis). `values: false` leaves them out,
  for a timeline of dates.
- **Look**: `theme: dark` (default), `light` or `auto` (no background, follows the page); `accent: purple` or a CSS colour.
  Colours: blue, green, red, yellow, purple, orange, pink, teal, or CSS.
- **Size**: 900 wide, as high as the rows need. `width: 640` or `size: [900, 480]` fixes it.
- **Animation**: static by default. `animate: true` replays it: a thin line sweeps across at constant speed, each bar
  grows behind it and its length appears when it is complete; then all stays, fades out and starts again.
  - `play: 4`: seconds of the sweep
  - `end: 2`: seconds the full chart stays
  - `loop: 8`: whole round in seconds instead (`play + end + 0.6`); `loop: false` plays once

  Any of these numbers also turns the animation on.
