[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/kiroroai/best-racing-game-20261202-2000/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/kiroroai/best-racing-game-20261202-2000/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

# Mudlight Rally

A top-down 2D rally racer for the [make.fun best racing game competition](https://make.fun/c/best-racing-game-20261202-2000). Three laps around a folded dusk dirt-and-asphalt circuit with a detour hairpin, a chicane, an S-curve and a plank bridge over a creek, against five rivals who stay in the fight to the line.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server). No build step, no network: every file the game loads lives under `game/`.

- Arrows or WASD to drive. Up accelerates, Down brakes and reverses, Left and Right steer.
- Brake early for the hairpin. Hard steering at speed slides the tail out and leaves skid marks and dust.
- A lap counts only after every checkpoint, in order. First across the checkered line after 3 laps wins.
- R restarts the race, M mutes the engine and skid sounds (synthesized with WebAudio, no audio files).
- `?shot=1..4` stages a race frame for screenshots. `?autoplay=1` runs a demo race.

## What is in the race

- A recognizable folded circuit: a detour hairpin jutting into the infield, a chicane, an S-curve on the left, a hairpin on the right, a plank bridge over a creek on the top straight, checkered start and finish line.
- Five AI rivals (Sari, Bimo, Raka, Dini, Agus), each with its own handling profile and silhouette, who hold their own lines, pass slower cars ahead, and lock up when they enter a corner too hot — so overtaking chances are earned, not scripted.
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
