# Fog Harbor Lighthouse: Echo Routes

雾港灯塔：回声航线 — a fog-harbor maze by lighthouse light.

[![Best Maze Game](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![Rank](https://make.fun/badge/best-maze-game-20261212-1200/xiaoxiao87ns/makefun-fog-harbor-lighthouse/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![Reward](https://make.fun/badge/best-maze-game-20261212-1200/xiaoxiao87ns/makefun-fog-harbor-lighthouse/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Entered in the make.fun bounty [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200) by [@xiaoxiao87ns](https://make.fun).

You are the lighthouse keeper's boat in a fog-drowned harbor maze. The lighthouse beam sweeps the lanes on its own; what it lights, you can see — what it leaves, the fog takes back. Light every beacon buoy so the exit buoy wakes, and sail home before the storm night ends.

## How to play

- **Move** — WASD / arrow keys (touch: left-half virtual joystick)
- **Hold the light （定光）** — Space or click: freeze the rotating beam for 3.5 s to keep a lane lit (burns oil)
- **Bronze mirrors** — Q places / retrieves a mirror on your cell, E rotates it; the beam refracts 90° off the mirror face into dead ends and past corners
- **R** restart the night · **Esc/P** pause · **M** mute

Eighteen nights, one new mechanism at a time, then combinations: creeping fog → hold-the-light → mirror refraction → tide gates that open and close on a beat (watch the countdown ring) → fog wraiths that hunt only in darkness and turn to stone in the beam → a twin prism beam → a moving ferry bridge → the storm-night finale → mirror-and-tide, twin-choir, ferry-and-floodgate, prism-storm, the long crossing, and a final night where everything arrives at once. Every maze is proven solvable by a time-expanded BFS solver before it ships (`game/src/solver.js`, checked by `test-drive.mjs`).

Star rating rewards fast times, oil kept in reserve, and how much of the harbor your wake has charted. The minimap fills in as you explore; your travelled wake glows, then slowly dims as the fog creeps back. When oil runs low or the night runs out, the screen edges breathe amber-red and a heartbeat tick quickens (a calm static frame if you enable Reduce Flicker). All music is synthesized live — a pentatonic pluck melody over soft pad chords and harbor wash — with separate Music and SFX toggles, and distinct bells, splashes, cracks and win/lose stingers.

## Run it

Static files, no build step, no network requests — serve `game/` with any static server (for example `node serve.ts`, then open <http://localhost:8080>) and play in desktop Chrome. All sound and music are synthesized live with Web Audio; there are no audio files.

## Layout

- `game/` — the game itself (`index.html` + ES modules under `game/src/`: `levels.js` seeded mazes, `solver.js` solvability proof, `world.js` simulation, `render.js` layered canvas art, `audio.js` synthesized sound, `input.js`, `shots.js` screenshot staging, `main.js` screens and loop)
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` out and writes `dossier.json` with the vendored make.fun library
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — real in-browser renders staged through the game's own `?shot=` scenes
- `test-drive.mjs` — headless test: drives the real simulation along the solver's path through all eighteen nights

License: MIT (see `LICENSE`).
