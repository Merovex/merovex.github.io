# NC half-population map data

`map.json` drives the map in `_posts/2026-12-30-where-half-of-north-carolina-lives.html`,
through `assets/controllers/population_map_controller.js`.

- `w`, `h`: size of the SVG coordinate space everything below uses
- `state`, `counties`: SVG path data (modern county boundaries)
- `years`: one entry per census, 1920 to 2020
  - `y` year, `pop` state population
  - `area` percent of the state's land in the shaded region
  - `n` how many of the largest counties it takes to reach half the population
  - `d` SVG path of the shaded region
- `dots`: `[counts, points]` pairs. `counts[i]` is how many dots (1,000 people each) to
  draw in census `i`, taken from the front of the flat `[x, y, x, y, ...]` list `points`
- `labels`: `[city, x, y]`

County totals are census counts. Dot positions and shaded regions are estimates.

Sources: U.S. Census Bureau decennial counts, via
[Andrew Van Leuven](https://andrewvanleuven.com/post/countypopulations) (counties) and
[Stanford CESTA](https://github.com/cestastanford/historical-us-city-populations) (cities).
