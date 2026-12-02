[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/kiroroai/best-racing-game-20261202-2000/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/kiroroai/best-racing-game-20261202-2000/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

# Mudlight Rally

A top-down 2D rally racer for the [make.fun best racing game competition](https://make.fun/c/best-racing-game-20261202-2000). Three laps around a dusk dirt-and-asphalt loop with a hairpin, an S-curve and a plank bridge over a creek, against three rivals who stay in the fight to the line.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server). No build step, no network: every file the game loads lives under `game/`.

- Arrows or WASD to drive. Up accelerates, Down brakes and reverses, Left and Right steer.
- Brake early for the hairpin. Hard steering at speed slides the tail out and leaves skid marks and dust.
- A lap counts only after every checkpoint, in order. First across the checkered line after 3 laps wins.
- R restarts the race, M mutes the engine and skid sounds (synthesized with WebAudio, no audio files).
- `?shot=1..4` stages a race frame for screenshots. `?autoplay=1` runs a demo race.

## What is in the race

- A recognizable loop: hairpin on the right, S-curve on the left, plank bridge over a creek on the top straight, checkered start and finish line.
- Three AI rivals (Sari, Bimo, Raka) who follow the racing line, brake for corners and rubber-band gently so the field stays close for the whole race.
- Live HUD: lap counter, race position, speed in km/h, race timer, best lap and a minimap with every car on it.
- Start lights (3-2-1-GO), skid marks, dust, speed lines at full throttle, and a results screen with the standings.

## Layout

- `game/src/track.js`: the track spline, checkpoints and progress model.
- `game/src/car.js`: arcade car physics (velocity, grip, drift).
- `game/src/rivals.js`: rival AI and rubber-banding.
- `game/src/render.js`: track painting, cars, skid marks, dust and speed lines.
- `game/src/input.js`: keyboard and mouse input.
- `game/src/audio.js`: synthesized engine and skid sounds.
- `game/src/hud.js`: HUD, menus, start lights and results.
- `game/src/main.js`: game loop, race rules, camera and screenshot staging.
- `main.ts`: the make.fun hand-in program (copies `game/` and `screenshots/` to `/output`, writes `dossier.json`).
- `vendor/makefun-game.ts`: the kit's dossier library, unchanged.

## License

MIT. See [LICENSE](LICENSE).
