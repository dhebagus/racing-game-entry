# Crescent Bay Grand Prix

A complete, original top-down racing game, built for the make.fun bounty
[**Make the best racing game**](https://make.fun/c/best-racing-game-20261202-2000)
($100 shared by the top 50, entries open 3–4 Dec 2026).

## The game

Three laps around the Crescent Bay circuit — a crescent-shaped loop with a
long bottom straight, a hairpin at the east end, a top straight and an
S-curve down the west side — against five rivals, each driving a car with
its own silhouette, pace and racing lane.

- **Drive:** ↑/W accelerate, ↓/S brake, ← →/A D steer, SPACE nitro, P pause, M sound. The mouse works all the menus.
- **The twist — Drift Surge:** hold a hard turn at speed and the car drifts, charging the purple DRIFT meter under the speedometer. A full meter turns SPACE into a SURGE — a gold burst faster than any nitro pad, worth +15 points, that burns no nitro. The meter bleeds away if you drive straight, so the charge is earned corner by corner.
- **Race:** 3 laps, 6 cars, position, lap counter, speedometer, best lap and a live minimap in the HUD.
- **Score:** finishing position points, a best-lap bonus, +10 per spark bolt, +5 per nitro pad, +15 per surge.
- **Lives:** 3. A hard hit on a barrier costs one; at zero lives the run is over.
- **Heats:** finishing opens the next heat with a faster field; the score carries over.
- **Feel:** drift smoke and skid marks when you turn hard at speed, sparks and a speed cut on the wall, a 3-light countdown start, and a synthesised engine hum and skid hiss (WebAudio, no audio files).
- **Controls, in one place:** the title screen carries a full CONTROLS panel (every key and what it does), the pause screen repeats it, and a hint pill runs along the bottom of every race.
- **Responsive:** the 1280×800 view letterboxes to any window at its own 16:10 aspect — never stretched, never clipped, from a phone-sized window up to a wide monitor.

Corners reward braking early: the hairpin cannot be taken flat out, and the
AI brakes for it too — plus a rubber band keeps the field close for the
whole race, so a mistake costs places instead of ending the contest.

## Play it

Serve `game/` with any static server and open `game/index.html` in desktop
Chrome. For example, from this repo root:

```sh
node serve.ts
# then open http://localhost:8080
```

No build step, no network request: every file the game loads sits under
`game/`, and all art and sound are drawn and synthesised in code.

## Layout

- `game/index.html` — the page; `game/src/main.js` boots the loop.
- `game/src/config.js` — tuning, the circuit's control points, the six cars.
- `game/src/track.js` — the circuit spline, arc lengths, nearest-point math.
- `game/src/car.js` — arcade car physics and the AI racing-line driver.
- `game/src/race.js` — screens, laps, lives, heats, score and pickups.
- `game/src/render.js` — the track, the cars, the HUD, the minimap, the screens.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesised engine, skid and beeps.
- `game/src/shots.js` — the `?shot=` scenes used for the screenshots.
- `screenshots/` — four real renders of this game's own code.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json` (`MAKEFUN_OUTPUT_DIR` stands
  in for `/output` outside the grader).
- `vendor/makefun-game.ts` — the kit's library, unchanged.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Two runs write identical bytes. Entry for @bagus-hardiansyah; MIT licensed.
