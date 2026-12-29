# Monsoon Manometer — Phase 1 Game Plan

## 1. Concept & Theme
**Genre:** 2D Real-Time Hydraulic Management / Puzzle  
**Setting:** A stone-and-brass monsoon dam overlooking terraced farmland and a downstream town.  
**Core Fantasy:** You are the sluice operator watching the brass **manometer** (U-tube pressure gauge) as monsoon rain pours into the reservoir. Open and close sluice gates to keep pressure in the safe zone, release excess water before the dam bursts, and protect the downstream valley from flooding.

---

## 2. Gameplay Objectives

### Primary Objective (Win Condition)
Survive the monsoon storm until the **Storm Timer** reaches `0:00` without failing.

### Fail Conditions
- **Dam Burst (Over-pressure):** Reservoir water level / manometer pressure stays above the red danger line (`100%`) long enough for the structural integrity bar to hit `0`.
- **Downstream Flood:** Outflow surges past the valley's safe drainage limit for too long, submerging the town gauge.
- **Drought / Dry-Out (Level 2 optional risk):** Draining the reservoir below the minimum intake level (`10%`) starves the hydro-turbine / irrigation line.

### Performance Rating (1–3 Stars)
- **1 Star:** Survive the storm.
- **2 Stars:** Keep structural integrity above `60%`.
- **3 Stars:** Keep the manometer needle inside the **Sweet Spot** (green zone) for a high percentage of the storm and minimize flood warnings.

---

## 3. Core Mechanics

| Mechanic | How It Works |
| :--- | :--- |
| **Brass Manometer (HUD / Diegetic Gauge)** | A live U-tube mercury/water column driven by reservoir head pressure. Color-coded zones: Blue (Low), Green (Safe/Optimal), Amber (Warning), Red (Critical). Includes a needle/spike indicator during sudden rainfall gusts. |
| **Sluice Gates** | Interactive vertical gates with continuous or stepped aperture (`0%` closed to `100%` open). Controlled via mouse drag, scroll wheel, or keyboard (`W/S` or `↑/↓` for Gate A, `I/K` for Gate B). Opening a gate lowers reservoir pressure and increases downstream outflow. |
| **Dynamic Rain Inflow** | Storm intensity fluctuates between *Drizzle*, *Steady Rain*, and *Monsoon Gust*. Visual cues (cloud darkening, wind slant, thunder flash) telegraph incoming surges ~3 seconds before inflow spikes. |
| **Downstream Basin** | Water leaving the sluice gates enters a basin with a fixed natural drainage rate. If outflow exceeds drainage, the basin rises and threatens to flood the town marker. |
| **Mechanical Inertia** | Gates don't snap instantly—they move at a realistic crank speed with a slight lag, rewarding anticipation rather than panic clicking. |
| **Debris / Jam Hazard (Level 2)** | Heavy gusts wash floating logs/debris toward the gates. If a log hits an open gate, it reduces effective outflow until cleared by clicking/tapping it or briefly pulsing the gate. |

### Flow Loop
1. **Observe** the incoming rain forecast and the manometer column.
2. **Anticipate** pressure rises and open sluice gate(s) before hitting the Amber zone.
3. **Balance** outflow so the downstream basin stays below the flood mark.
4. **React** to gusts and debris jams until the storm clears.

---

## 4. Two-Level Structure

### Level 1: *First Squall* (Onboarding & Core Balance)
- **Goal:** Survive a **90-second** steady monsoon storm.
- **Layout:** Single reservoir, **1 Main Sluice Gate**, 1 brass manometer, and 1 downstream basin.
- **Rain Pattern:** Predictable rhythm — *Drizzle* → *Steady Rain* → brief *Heavy Squall* → *Clearing*.
- **Active Hazards:** None (no debris, no dry-out fail state). Focus is purely on learning gate inertia, reading the manometer, and balancing reservoir pressure vs. downstream flood level.
- **Tuning Target:** Easy to pass on first try; 3 stars require smooth gate feathering.

### Level 2: *Cloudburst* (Dual-Gate Management & Hazards)
- **Goal:** Survive a **120-second** peak monsoon storm.
- **Layout:** Larger reservoir, **2 Independent Sluice Gates**:
  - **Spillway Gate (Left):** High outflow, feeds directly into the **Town Basin** (high flood risk).
  - **Irrigation / Turbine Gate (Right):** Moderate outflow, feeds the **Terraced Fields** (slower drainage, bonus stability if kept fed).
- **Rain Pattern:** Rapidly shifting intensity with telegraphed **Cloudburst Surges** and a brief lull (creating a mild dry-out risk if both gates are left wide open).
- **Active Hazards:**
  - **Floating Debris:** Logs drift toward the gates during surges and jam outflow until cleared by clicking.
  - **Dual-Gauge Pressure:** Operator must balance the main manometer *and* watch both downstream gauges (Town Flood + Terrace Level).
- **Tuning Target:** Rewards proactive gate switching and quick debris clearing.

---

## 5. Recommended Phase 2 Scope (For Implementation)
- **Stack:** Vanilla HTML5 Canvas + CSS + JavaScript (zero dependencies, runs immediately in the browser).
- **Visual Style:** Clean 2D cross-section cutaway — dark slate monsoon sky, angled rain particles, translucent animated water with surface waves, riveted brass manometer, stone masonry dam, and simple glowing indicators.
- **Core Files:** `index.html`, `style.css`, `game.js` (or split simulation/rendering modules if preferred).
