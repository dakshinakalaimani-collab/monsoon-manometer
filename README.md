# Monsoon Manometer

A 2D HTML5 Canvas hydraulic management game set in a monsoon valley with terraced paddy fields, linked stone tanks, brass-trimmed sluice gates, and a live U-tube manometer.

## How to Run
Open `index.html` directly in any modern web browser (no build step or external dependencies required).

## Levels
- **Level 1 — Beginner Stage (`1` key):** Calm monsoon drizzle, single floating debris log, `15s` surge timer, `±12 kPa` equalization tolerance, `4.0s` hold-to-win objective.
- **Level 2 — Advanced Split Lanes (`2` key):** Heavy monsoon surges, split-lane aqueduct divider, two floating debris logs, `7.5s` surge timer with pre-submerged lower lever, dual pressure targets (`ΔP A-B` & `ΔP B-C` within `±9 kPa`), `6.0s` hold-to-win objective.

## Controls
- **Drag / Scroll Gates:** Click and drag Gate A or Gate B up/down, or scroll over a gate.
- **Keyboard Gates:** `W`/`S` (or `↑`/`↓`) for Gate A, `I`/`K` for Gate B.
- **Balance Manometer Columns:** Click `P₁`/`P₂` on the U-tube manometer, press `A`/`D`, or press `Spacebar` to level.
- **Clear Debris Jams:** Click any floating or jammed wooden log.
- **Auto-Equalize:** `E` toggles automatic gate opening proportional to `|ΔP|`.
- **Audio Toggle:** `M` toggles procedural Web Audio SFX.
- **Restart / Switch Level:** `R` to restart, `Enter` to advance after winning Level 1, `1` / `2` to switch stages.
