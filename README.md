[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/h663244-gif/sunken-galleon-makefun-v11/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/h663244-gif/sunken-galleon-makefun-v11/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Sunken Galleon

Dive a coral reef to a sunken galleon through 6 seeded mazes. Chart the
reef with your sonar map, ride ocean currents, mind your oxygen, gather
every treasure key, and swim out through the golden EXIT hatch before your
air runs out.

## How to play

- The maze is visible on the main canvas. The golden hatch marked EXIT is
  the way out; it stays locked until you hold every treasure key for the
  level. A locked exit can be swum onto but will not open.
- The sonar map in the right-hand panel starts dark and fills in only
  where you have swum. The HUD always shows TIME, MOVES, MAP %, KEYS and
  OXYGEN, so every run is timed and counted.
- Oxygen drains with every step and slowly over time, and bumping a reef
  wall costs extra air. A wrong turn costs oxygen. Air bubbles scattered
  along the route refill it.
- Ocean currents (chevron lanes) push you one extra cell when you swim
  with the flow. Swimming across or against a lane leaves you standing
  on it, so currents speed a good route and never seal a corridor off.
- Press F for a sonar ping: it charts a wide circle around you at the
  cost of a little oxygen. You carry only a few pings per reef.
- Finish a reef under par for 3 stars. Clear all 6 reefs to recover the
  galleon's treasure.

## Controls

- Arrows / WASD: swim one cell (hold to keep swimming).
- Click a maze cell: swim the shortest route there.
- Space / Enter: start, continue, retry. P: pause. F: sonar ping.
- R: restart the reef. M: mute the WebAudio sounds.

## Features

- 6 seeded, deterministic levels that grow from 15×15 to 25×25, each with
  its own name, key count, bubble supply and current lanes.
- Seeded maze generation with loops, so every level has more than one
  route and every key, bubble and exit is reachable.
- Sonar fog-of-war minimap, oxygen economy, current slides, sonar pings,
  star ratings, best-run memory, and oscillator-only sound (no audio files).
- Fully static: `game/` has no build step and makes no network request.
  Open `game/index.html` from any static server and play.
- `?seed=N` fixes the layouts; `?shot=start|play|map|win` stages a
  deterministic scene for screenshots.
- `window.SUNKEN_MAZE` exposes `getWorld`, `findPath` and `stepPlayer`
  for scripted play-testing.

## Screenshots

The four screenshots in `screenshots/` are real renders of this game's own
code, captured in headless Chrome at 1280×720 from the `?shot=` scenes
(start, mid-run on a current lane, a later reef with the map mostly
charted, and the hatch-open win overlay). They were captured with a CDP
script driving the local static server; no screenshot was edited or
composited.

## Handing in

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` beside it to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and
writes `/output/dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`, following the kit starter's pattern. It clears
only the `game/` and `screenshots/` subtrees inside the output directory,
never the output directory itself:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`vendor/makefun-game.ts` is the kit's copy, unchanged. The game is
licensed under the MIT license (see LICENSE).
