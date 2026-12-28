# kind: sequence

A sequence diagram as an SVG: names with lifelines, messages from top to bottom. No coordinates.

```yaml
kind: sequence
title: Device login                 # optional
participants:                       # optional
  cli: My CLI
  auth: Auth server | OAuth 2.1     # "| text": small second line
messages:
  - cli > auth: request a code      # solid arrow, left name to right name
  - auth --> cli: code and URL      # reply: dashed
  - cli > cli: wait                 # to itself
  - auth --> cli: {label: 401 Unauthorized, color: red}
animate: true
```

```bash
bun /home/phil65/dev/oss/experiments/compact-drawings/tool/draw.ts login.draw.yaml -o login.svg
```

- **Participants** stand in the order listed. Without the list, the names in `messages` are the labels (spaces are fine),
  in order of first use. With it, everyone must be in it.
- **Messages**: `- from > to` alone has no text. Quote the whole entry if its text contains `: ` or ` #` or starts with `{`,
  `[` or a quote: `- "a > b: status: ok"`. Long texts wrap.
- **Look**: `theme: dark` (default), `light` or `auto` (no background, follows the page); `accent: purple` or a CSS colour.
  Colours: blue, green, red, yellow, purple, orange, pink, teal, or CSS.
- **Size** follows the content. `width: 800` or `size: [800, 500]` fixes it; the diagram fills it.
- **Animation**: static by default. `animate: true` draws one message after another, the newest in the accent colour,
  earlier ones grey (a message with its own `color` keeps it); then all fade out and it starts again.
  - `every: 1`: seconds from one message to the next
  - `end: 2`: extra seconds the full diagram stays
  - `loop: 12`: whole round in seconds instead (`messages × every + end + 1`); `loop: false` plays once

  Any of these numbers also turns the animation on.
