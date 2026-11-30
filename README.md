# NYC 2×2s

Instagram-sized (1080×1350) 2×2 maps about New York City.

## Render

```
node render.js              # every chart in charts/ → out/*.png
node render.js 01-pizza     # one chart
HANDLE=@myaccount node render.js
node render.js --theme=editorial --out=out/typefaces --suffix=editorial
```

Themes set the typefaces: `poster` (default), `league-gothic`, `anybody`, `barlow`, `protest`,
`anton`, `editorial`, `inter`. The fonts in
`fonts/` are under the SIL Open Font License; their license files sit next to them.

Needs Node and Playwright with Chromium, plus the Inter font installed.

## Add a chart

Copy a file in `charts/` and edit it:

- `axes`: the four end labels. Keep left/right short.
- `corners`: optional name for each quadrant.
- `highlight`: optional quadrant to tint (`tl`, `tr`, `bl`, `br`).
- `items`: `label` (use `\n` to break lines), and `x`, `y` from -100 to 100.
  `x` runs left to right, `y` bottom to top.
  - `"generic": true` italicises joke entries that are not a real place.
  - `bullet` (`bg`, `fg`) draws a subway-style circle; `note` adds a caption under it.

Positions are rough: the renderer nudges labels apart so nothing overlaps, keeping
each one in its quadrant. It prints anything it could not separate or had to move far.

## Before posting

Placements are opinion. Names, opening status and any stats are facts: check them
against a current source the week you post, since venues close and prices change.
