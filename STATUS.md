# Emberline GP — build status

Bounty: best-racing-game-20261202-2000 ("Make the best racing game", $100 USDC top 50).
Deadline: 4 Dec 2026 03:00 WIB (2026-12-03T20:00:00Z). Fee: FREE (competition.yaml has no
entry_fee, no requires_tool; API entryFeesUsd "0.00").

## Game

**Emberline GP** — a top-down 2D circuit racer, the whole 1280x720 track visible at once.
3 laps, 6 cars (player starts P6 on the grid), countdown 3-2-1-GO, Catmull-Rom spline track
(bottom straight + start/finish, fast right-hander, S-curves on top, hairpin bottom-left).
Arcade physics: accel/brake/steer, drift slide with smoke and tyre marks (Shift), grass
slowdown, 2 boost pads, car-to-car bumps. 3 selectable cars (EMBER balanced / VOLT grippy /
DRIFT slidey). AI rivals use pure-pursuit + curvature braking + rubber-band; lap counting by
forward centreline distance. HUD: position, LAP x/3, race time, best lap, speed km/h, live
position tower with gaps, controls hint. Title / pause / race-complete screens; best time
saved in localStorage; screen-reader status line.

Controls: ↑/W accelerate, ↓/S brake/reverse, ←→/AD steer, Shift drift, P pause, Space/click
start and restart.

## Verification (all done 3 Dec 2026, ~13:00–13:20 WIB)

- Headless race sim (Node, autopilot): 3 laps in ~29 s, best lap ~9.5 s, no NaN, all 6 cars
  finish, P1–P4 within ~1.2 s (field stays close). Positions rank finished cars by
  finishTime (bug found and fixed in testing).
- Keyboard play-test via CDP: Space starts the race, ArrowUp accelerates (player ran wide
  onto the grass with no steering and slowed to 68 km/h — grass drag works).
- 4 screenshots are real renders of the game (headless Chromium, 1280x720, seed 1):
  1-race (mid-race lap 2), 2-start (grid under the lights), 3-drift (hairpin, smoke + tyre
  marks), 4-finish (RACE COMPLETE panel). All JPEG ≤ 96 KB (cap 256 KiB).
- `main.ts` builds dossier.json via the vendored library; two runs byte-identical.
  game/ = 10 files, 51.355 bytes (caps: 993 files, 48 MiB). No http(s) references in game/
  (one localhost URL in a main.ts comment was removed).
- Title screen verified visually (car select cards, best time, controls).

## Files

- `main.ts` (2.190 B, authored in-session, Node 22 stdlib + vendor/makefun-game.ts)
- `game/index.html` + `game/src/` (config, track, cars, world, render, input, random,
  shots, main.js) — 51.355 B total
- `vendor/makefun-game.ts` — copied from the kit, UNCHANGED
- `screenshots/1-race.jpg` (68.859 B), `2-start.jpg` (50.292 B), `3-drift.jpg` (69.087 B),
  `4-finish.jpg` (95.662 B)
- `shots.json`, `serve.ts` (from kit starter), `README.md` (3 LIVE make.fun badges)

## Kit

`~/workspace/makefun/best-racing-game-20261202-2000-kit/` — downloaded via the safe
procedure (curl -o, tar tzf clean, all paths under `<slug>-kit/`). kit.json format
`agent-fun/kit/v1`, bundle_sha256
761a23c93f9c9782655bfe9e1dc049786b799a4e81f1730a0996a0992070605e. competition.yaml:
NO entry_fee, NO requires_tool (FREE, authoritative).

## NOT done (parent's steps)

- `makefun init` NOT run — no anchor/round yet.
- No git init/commit in the workdir (no security notice fired anywhere in this build; the
  parent runs init in the empty repo first, then copies files in, per the arcade pattern).
- No push, no bundle, no submit. No LICENSE file in the workdir (init writes its own).
