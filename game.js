(() => {
  "use strict";

  // Logical screen dimensions (16:9 reference coordinate system)
  const SCREEN = {
    width: 1280,
    height: 720,
    aspect: 1280 / 720,
  };

  // Layout coordinates shared across rendering layers
  const LAYOUT = {
    skyBottom: 250,
    damX: 600,
    damWidth: 110,
    damTop: 210,
    groundY: 590,
    reservoirLeft: 0,
    reservoirRight: 600,
    basinLeft: 710,
    basinRight: 1280,
    gateY: 465,
    gateWidth: 110,
    gateHeight: 110,
  };

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // Hydrostatic physics constants (P = ρ · g · h)
  const PHYSICS = {
    rho: 1000, // water density (kg/m³)
    g: 9.81, // gravity (m/s²)
    upperMaxHead: 12.0, // meters
    midMaxHead: 9.0, // meters
    lowerMaxHead: 7.0, // meters
  };

  // Runtime state for Phase 7 pressure calculation system
  const state = {
    time: 0,
    dt: 0,
    fps: 60,
    fpsTimer: 0,
    fpsFrames: 0,
    dpr: 1,
    reservoirLevel: 0.62, // mirrored from upperLevel for compatibility
    upperLevel: 0.62,
    midLevel: 0.44,
    lowerLevel: 0.28,
    gateA: 0.45,
    gateB: 0.35,
    targetGateA: 0.45,
    targetGateB: 0.35,
    autoEqualize: false,
    equalizedAB: false,
    equalizedBC: false,
    manometerTrim: 0, // player fine-tuning trim (-40..40 kPa) to balance P1 & P2 columns
    columnsBalanced: false,
    draggingGate: null, // "A" | "B" | null
    hoverGate: null, // "A" | "B" | null
    submergeTimer: 10.0, // counts down every 10s to trigger lower lever submergence
    submergeStage: 0, // 0..4 progressive flood level on lower control levers
    submergePulse: 0,
    debris: [], // floating monsoon log hazards
    jammedA: false,
    jammedB: false,
    activeHazards: [],
    level: 1,
    stage: "beginner", // "beginner" (calm) | "monsoon" (standard)
    levelStatus: "playing", // "playing" | "complete" | "failed"
    failReason: "", // "" | "BLOWOUT" | "OVERFLOW"
    holdProgress: 0, // seconds held balanced toward target objective
    holdTarget: 5.0,
    guideText: "",
    muted: false,
    audioCtx: null,
    lastWarnBeep: 0,
    lightningAlpha: 0,
    nextLightning: 8.0,
    shakeTime: 0,
    keys: {},
    basinLevel: 0.28, // mirrored from lowerLevel
    pressure: {
      upper: 0, // kPa
      mid: 0, // kPa
      lower: 0, // kPa
      diffAB: 0, // Upper - Mid (kPa)
      diffBC: 0, // Mid - Lower (kPa)
      flowA: 0, // normalized flow rate
      flowB: 0, // normalized flow rate
    },
    rainIntensity: 0.65,
    raindrops: [],
    clouds: [],
    splashes: [],
    flowParticles: [],
    mistOffset: 0,
    sprites: {},
  };

  // --- Procedural Offscreen Sprite Builder (Phase 4) ---
  function makeSprite(width, height, drawFn) {
    const off = document.createElement("canvas");
    off.width = width;
    off.height = height;
    const octx = off.getContext("2d");
    drawFn(octx, width, height);
    return off;
  }

  function createSprites() {
    // 1. Stone masonry block sprite (for dam piers & terrace walls)
    state.sprites.stoneBlock = makeSprite(64, 32, (octx, w, h) => {
      const grad = octx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#66717b");
      grad.addColorStop(1, "#465059");
      octx.fillStyle = grad;
      octx.fillRect(0, 0, w, h);

      // Mortar lines
      octx.strokeStyle = "rgba(18, 25, 31, 0.55)";
      octx.lineWidth = 2;
      octx.strokeRect(1, 1, w - 2, h - 2);
      octx.beginPath();
      octx.moveTo(w / 2, 0);
      octx.lineTo(w / 2, h / 2);
      octx.moveTo(0, h / 2);
      octx.lineTo(w, h / 2);
      octx.moveTo(w * 0.25, h / 2);
      octx.lineTo(w * 0.25, h);
      octx.moveTo(w * 0.75, h / 2);
      octx.lineTo(w * 0.75, h);
      octx.stroke();

      // Subtle bevel highlight
      octx.strokeStyle = "rgba(210, 225, 238, 0.14)";
      octx.lineWidth = 1;
      octx.beginPath();
      octx.moveTo(2, 2);
      octx.lineTo(w - 2, 2);
      octx.moveTo(2, h / 2 + 2);
      octx.lineTo(w - 2, h / 2 + 2);
      octx.stroke();
    });

    // 2. Mossy grass terrace cap sprite
    state.sprites.grassCap = makeSprite(64, 16, (octx, w, h) => {
      octx.fillStyle = "#3c7a42";
      octx.fillRect(0, 0, w, 10);
      octx.fillStyle = "#2b5930";
      octx.fillRect(0, 10, w, h - 10);
      // Blades / mossy fringe
      octx.fillStyle = "#52a155";
      for (let x = 2; x < w; x += 8) {
        octx.fillRect(x, 0, 4, 4);
      }
      octx.fillStyle = "#234a27";
      for (let x = 4; x < w; x += 12) {
        octx.fillRect(x, 10, 6, 4);
      }
    });

    // 3. Sluice gate frame housing sprite
    state.sprites.sluiceFrame = makeSprite(92, 130, (octx, w, h) => {
      // Side guide rails
      octx.fillStyle = "#2a353e";
      octx.fillRect(0, 0, 14, h);
      octx.fillRect(w - 14, 0, 14, h);
      // Top beam header
      octx.fillStyle = "#384652";
      octx.fillRect(0, 0, w, 18);

      // Brass trim & bolts
      octx.strokeStyle = "#c4a462";
      octx.lineWidth = 2;
      octx.strokeRect(1, 1, w - 2, h - 2);
      octx.fillStyle = "#e0c27d";
      const bolts = [
        [7, 9],
        [w - 7, 9],
        [7, 45],
        [w - 7, 45],
        [7, 90],
        [w - 7, 90],
        [7, h - 9],
        [w - 7, h - 9],
      ];
      for (const [bx, by] of bolts) {
        octx.beginPath();
        octx.arc(bx, by, 2.5, 0, Math.PI * 2);
        octx.fill();
      }
    });

    // 4. Sluice gate steel shutter plate sprite
    state.sprites.sluicePlate = makeSprite(64, 86, (octx, w, h) => {
      const grad = octx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, "#2f3d48");
      grad.addColorStop(0.5, "#425361");
      grad.addColorStop(1, "#2b3742");
      octx.fillStyle = grad;
      octx.fillRect(0, 0, w, h);

      // Horizontal ribs
      octx.fillStyle = "#1f2a33";
      for (let y = 14; y < h; y += 20) {
        octx.fillRect(0, y, w, 5);
      }

      // Diagonal hazard/brass accents
      octx.strokeStyle = "#c4a462";
      octx.lineWidth = 2;
      octx.strokeRect(1, 1, w - 2, h - 2);

      // Central lift bracket
      octx.fillStyle = "#c4a462";
      octx.fillRect(w / 2 - 10, 4, 20, 8);
      octx.strokeStyle = "#e6d29e";
      octx.beginPath();
      octx.arc(w / 2, 0, 5, 0, Math.PI);
      octx.stroke();
    });

    // 5. Stone water channel / aqueduct segment sprite
    state.sprites.channelSegment = makeSprite(64, 24, (octx, w, h) => {
      octx.fillStyle = "#48535c";
      octx.fillRect(0, 0, w, h);
      octx.fillStyle = "#22303c";
      octx.fillRect(0, 4, w, h - 10);
      octx.fillStyle = "rgba(180, 225, 245, 0.25)";
      octx.fillRect(0, 6, w, 3);
      octx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      octx.beginPath();
      octx.moveTo(0, 1);
      octx.lineTo(w, 1);
      octx.stroke();
    });
  }

  function seedAtmosphere() {
    state.raindrops = Array.from({ length: 165 }, () => ({
      x: Math.random() * SCREEN.width,
      y: Math.random() * SCREEN.height,
      len: 12 + Math.random() * 20,
      speed: 520 + Math.random() * 300,
      alpha: 0.14 + Math.random() * 0.28,
    }));

    state.clouds = [
      { x: 100, y: 88, rx: 165, ry: 46, speed: 9, layer: 0 },
      { x: 420, y: 66, rx: 210, ry: 54, speed: 7, layer: 0 },
      { x: 760, y: 82, rx: 190, ry: 50, speed: 8, layer: 0 },
      { x: 1110, y: 64, rx: 175, ry: 48, speed: 10, layer: 0 },
      { x: 240, y: 128, rx: 150, ry: 38, speed: 15, layer: 1 },
      { x: 640, y: 118, rx: 175, ry: 40, speed: 13, layer: 1 },
      { x: 1020, y: 132, rx: 160, ry: 36, speed: 16, layer: 1 },
    ];

    state.splashes = Array.from({ length: 24 }, () => ({
      x: 30 + Math.random() * 1210,
      y: 0,
      phase: Math.random() * Math.PI * 2,
      speed: 3 + Math.random() * 3,
      radius: 4 + Math.random() * 6,
    }));

    // Animated water droplets flowing through Channel A (x: 420..512) and Channel B (x: 818..910)
    state.flowParticles = Array.from({ length: 36 }, (_, i) => ({
      channel: i < 18 ? 0 : 1,
      t: Math.random(), // 0..1 across channel length
      offsetY: (Math.random() - 0.5) * 10,
      size: 1.8 + Math.random() * 2.2,
    }));

    // Floating monsoon debris logs for Phase 12 collision & hazard detection
    spawnDebris();
  }

  function spawnDebris() {
    state.debris = [
      { id: 1, tank: 0, x: 180, y: 420, w: 38, h: 12, vx: 22, jammed: false },
      { id: 2, tank: 1, x: 610, y: 470, w: 36, h: 12, vx: 18, jammed: false },
    ];
    state.jammedA = false;
    state.jammedB = false;
  }

  // 2D AABB sprite collision helper
  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  // Keep canvas crisp on high-DPI screens while preserving logical 1280x720 space
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.dpr = dpr;

    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(
      targetW / SCREEN.width,
      0,
      0,
      targetH / SCREEN.height,
      0,
      0
    );
  }

  // --- Pressure Calculation System (Phase 7: P = ρ·g·h, ΔP across linked tanks) ---
  function computePressures() {
    const hUpper = state.upperLevel * PHYSICS.upperMaxHead;
    const hMid = state.midLevel * PHYSICS.midMaxHead;
    const hLower = state.lowerLevel * PHYSICS.lowerMaxHead;

    const pUpper = (PHYSICS.rho * PHYSICS.g * hUpper) / 1000; // kPa
    const pMid = (PHYSICS.rho * PHYSICS.g * hMid) / 1000; // kPa
    const pLower = (PHYSICS.rho * PHYSICS.g * hLower) / 1000; // kPa

    const diffAB = pUpper - pMid; // driving Gate A
    const diffBC = pMid - pLower; // driving Gate B

    // Bidirectional Torricelli-style equalization flow driven by ΔP
    // Jammed debris reduces effective gate outflow to 25%
    const jamFactorA = state.jammedA ? 0.25 : 1.0;
    const jamFactorB = state.jammedB ? 0.25 : 1.0;
    const signAB = diffAB >= 0 ? 1 : -1;
    const signBC = diffBC >= 0 ? 1 : -1;
    const flowA = signAB * state.gateA * jamFactorA * 0.028 * Math.sqrt(Math.abs(diffAB));
    const flowB = signBC * state.gateB * jamFactorB * 0.028 * Math.sqrt(Math.abs(diffBC));

    state.equalizedAB = Math.abs(diffAB) <= 1.5;
    state.equalizedBC = Math.abs(diffBC) <= 1.5;

    state.pressure.upper = pUpper;
    state.pressure.mid = pMid;
    state.pressure.lower = pLower;
    state.pressure.diffAB = diffAB;
    state.pressure.diffBC = diffBC;
    state.pressure.flowA = flowA;
    state.pressure.flowB = flowB;
  }

  function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * SCREEN.width,
      y: ((e.clientY - rect.top) / rect.height) * SCREEN.height,
    };
  }

  function hitTestGate(cx, cy) {
    if (cx >= 404 && cx <= 528 && cy >= 375 && cy <= 580) return "A";
    if (cx >= 802 && cx <= 926 && cy >= 395 && cy <= 600) return "B";
    return null;
  }

  function applyGateDrag(gate, cy) {
    const topY = gate === "A" ? 402 : 424;
    const bottomY = gate === "A" ? 512 : 534;
    const frac = Math.max(0, Math.min(1, 1 - (cy - topY) / (bottomY - topY)));
    state.autoEqualize = false;
    if (gate === "A") state.targetGateA = frac;
    else state.targetGateB = frac;
  }

  function resetGame() {
    const isCalm = state.stage === "beginner";
    state.upperLevel = isCalm ? 0.62 : 0.68;
    state.midLevel = isCalm ? 0.50 : 0.48;
    state.lowerLevel = isCalm ? 0.42 : 0.34;
    state.targetGateA = isCalm ? 0.4 : 0.45;
    state.targetGateB = isCalm ? 0.35 : 0.35;
    state.gateA = state.targetGateA;
    state.gateB = state.targetGateB;
    state.manometerTrim = 0;
    state.submergeTimer = isCalm ? 15.0 : 7.5;
    state.submergeStage = isCalm ? 0 : 1; // Level 2 starts with lower lever partially submerged
    state.submergePulse = 0;
    state.shakeTime = 0;
    state.levelStatus = "playing";
    state.failReason = "";
    state.holdProgress = 0;
    state.holdTarget = isCalm ? 4.0 : 6.0;
    spawnDebris();
    if (isCalm && state.debris.length > 0) {
      state.debris = [state.debris[0]]; // single gentle debris log in Beginner stage
    }
    computePressures();
  }

  function updateLevel1Objective(dt) {
    if (state.levelStatus !== "playing") return;

    // --- Lose Conditions: Pressure Blowout & Reservoir Overflow (Phase 19) ---
    if (Math.abs(state.pressure.diffAB) > 58 || Math.abs(state.pressure.diffBC) > 58) {
      state.levelStatus = "failed";
      state.failReason = "BLOWOUT";
      playBlowoutEffect();
      return;
    }
    if (state.upperLevel >= 0.99 || state.midLevel >= 0.99 || state.lowerLevel >= 0.99) {
      state.levelStatus = "failed";
      state.failReason = "OVERFLOW";
      playBlowoutEffect();
      return;
    }

    const isLevel2 = state.stage === "monsoon";
    const tol = isLevel2 ? 9 : 12; // tighter tolerance in Level 2
    const abOk = Math.abs(state.pressure.diffAB) <= tol;
    const bcOk = Math.abs(state.pressure.diffBC) <= tol;
    const eqReady = isLevel2
      ? abOk && bcOk && !state.jammedA && !state.jammedB
      : (abOk || state.columnsBalanced) && !state.jammedA;

    if (state.jammedA || state.jammedB) {
      state.guideText = isLevel2
        ? "Level 2: Clear jammed debris logs in BOTH lanes first!"
        : "Step 1: Click the jammed wooden log to clear the sluice gate!";
    } else if (isLevel2) {
      if (!abOk && !bcOk) {
        state.guideText = "Level 2: Dual Target — balance ΔP A-B (W/S) & ΔP B-C (I/K)!";
      } else if (!abOk) {
        state.guideText = "Level 2: ΔP B-C OK ✓ — now equalize ΔP A-B with Gate A (W/S)!";
      } else if (!bcOk) {
        state.guideText = "Level 2: ΔP A-B OK ✓ — now equalize ΔP B-C with Gate B (I/K)!";
      } else {
        const remain = Math.max(0, state.holdTarget - state.holdProgress);
        state.guideText = `Level 2: Both targets balanced! Hold ${remain.toFixed(1)}s to win!`;
      }
    } else if (!abOk) {
      state.guideText = "Step 2: Drag Gate A up (or press W) to lower ΔP and equalize!";
    } else if (!state.columnsBalanced) {
      state.guideText = "Step 3: Press A/D or Spacebar to level both manometer columns!";
    } else {
      const remain = Math.max(0, state.holdTarget - state.holdProgress);
      state.guideText = `Step 4: Great balance! Hold steady for ${remain.toFixed(1)}s to finish Level 1.`;
    }

    if (eqReady) {
      state.holdProgress = Math.min(state.holdTarget, state.holdProgress + dt);
      if (state.holdProgress >= state.holdTarget) {
        state.levelStatus = "complete";
      }
    } else {
      state.holdProgress = Math.max(0, state.holdProgress - dt * 0.45);
    }
  }

  // --- Interactive Gate & Lever Controls (Phase 9) ---
  // --- Procedural Web Audio Engine (Phase 18: Zero-Dependency Sounds) ---
  function ensureAudio() {
    if (state.muted) return null;
    if (!state.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) state.audioCtx = new AC();
    }
    if (state.audioCtx && state.audioCtx.state === "suspended") {
      state.audioCtx.resume().catch(() => {});
    }
    return state.audioCtx;
  }

  function playSluiceSound() {
    const actx = ensureAudio();
    if (!actx) return;
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(140, actx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(68, actx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.08, actx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.09);
    osc.connect(gain);
    gain.connect(actx.destination);
    osc.start();
    osc.stop(actx.currentTime + 0.09);
  }

  function playWarningBeep() {
    const actx = ensureAudio();
    if (!actx || state.time - state.lastWarnBeep < 1.8) return;
    state.lastWarnBeep = state.time;
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, actx.currentTime);
    gain.gain.setValueAtTime(0.05, actx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(actx.destination);
    osc.start();
    osc.stop(actx.currentTime + 0.15);
  }

  function playBlowoutEffect() {
    state.shakeTime = 0.35;
    state.lightningAlpha = Math.max(state.lightningAlpha, 0.35);
    const actx = ensureAudio();
    if (!actx) return;
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(110, actx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(36, actx.currentTime + 0.32);
    gain.gain.setValueAtTime(0.11, actx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + 0.34);
    osc.connect(gain);
    gain.connect(actx.destination);
    osc.start();
    osc.stop(actx.currentTime + 0.35);
  }

  function setupControls() {
    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      state.keys[k] = true;
      if (k === "m") {
        state.muted = !state.muted;
      }
      if (k === "w" || k === "s" || k === "i" || k === "k" || k === "arrowup" || k === "arrowdown") {
        playSluiceSound();
      }
      if (k === "e") {
        state.autoEqualize = !state.autoEqualize;
      }
      if (k === "r") {
        resetGame();
      }
      if (k === "enter" && state.levelStatus !== "playing") {
        if (state.levelStatus === "complete" && state.stage === "beginner") {
          state.stage = "monsoon";
        }
        resetGame();
      }
      if (k === "1") {
        state.stage = "beginner";
        resetGame();
      }
      if (k === "2") {
        state.stage = "monsoon";
        resetGame();
      }
      if (k === " ") {
        // Spacebar snaps manometer balance trim to zero out the columns
        state.manometerTrim = -state.pressure.diffAB;
      }
    });
    window.addEventListener("keyup", (e) => {
      state.keys[e.key.toLowerCase()] = false;
    });

    canvas.addEventListener("pointerdown", (e) => {
      const { x: cx, y: cy } = getCanvasCoords(e);

      // Instant restart / next level from Victory or Failure overlays
      if (state.levelStatus !== "playing") {
        if (state.levelStatus === "complete" && state.stage === "beginner") {
          state.stage = "monsoon";
        }
        resetGame();
        return;
      }

      // Click floating/jammed debris log to clear hazard (Phase 12)
      for (const d of state.debris) {
        if (cx >= d.x - 8 && cx <= d.x + d.w + 8 && cy >= d.y - 10 && cy <= d.y + d.h + 10) {
          d.jammed = false;
          d.x = d.tank === 0 ? 90 + Math.random() * 140 : 545 + Math.random() * 110;
          return;
        }
      }

      // Interactive Manometer column balancing (click left P1 or right P2 column)
      if (cx >= 44 && cx <= 232 && cy >= 78 && cy <= 336) {
        if (cx < 138) {
          state.manometerTrim = Math.max(-50, state.manometerTrim - 6);
        } else {
          state.manometerTrim = Math.min(50, state.manometerTrim + 6);
        }
        return;
      }

      // Grab sluice gate lever to drag up/down
      const hit = hitTestGate(cx, cy);
      if (hit) {
        state.draggingGate = hit;
        playSluiceSound();
        applyGateDrag(hit, cy);
      }
    });

    window.addEventListener("pointermove", (e) => {
      const { x: cx, y: cy } = getCanvasCoords(e);
      if (state.draggingGate) {
        applyGateDrag(state.draggingGate, cy);
        canvas.style.cursor = "grabbing";
        return;
      }
      const hit = hitTestGate(cx, cy);
      state.hoverGate = hit;
      canvas.style.cursor = hit ? "grab" : "pointer";
    });

    window.addEventListener("pointerup", () => {
      state.draggingGate = null;
      canvas.style.cursor = state.hoverGate ? "grab" : "pointer";
    });

    // Mouse wheel fine adjustment when hovering a gate lever
    canvas.addEventListener(
      "wheel",
      (e) => {
        const { x: cx, y: cy } = getCanvasCoords(e);
        const hit = hitTestGate(cx, cy);
        if (!hit) return;
        e.preventDefault();
        state.autoEqualize = false;
        const delta = e.deltaY < 0 ? 0.08 : -0.08;
        if (hit === "A") {
          state.targetGateA = Math.max(0, Math.min(1, state.targetGateA + delta));
        } else {
          state.targetGateB = Math.max(0, Math.min(1, state.targetGateB + delta));
        }
      },
      { passive: false }
    );
  }

  // --- Update Loop ---
  function update(dt) {
    state.time += dt;
    state.dt = dt;

    // Manual keyboard adjustment for Gate A (W/S or Up/Down) & Gate B (I/K)
    const crankRate = 0.9;
    if (state.keys["w"] || state.keys["arrowup"]) {
      state.autoEqualize = false;
      state.targetGateA = Math.min(1, state.targetGateA + crankRate * dt);
    }
    if (state.keys["s"] || state.keys["arrowdown"]) {
      state.autoEqualize = false;
      state.targetGateA = Math.max(0, state.targetGateA - crankRate * dt);
    }
    if (state.keys["i"]) {
      state.autoEqualize = false;
      state.targetGateB = Math.min(1, state.targetGateB + crankRate * dt);
    }
    if (state.keys["k"]) {
      state.autoEqualize = false;
      state.targetGateB = Math.max(0, state.targetGateB - crankRate * dt);
    }

    // Fine-tune manometer balance trim (A/D keys) to level P1 and P2 columns
    if (state.keys["a"]) {
      state.manometerTrim = Math.max(-50, state.manometerTrim - 28 * dt);
    }
    if (state.keys["d"]) {
      state.manometerTrim = Math.min(50, state.manometerTrim + 28 * dt);
    }

    // Optional Auto-Equalize mode opens gates proportionally to |ΔP|
    if (state.autoEqualize) {
      state.targetGateA = Math.min(1, Math.abs(state.pressure.diffAB) / 18);
      state.targetGateB = Math.min(1, Math.abs(state.pressure.diffBC) / 18);
    }

    // Smooth mechanical inertia moving actual gate aperture toward target
    // Gate B (lower lever) becomes sluggish when partially submerged
    const inertiaA = 3.2;
    const inertiaB = state.submergeStage >= 3 ? 0.9 : state.submergeStage >= 2 ? 1.7 : 3.2;
    state.gateA += (state.targetGateA - state.gateA) * Math.min(1, inertiaA * dt);
    state.gateB += (state.targetGateB - state.gateB) * Math.min(1, inertiaB * dt);

    // Calm rain intensity in Beginner stage vs heavier, faster surges in Level 2
    const isCalm = state.stage === "beginner";
    state.rainIntensity = isCalm
      ? 0.34 + Math.sin(state.time * 0.25) * 0.08
      : 0.88 + Math.sin(state.time * 0.65) * 0.22;

    // Calculate hydrostatic pressure & bidirectional ΔP between linked tanks
    computePressures();

    // --- Phase 11/16: Tighter Surge Timer & Lower Control Lever Submerging ---
    if (state.levelStatus === "playing") {
      state.submergeTimer -= dt;
      if (state.submergePulse > 0) state.submergePulse = Math.max(0, state.submergePulse - dt);
      if (state.submergeTimer <= 0) {
        state.submergeTimer = isCalm ? 15.0 : 7.5;
        state.submergeStage = Math.min(4, state.submergeStage + 1);
        state.submergePulse = 1.6;
        state.upperLevel = Math.min(1, state.upperLevel + (isCalm ? 0.04 : 0.08));
        state.midLevel = Math.min(1, state.midLevel + (isCalm ? 0.05 : 0.10));
        state.lowerLevel = Math.min(1, state.lowerLevel + (isCalm ? 0.07 : 0.14));
      }

      // Continuously rising inflow pushes tank levels upward faster in Level 2
      const rainInflow = (isCalm ? 0.046 : 0.084) * state.rainIntensity;
      const valleyDrain = 0.018 + state.lowerLevel * 0.024;

      state.upperLevel = Math.max(0.08, Math.min(1, state.upperLevel + (rainInflow - state.pressure.flowA) * dt));
      state.midLevel = Math.max(0.08, Math.min(1, state.midLevel + (state.pressure.flowA * 1.12 - state.pressure.flowB) * dt));
      state.lowerLevel = Math.max(0.08, Math.min(1, state.lowerLevel + (state.pressure.flowB * 1.05 - valleyDrain) * dt));
    }

    // Sync compatibility fields
    state.reservoirLevel = state.upperLevel;
    state.basinLevel = state.lowerLevel;

    // --- Phase 12: Debris Sprite Collisions, Water Boundaries & Hazard Detection ---
    const upperSurfY = 560 - state.upperLevel * 205;
    const midSurfY = 575 - state.midLevel * 145;
    const gateAHitbox = { x: 420, y: 432, w: 92, h: 130 };
    const gateBHitbox = { x: 818, y: 454, w: 92, h: 130 };

    state.jammedA = false;
    state.jammedB = false;

    for (const d of state.debris) {
      const isUpper = d.tank === 0;
      const minX = isUpper ? 24 : 516;
      const maxX = isUpper ? 420 : 818;
      const surfY = isUpper ? upperSurfY : midSurfY;
      const flow = isUpper ? state.pressure.flowA : state.pressure.flowB;

      // Ride water surface boundary with subtle bobbing
      d.y = surfY - d.h * 0.45 + Math.sin(state.time * 3.2 + d.id) * 2.5;

      if (!d.jammed) {
        d.x += (d.vx * 0.45 + flow * 95) * dt;
        // Bounce safely off left tank wall boundary
        if (d.x < minX) {
          d.x = minX;
          d.vx = Math.abs(d.vx);
        }
      }

      // Check AABB collision against respective sluice gate sprite
      const gateBox = isUpper ? gateAHitbox : gateBHitbox;
      if (rectsOverlap(d, gateBox)) {
        d.x = maxX - d.w + 4;
        d.jammed = true;
      }

      if (d.jammed && isUpper) state.jammedA = true;
      if (d.jammed && !isUpper) state.jammedB = true;
    }

    // Aggregate active hazards for HUD warning readout
    state.activeHazards = [];
    if (state.upperLevel >= 0.88) state.activeHazards.push("UPPER OVERFLOW");
    if (state.midLevel >= 0.88) state.activeHazards.push("MID OVERFLOW");
    if (state.lowerLevel >= 0.88) state.activeHazards.push("LOWER OVERFLOW");
    if (state.jammedA) state.activeHazards.push("GATE A JAMMED");
    if (state.jammedB) state.activeHazards.push("GATE B JAMMED");
    if (Math.abs(state.pressure.diffAB) > 45) state.activeHazards.push("HIGH ΔP");

    // --- Phase 18: Lightning Flash, Warning Beeps & Blowout Screen Shake ---
    state.nextLightning -= dt;
    if (state.nextLightning <= 0) {
      state.nextLightning = isCalm ? 18 + Math.random() * 10 : 7 + Math.random() * 8;
      state.lightningAlpha = isCalm ? 0.14 : 0.34;
    }
    if (state.lightningAlpha > 0) state.lightningAlpha = Math.max(0, state.lightningAlpha - dt * 1.4);
    if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);

    if (state.activeHazards.length > 0 && state.levelStatus === "playing") {
      playWarningBeep();
    }
    if (
      state.levelStatus === "playing" &&
      (state.upperLevel >= 0.99 || state.midLevel >= 0.99 || Math.abs(state.pressure.diffAB) > 58) &&
      state.shakeTime <= 0
    ) {
      playBlowoutEffect();
    }

    // Level 1 guided objective progression
    updateLevel1Objective(dt);

    // Advance flowing water particles bidirectionally based on ΔP sign
    for (const p of state.flowParticles) {
      const f = p.channel === 0 ? state.pressure.flowA : state.pressure.flowB;
      const dir = f >= 0 ? 1 : -1;
      const speed = Math.abs(f) * 11;
      p.t += dir * speed * dt;
      if (p.t > 1) p.t -= 1;
      if (p.t < 0) p.t += 1;
    }

    // Drift mist & clouds
    state.mistOffset = (state.mistOffset + 18 * dt) % SCREEN.width;
    for (const cloud of state.clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x - cloud.rx > SCREEN.width + 60) {
        cloud.x = -cloud.rx - 60;
      }
    }

    // Update rain splash ripples
    for (const s of state.splashes) {
      s.phase += s.speed * dt;
    }

    // Move rain streaks
    const windX = -110 * state.rainIntensity;
    for (const drop of state.raindrops) {
      drop.x += windX * dt;
      drop.y += drop.speed * dt;
      if (drop.y > SCREEN.height + 20 || drop.x < -30) {
        drop.x = Math.random() * (SCREEN.width + 160);
        drop.y = -20 - Math.random() * 60;
      }
    }

    // FPS counter
    state.fpsFrames += 1;
    state.fpsTimer += dt;
    if (state.fpsTimer >= 0.5) {
      state.fps = Math.round(state.fpsFrames / state.fpsTimer);
      state.fpsFrames = 0;
      state.fpsTimer = 0;
    }
  }

  // --- Rendering Layers ---
  function drawCloudCluster(cloud) {
    const isBack = cloud.layer === 0;
    const baseColor = isBack ? "rgba(22, 34, 46, 0.72)" : "rgba(15, 25, 34, 0.82)";
    const highlightColor = isBack ? "rgba(88, 118, 140, 0.22)" : "rgba(110, 145, 168, 0.16)";

    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.ellipse(cloud.x, cloud.y, cloud.rx, cloud.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cloud.x - cloud.rx * 0.45, cloud.y + 10, cloud.rx * 0.56, cloud.ry * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cloud.x + cloud.rx * 0.48, cloud.y + 8, cloud.rx * 0.52, cloud.ry * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle monsoon silver-lining ridge
    ctx.fillStyle = highlightColor;
    ctx.beginPath();
    ctx.ellipse(cloud.x - cloud.rx * 0.12, cloud.y - cloud.ry * 0.42, cloud.rx * 0.48, cloud.ry * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function renderMountains() {
    // Far misty ridge
    const farGrad = ctx.createLinearGradient(0, 150, 0, 400);
    farGrad.addColorStop(0, "#243747");
    farGrad.addColorStop(1, "#182633");
    ctx.fillStyle = farGrad;
    ctx.beginPath();
    ctx.moveTo(0, 340);
    ctx.lineTo(130, 200);
    ctx.lineTo(290, 255);
    ctx.lineTo(480, 170);
    ctx.lineTo(660, 240);
    ctx.lineTo(840, 165);
    ctx.lineTo(1030, 235);
    ctx.lineTo(1180, 180);
    ctx.lineTo(1280, 230);
    ctx.lineTo(1280, SCREEN.height);
    ctx.lineTo(0, SCREEN.height);
    ctx.closePath();
    ctx.fill();

    // Mid emerald-slate mountain slopes
    const midGrad = ctx.createLinearGradient(0, 220, 0, 460);
    midGrad.addColorStop(0, "#1f3e3b");
    midGrad.addColorStop(0.6, "#17302e");
    midGrad.addColorStop(1, "#122424");
    ctx.fillStyle = midGrad;
    ctx.beginPath();
    ctx.moveTo(0, 370);
    ctx.quadraticCurveTo(160, 250, 320, 320);
    ctx.quadraticCurveTo(490, 225, 650, 325);
    ctx.quadraticCurveTo(850, 235, 1020, 315);
    ctx.quadraticCurveTo(1160, 255, 1280, 310);
    ctx.lineTo(1280, SCREEN.height);
    ctx.lineTo(0, SCREEN.height);
    ctx.closePath();
    ctx.fill();

    // Atmospheric mist band drifting across valleys
    ctx.fillStyle = "rgba(180, 210, 225, 0.08)";
    for (let i = -1; i <= 1; i++) {
      const mx = (state.mistOffset + i * 640) % (SCREEN.width + 640) - 320;
      ctx.beginPath();
      ctx.ellipse(mx + 320, 325, 360, 34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderPaddyFields() {
    // Rolling terraced hills behind downstream basin (right side) & upper banks (left side)
    const rightTerraces = [
      { y: 345, h: 42, color: "#2d5a34", rim: "#488547" },
      { y: 382, h: 46, color: "#26502d", rim: "#3f7a40" },
      { y: 422, h: 52, color: "#1f4426", rim: "#356a38" },
      { y: 468, h: 64, color: "#193820", rim: "#2d5931" },
    ];

    for (let i = 0; i < rightTerraces.length; i++) {
      const t = rightTerraces[i];
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(690, t.y + 18);
      ctx.bezierCurveTo(840, t.y - 12, 1080, t.y + 16, 1280, t.y - 6);
      ctx.lineTo(1280, t.y + t.h + 40);
      ctx.lineTo(690, t.y + t.h + 40);
      ctx.closePath();
      ctx.fill();

      // Mud bund / wet paddy rim highlight
      ctx.strokeStyle = t.rim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(690, t.y + 18);
      ctx.bezierCurveTo(840, t.y - 12, 1080, t.y + 16, 1280, t.y - 6);
      ctx.stroke();

      // Subtle shimmering water strips inside paddy terraces
      ctx.strokeStyle = "rgba(150, 215, 225, 0.2)";
      ctx.lineWidth = 2;
      for (let r = 0; r < 3; r++) {
        const sy = t.y + 14 + r * 9;
        ctx.beginPath();
        ctx.moveTo(740 + i * 24 + r * 40, sy);
        ctx.lineTo(910 + i * 18 + r * 55, sy - 3);
        ctx.stroke();
      }
    }

    // Left hillside paddy terraces peeking above the reservoir
    const leftTerraces = [
      { y: 315, h: 36, color: "#285130", rim: "#427a43" },
      { y: 348, h: 42, color: "#214629", rim: "#366839" },
    ];
    for (const t of leftTerraces) {
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(0, t.y - 4);
      ctx.bezierCurveTo(180, t.y + 14, 410, t.y - 10, 610, t.y + 12);
      ctx.lineTo(610, t.y + t.h + 25);
      ctx.lineTo(0, t.y + t.h + 25);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = t.rim;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, t.y - 4);
      ctx.bezierCurveTo(180, t.y + 14, 410, t.y - 10, 610, t.y + 12);
      ctx.stroke();
    }
  }

  function renderPalmTree(x, baseY, height, swayPhase) {
    const sway = Math.sin(state.time * 1.9 + swayPhase) * 6 * state.rainIntensity;
    const topX = x + sway;
    const topY = baseY - height;

    ctx.save();
    // Curved trunk
    ctx.strokeStyle = "#16201c";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(x + sway * 0.4 - 6, baseY - height * 0.55, topX, topY);
    ctx.stroke();

    // Fronds blowing slightly with monsoon wind
    const angles = [-2.5, -2.0, -1.4, -0.7, -0.25, 0.2];
    ctx.strokeStyle = "#1c3326";
    ctx.lineWidth = 4;
    for (const a of angles) {
      const fx = topX + Math.cos(a) * 32 - 6 * state.rainIntensity;
      const fy = topY + Math.sin(a) * 20 + 6;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(
        topX + Math.cos(a) * 18,
        topY + Math.sin(a) * 12 - 6,
        fx,
        fy
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderMonsoonScenery() {
    // Distant hillside huts near the downstream terrace
    const huts = [
      { x: 960, y: 368, w: 34, h: 18 },
      { x: 1010, y: 374, w: 28, h: 15 },
      { x: 1125, y: 356, w: 36, h: 19 },
    ];
    for (const hut of huts) {
      ctx.fillStyle = "#263136";
      ctx.fillRect(hut.x, hut.y, hut.w, hut.h);
      // Sloped terracotta-dark roof
      ctx.fillStyle = "#4d2f28";
      ctx.beginPath();
      ctx.moveTo(hut.x - 5, hut.y + 2);
      ctx.lineTo(hut.x + hut.w / 2, hut.y - 12);
      ctx.lineTo(hut.x + hut.w + 5, hut.y + 2);
      ctx.closePath();
      ctx.fill();
      // Warm lantern window glow
      ctx.fillStyle = "rgba(255, 205, 105, 0.8)";
      ctx.fillRect(hut.x + hut.w * 0.42, hut.y + 6, 5, 5);
    }

    // Swaying monsoon palm silhouettes
    renderPalmTree(820, 386, 68, 0.2);
    renderPalmTree(855, 390, 54, 1.4);
    renderPalmTree(1185, 368, 72, 2.3);
    renderPalmTree(1225, 372, 58, 3.1);
    renderPalmTree(95, 344, 64, 0.9);
    renderPalmTree(135, 348, 50, 2.1);
  }

  function renderSky() {
    const isCalm = state.stage === "beginner";
    const grad = ctx.createLinearGradient(0, 0, 0, SCREEN.height);
    if (isCalm) {
      grad.addColorStop(0, "#1c3140");
      grad.addColorStop(0.35, "#2f5364");
      grad.addColorStop(0.65, "#365f62");
      grad.addColorStop(1, "#14222b");
    } else {
      grad.addColorStop(0, "#101b26");
      grad.addColorStop(0.32, "#1f3344");
      grad.addColorStop(0.62, "#243b46");
      grad.addColorStop(1, "#0f1821");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);

    // Back storm clouds
    for (const cloud of state.clouds) {
      if (cloud.layer === 0) drawCloudCluster(cloud);
    }

    renderMountains();

    // Front lower storm clouds drifting across peaks
    for (const cloud of state.clouds) {
      if (cloud.layer === 1) drawCloudCluster(cloud);
    }

    renderPaddyFields();
    renderMonsoonScenery();
  }

  function renderRain() {
    ctx.save();
    ctx.lineWidth = 1.4;
    for (const drop of state.raindrops) {
      ctx.strokeStyle = `rgba(170, 210, 235, ${drop.alpha})`;
      ctx.beginPath();
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.len * 0.22, drop.y + drop.len);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderWaterBody(x, width, surfaceY, bottomY, colorTop, colorBottom, waveAmp, waveSpeed) {
    const grad = ctx.createLinearGradient(0, surfaceY, 0, bottomY);
    grad.addColorStop(0, colorTop);
    grad.addColorStop(1, colorBottom);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, bottomY);
    ctx.lineTo(x, surfaceY);

    const step = 20;
    for (let px = x; px <= x + width; px += step) {
      const wave =
        Math.sin(px * 0.025 + state.time * waveSpeed) * waveAmp +
        Math.cos(px * 0.04 - state.time * (waveSpeed * 0.7)) * (waveAmp * 0.45);
      ctx.lineTo(px, surfaceY + wave);
    }

    ctx.lineTo(x + width, bottomY);
    ctx.closePath();
    ctx.fill();

    // Subtle crest highlight
    ctx.strokeStyle = "rgba(186, 232, 255, 0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let px = x; px <= x + width; px += step) {
      const wave =
        Math.sin(px * 0.025 + state.time * waveSpeed) * waveAmp +
        Math.cos(px * 0.04 - state.time * (waveSpeed * 0.7)) * (waveAmp * 0.45);
      if (px === x) ctx.moveTo(px, surfaceY + wave);
      else ctx.lineTo(px, surfaceY + wave);
    }
    ctx.stroke();
  }

  function drawTiledSprite(sprite, x, y, width, height) {
    const sw = sprite.width;
    const sh = sprite.height;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();
    for (let ty = y; ty < y + height; ty += sh) {
      for (let tx = x; tx < x + width; tx += sw) {
        ctx.drawImage(sprite, tx, ty);
      }
    }
    ctx.restore();
  }

  function renderWaterRipples(upperSurfaceY, midSurfaceY, lowerSurfaceY) {
    ctx.save();
    for (const s of state.splashes) {
      const p = (s.phase % (Math.PI * 2)) / (Math.PI * 2);
      const alpha = (1 - p) * 0.42;
      if (alpha <= 0.02) continue;

      let sy = null;
      if (s.x > 26 && s.x < 414) sy = upperSurfaceY;
      else if (s.x > 518 && s.x < 812) sy = midSurfaceY;
      else if (s.x > 916 && s.x < 1254) sy = lowerSurfaceY;
      if (sy === null) continue;

      ctx.strokeStyle = `rgba(210, 242, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(s.x, sy + 2, s.radius * (0.4 + p * 1.6), 2.2 * (0.4 + p * 0.9), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderChannelFlow(startX, y, length, gateOpen, channelIndex) {
    if (gateOpen <= 0.04) return;
    ctx.save();
    // Moving stream base inside channel
    const streamGrad = ctx.createLinearGradient(startX, y, startX + length, y);
    streamGrad.addColorStop(0, "rgba(120, 218, 250, 0.85)");
    streamGrad.addColorStop(0.5, "rgba(58, 165, 208, 0.9)");
    streamGrad.addColorStop(1, "rgba(102, 208, 242, 0.82)");
    ctx.fillStyle = streamGrad;
    ctx.fillRect(startX, y + 6, length, 10 + gateOpen * 3);

    // Animated foam streak lines
    ctx.strokeStyle = "rgba(230, 248, 255, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -state.time * (55 + gateOpen * 90);
    ctx.beginPath();
    ctx.moveTo(startX, y + 10);
    ctx.lineTo(startX + length, y + 10);
    ctx.stroke();
    ctx.setLineDash([]);

    // Individual flowing water droplets/bubbles
    ctx.fillStyle = "rgba(230, 250, 255, 0.82)";
    for (const p of state.flowParticles) {
      if (p.channel !== channelIndex) continue;
      const px = startX + p.t * length;
      const py = y + 11 + p.offsetY * 0.35;
      ctx.beginPath();
      ctx.arc(px, py, p.size * (0.6 + gateOpen * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderWater() {
    // Upper Reservoir Tank (left)
    const upperDepth = 205;
    const upperSurfaceY = 560 - state.upperLevel * upperDepth;
    renderWaterBody(
      20,
      400,
      upperSurfaceY,
      560,
      "rgba(42, 134, 178, 0.88)",
      "rgba(16, 62, 92, 0.96)",
      4.5,
      2.8
    );

    // Mid Terrace Tank (center)
    const midSurfaceY = 575 - state.midLevel * 145;
    renderWaterBody(
      512,
      306,
      midSurfaceY,
      575,
      "rgba(48, 148, 188, 0.86)",
      "rgba(18, 68, 96, 0.95)",
      3.5,
      3.3
    );

    // Lower Valley Tank (right)
    const lowerSurfaceY = 590 - state.lowerLevel * 125;
    renderWaterBody(
      910,
      350,
      lowerSurfaceY,
      590,
      "rgba(56, 158, 196, 0.84)",
      "rgba(20, 72, 100, 0.95)",
      2.8,
      3.6
    );

    // Rain splash ripples on all three animated water surfaces
    renderWaterRipples(upperSurfaceY, midSurfaceY, lowerSurfaceY);

    // Floating debris log sprites (Phase 12)
    renderDebris();

    // Vertical sight-glass water level indicators for each tank (Phase 10)
    renderTankLevelGauge(34, 368, 178, state.upperLevel, "LVL");
    renderTankLevelGauge(526, 434, 128, state.midLevel, "LVL");
    renderTankLevelGauge(924, 466, 110, state.lowerLevel, "LVL");
  }

  function renderDebris() {
    ctx.save();
    for (const d of state.debris) {
      // Wooden log body
      ctx.fillStyle = d.jammed ? "#6e3424" : "#5c3d28";
      ctx.strokeStyle = d.jammed ? "#ff6b57" : "#2e1c11";
      ctx.lineWidth = d.jammed ? 2 : 1.2;
      ctx.beginPath();
      ctx.roundRect(d.x, d.y, d.w, d.h, 5);
      ctx.fill();
      ctx.stroke();

      // Bark grain stripe
      ctx.strokeStyle = "rgba(255, 220, 180, 0.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(d.x + 6, d.y + 4);
      ctx.lineTo(d.x + d.w - 6, d.y + 4);
      ctx.stroke();

      if (d.jammed && Math.sin(state.time * 10) > -0.2) {
        ctx.fillStyle = "#ff6b57";
        ctx.font = "700 10px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("JAMMED! (CLICK)", d.x + d.w / 2 - 12, d.y - 6);
      }
    }
    ctx.restore();
  }

  function renderTankLevelGauge(x, topY, height, level, label) {
    const w = 14;
    const pct = Math.round(level * 100);
    const isDanger = level >= 0.88;
    const isWarn = !isDanger && level >= 0.72;
    const fillColor = isDanger ? "#e05a47" : isWarn ? "#e6b84c" : "#4cd98e";
    const fillH = Math.max(2, Math.min(1, level) * (height - 4));

    ctx.save();
    // Sight-glass backing
    ctx.fillStyle = "rgba(10, 16, 22, 0.8)";
    ctx.strokeStyle = isDanger ? "#e05a47" : "rgba(196, 164, 98, 0.65)";
    ctx.lineWidth = isDanger ? 2 : 1.4;
    ctx.beginPath();
    ctx.roundRect(x, topY, w, height, 4);
    ctx.fill();
    ctx.stroke();

    // Live water fill inside gauge
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.roundRect(x + 2, topY + height - 2 - fillH, w - 4, fillH, 2);
    ctx.fill();

    // Warning & danger tick lines
    const dangerY = topY + height * 0.12;
    const warnY = topY + height * 0.28;
    ctx.strokeStyle = "rgba(224, 90, 71, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 2, dangerY);
    ctx.lineTo(x + w + 2, dangerY);
    ctx.stroke();
    ctx.strokeStyle = "rgba(230, 184, 76, 0.75)";
    ctx.beginPath();
    ctx.moveTo(x - 2, warnY);
    ctx.lineTo(x + w + 2, warnY);
    ctx.stroke();

    // Percentage tag
    ctx.fillStyle = isDanger ? "#ff8270" : "#e6eef5";
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`${pct}%`, x + w + 6, topY + height - fillH + 4);

    // Subtle label & pulsing overflow warning
    ctx.fillStyle = "rgba(230, 210, 158, 0.85)";
    ctx.font = "600 9px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, x + w / 2, topY - 5);

    if (isDanger && Math.sin(state.time * 10) > 0) {
      ctx.fillStyle = "#e05a47";
      ctx.font = "700 10px 'Segoe UI', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("OVERFLOW!", x + w + 6, topY + 10);
    }
    ctx.restore();
  }

  function renderSluiceGateSprite(x, frameY, liftFraction) {
    const frameW = 92;
    const frameH = 130;
    const plateW = 64;
    const plateH = 86;
    const plateX = x + (frameW - plateW) / 2;
    const plateY = frameY + frameH - plateH - liftFraction * 52;

    // Dark tunnel backing behind shutter
    ctx.fillStyle = "#121b23";
    ctx.fillRect(x + 12, frameY + 14, frameW - 24, frameH - 18);

    // Animated flowing water jet beneath lifted gate
    if (liftFraction > 0.06) {
      const flowH = liftFraction * 44;
      const flowGrad = ctx.createLinearGradient(0, frameY + frameH - flowH, 0, frameY + frameH);
      flowGrad.addColorStop(0, "rgba(110, 210, 245, 0.9)");
      flowGrad.addColorStop(1, "rgba(38, 130, 178, 0.7)");
      ctx.fillStyle = flowGrad;
      ctx.fillRect(plateX, frameY + frameH - flowH, plateW, flowH);
    }

    // Screw rod connecting top beam to plate
    ctx.fillStyle = "#9da8b0";
    ctx.fillRect(x + frameW / 2 - 3, frameY - 22, 6, plateY - (frameY - 22) + 8);

    // Sprite: Sluice shutter plate
    ctx.drawImage(state.sprites.sluicePlate, plateX, plateY, plateW, plateH);

    // Sprite: Brass-trimmed sluice frame housing
    ctx.drawImage(state.sprites.sluiceFrame, x, frameY, frameW, frameH);

    // Handwheel crank atop frame
    ctx.save();
    ctx.translate(x + frameW / 2, frameY - 24);
    ctx.strokeStyle = "#c4a462";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(12, 0);
    ctx.moveTo(0, -12);
    ctx.lineTo(0, 12);
    ctx.stroke();
    ctx.restore();
  }

  function renderTerrainAndDam() {
    // 1. Stone Terrace Platforms & Retaining Walls (sprite-tiled)
    // Left bank wall
    drawTiledSprite(state.sprites.stoneBlock, 0, 340, 20, 250);
    // Upper-to-Mid Dam Pier (Gate A)
    drawTiledSprite(state.sprites.stoneBlock, 420, 315, 92, 275);
    // Mid-to-Lower Dam Pier (Gate B)
    drawTiledSprite(state.sprites.stoneBlock, 818, 375, 92, 215);
    // Right valley embankment
    drawTiledSprite(state.sprites.stoneBlock, 1260, 420, 20, 170);

    // Tank bed floors (terraced steps)
    drawTiledSprite(state.sprites.stoneBlock, 0, 560, 420, 32);
    drawTiledSprite(state.sprites.stoneBlock, 512, 575, 306, 28);
    drawTiledSprite(state.sprites.stoneBlock, 910, 590, 370, 28);

    // 2. Lush Grass Caps on top of terrace platforms
    drawTiledSprite(state.sprites.grassCap, 0, 330, 28, 16);
    drawTiledSprite(state.sprites.grassCap, 414, 304, 104, 16);
    drawTiledSprite(state.sprites.grassCap, 812, 364, 104, 16);
    drawTiledSprite(state.sprites.grassCap, 1252, 410, 28, 16);

    // 3. Linked Water Channel Connectors (aqueduct sprites) + animated flow
    drawTiledSprite(state.sprites.channelSegment, 420, 536, 92, 24);
    drawTiledSprite(state.sprites.channelSegment, 818, 558, 92, 24);
    renderChannelFlow(420, 536, 92, state.gateA, 0);
    renderChannelFlow(818, 558, 92, state.gateB, 1);

    // Level 2 split-lane divider inside Channel B (dual parallel outflow lanes)
    if (state.stage === "monsoon") {
      ctx.fillStyle = "#5f6b75";
      ctx.fillRect(818, 568, 92, 4);
      renderChannelFlow(818, 548, 92, state.gateB * 0.85, 1);
    }

    // Sprite-based Sluice Gates driven by live simulation apertures
    renderSluiceGateSprite(420, 432, state.gateA);
    renderSluiceGateSprite(818, 454, state.gateB);

    // Visual rising floodwater submerging the lower control lever (Gate B)
    if (state.submergeStage > 0) {
      const subH = 26 * state.submergeStage;
      const subTop = 584 - subH;
      const subGrad = ctx.createLinearGradient(0, subTop, 0, 584);
      subGrad.addColorStop(0, "rgba(52, 162, 204, 0.58)");
      subGrad.addColorStop(1, "rgba(18, 72, 102, 0.86)");
      ctx.save();
      ctx.fillStyle = subGrad;
      ctx.fillRect(812, subTop, 104, subH);
      ctx.strokeStyle = "rgba(195, 240, 255, 0.7)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(812, subTop);
      ctx.lineTo(916, subTop);
      ctx.stroke();

      if (state.submergeStage >= 2) {
        ctx.fillStyle = "#ff8270";
        ctx.font = "700 10px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          state.submergeStage >= 3 ? "LEVER SUBMERGED" : "FLOODING LEVER",
          864,
          subTop - 6
        );
      }
      ctx.restore();
    }

    // 5. Lower bedrock foundation
    const groundGrad = ctx.createLinearGradient(0, LAYOUT.groundY, 0, SCREEN.height);
    groundGrad.addColorStop(0, "#272c31");
    groundGrad.addColorStop(1, "#131619");
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, LAYOUT.groundY, SCREEN.width, SCREEN.height - LAYOUT.groundY);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, LAYOUT.groundY);
    ctx.lineTo(SCREEN.width, LAYOUT.groundY);
    ctx.stroke();
  }

  function renderManometerFrame() {
    const x = 44;
    const y = 78;
    const w = 188;
    const h = 258;

    // Effective pressure difference ΔP shown in the U-tube manometer (including player trim)
    const diffAB = state.pressure.diffAB + state.manometerTrim;
    const deltaNorm = Math.max(-1, Math.min(1, diffAB / 60)); // normalized -60..60 kPa
    const baseMidY = y + 132;
    const maxShift = 58;

    // Opposite displacement of the two water columns
    const leftTop = baseMidY + deltaNorm * maxShift;
    const rightTop = baseMidY - deltaNorm * maxShift;
    const kPa = Math.round(diffAB);
    const absNorm = Math.min(1, Math.abs(diffAB) / 60);
    state.columnsBalanced = Math.abs(leftTop - rightTop) <= 6;
    const isCritical = absNorm > 0.72;
    const isWarning = !isCritical && absNorm > 0.45;
    const statusLabel = state.columnsBalanced
      ? "BALANCED"
      : isCritical
      ? "HIGH ΔP"
      : isWarning
      ? "RISING"
      : "NEAR EQ";
    const statusColor = state.columnsBalanced
      ? "#4cd98e"
      : isCritical
      ? "#e05a47"
      : isWarning
      ? "#e6b84c"
      : "#6cc9e8";

    ctx.save();
    // Brass-framed instrument housing
    const panelGrad = ctx.createLinearGradient(x, y, x, y + h);
    panelGrad.addColorStop(0, "rgba(22, 31, 40, 0.94)");
    panelGrad.addColorStop(1, "rgba(13, 19, 25, 0.96)");
    ctx.fillStyle = panelGrad;
    ctx.strokeStyle = "#c4a462";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();

    // Corner rivets
    ctx.fillStyle = "#e0c27d";
    const rivets = [
      [x + 12, y + 12],
      [x + w - 12, y + 12],
      [x + 12, y + h - 12],
      [x + w - 12, y + h - 12],
    ];
    for (const [rx, ry] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Header title
    ctx.fillStyle = "#e6d29e";
    ctx.font = "700 12px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("U-TUBE MANOMETER", x + w / 2, y + 24);

    const leftX = x + 54;
    const rightX = x + 120;
    const bendY = y + 202;
    const bendR = (rightX - leftX) / 2;
    const tubeTop = y + 52;

    // Color-coded pressure zone strip beside right column
    const zoneX = rightX + 18;
    const zoneTop = tubeTop + 4;
    const zoneH = bendY - zoneTop - 8;
    ctx.fillStyle = "rgba(224, 90, 71, 0.8)"; // Critical
    ctx.fillRect(zoneX, zoneTop, 6, zoneH * 0.28);
    ctx.fillStyle = "rgba(230, 184, 76, 0.8)"; // Warning
    ctx.fillRect(zoneX, zoneTop + zoneH * 0.28, 6, zoneH * 0.22);
    ctx.fillStyle = "rgba(76, 217, 142, 0.8)"; // Safe
    ctx.fillRect(zoneX, zoneTop + zoneH * 0.5, 6, zoneH * 0.5);

    // Outer glass U-tube channel
    ctx.strokeStyle = "rgba(195, 228, 245, 0.24)";
    ctx.lineWidth = 22;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(leftX, tubeTop);
    ctx.lineTo(leftX, bendY);
    ctx.arc(leftX + bendR, bendY, bendR, Math.PI, 0, true);
    ctx.lineTo(rightX, tubeTop);
    ctx.stroke();

    // Two visible animated water columns (continuous U-bend fluid)
    const fluidGrad = ctx.createLinearGradient(0, tubeTop, 0, bendY + bendR);
    fluidGrad.addColorStop(0, isCritical ? "#ff7a66" : isWarning ? "#f5cf6e" : "#56d2f5");
    fluidGrad.addColorStop(1, isCritical ? "#b33829" : isWarning ? "#b88725" : "#1c6f9c");
    ctx.strokeStyle = fluidGrad;
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(leftX, leftTop);
    ctx.lineTo(leftX, bendY);
    ctx.arc(leftX + bendR, bendY, bendR, Math.PI, 0, true);
    ctx.lineTo(rightX, rightTop);
    ctx.stroke();

    // Bright meniscus caps on both columns
    ctx.fillStyle = "rgba(230, 248, 255, 0.9)";
    ctx.beginPath();
    ctx.ellipse(leftX, leftTop, 6.5, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(rightX, rightTop, 6.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glass specular highlight stripes
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(leftX - 5, tubeTop + 4);
    ctx.lineTo(leftX - 5, bendY - 6);
    ctx.moveTo(rightX - 5, tubeTop + 4);
    ctx.lineTo(rightX - 5, bendY - 6);
    ctx.stroke();

    // Brass tube caps (open vent & intake collar)
    ctx.fillStyle = "#c4a462";
    ctx.fillRect(leftX - 13, tubeTop - 8, 26, 7);
    ctx.fillRect(rightX - 13, tubeTop - 8, 26, 7);

    // Column labels
    ctx.fillStyle = "rgba(210, 226, 240, 0.65)";
    ctx.font = "600 9px 'Segoe UI', sans-serif";
    ctx.fillText("P₁", leftX, tubeTop - 13);
    ctx.fillText("P₂", rightX, tubeTop - 13);

    // Scale tick marks beside left column
    ctx.strokeStyle = "rgba(230, 210, 158, 0.48)";
    ctx.lineWidth = 1.2;
    for (let i = 0; i <= 6; i++) {
      const ty = tubeTop + 8 + i * 22;
      ctx.beginPath();
      ctx.moveTo(leftX - 21, ty);
      ctx.lineTo(leftX - 14, ty);
      ctx.stroke();
    }

    // Δh dashed comparison lines between the two water columns
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftX + 8, leftTop);
    ctx.lineTo(rightX - 8, leftTop);
    ctx.moveTo(leftX + 8, rightTop);
    ctx.lineTo(rightX - 8, rightTop);
    ctx.stroke();
    ctx.restore();

    // Pointer arrow on right column zone strip
    ctx.fillStyle = statusColor;
    ctx.beginPath();
    ctx.moveTo(zoneX + 8, rightTop);
    ctx.lineTo(zoneX + 16, rightTop - 5);
    ctx.lineTo(zoneX + 16, rightTop + 5);
    ctx.closePath();
    ctx.fill();

    // Digital pressure readout footer
    ctx.fillStyle = "rgba(8, 13, 18, 0.72)";
    ctx.fillRect(x + 18, y + h - 38, w - 36, 26);
    ctx.strokeStyle = "rgba(196, 164, 98, 0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 18, y + h - 38, w - 36, 26);

    ctx.fillStyle = statusColor;
    ctx.font = "700 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`● ${statusLabel}`, x + 26, y + h - 21);

    ctx.fillStyle = "#e6eef5";
    ctx.textAlign = "right";
    ctx.fillText(`ΔP ${kPa} kPa`, x + w - 26, y + h - 21);

    ctx.restore();
  }

  function renderPressureBadges() {
    const badges = [
      {
        x: 466,
        y: 282,
        label: "ΔP A-B",
        value: `${state.pressure.diffAB.toFixed(1)} kPa`,
        eq: state.equalizedAB,
      },
      {
        x: 864,
        y: 342,
        label: "ΔP B-C",
        value: `${state.pressure.diffBC.toFixed(1)} kPa`,
        eq: state.equalizedBC,
      },
    ];
    ctx.save();
    for (const b of badges) {
      ctx.fillStyle = "rgba(13, 20, 27, 0.88)";
      ctx.strokeStyle = b.eq ? "#4cd98e" : "rgba(196, 164, 98, 0.72)";
      ctx.lineWidth = b.eq ? 2 : 1.5;
      ctx.beginPath();
      ctx.roundRect(b.x - 52, b.y - 16, 104, 34, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.eq ? "#4cd98e" : "#e6d29e";
      ctx.font = "700 9px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(b.eq ? "✓ EQUALIZED" : b.label, b.x, b.y - 3);

      ctx.fillStyle = "#e6eef5";
      ctx.font = "700 10px 'Segoe UI', sans-serif";
      ctx.fillText(b.value, b.x, b.y + 11);
    }
    ctx.restore();
  }

  function renderTelemetryHUD() {
    const x = SCREEN.width - 238;
    const y = 92;
    const w = 218;
    const h = 112;
    const pctHold = Math.round((state.holdProgress / state.holdTarget) * 100);
    const stageNum = state.stage === "beginner" ? "1/2" : "2/2";

    ctx.save();
    ctx.fillStyle = "rgba(12, 19, 26, 0.88)";
    ctx.strokeStyle = state.activeHazards.length > 0 ? "#ff6b57" : "rgba(196, 164, 98, 0.65)";
    ctx.lineWidth = state.activeHazards.length > 0 ? 2 : 1.4;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#e6d29e";
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`TELEMETRY  •  STAGE ${stageNum}`, x + 12, y + 18);

    ctx.textAlign = "right";
    ctx.fillStyle = state.holdProgress > 0 ? "#4cd98e" : "rgba(210, 226, 240, 0.72)";
    ctx.fillText(`${pctHold}%`, x + w - 12, y + 18);

    // Compact tank pressure & water level rows
    const rows = [
      { label: "UPR", lvl: state.upperLevel, kpa: Math.round(state.pressure.upper) },
      { label: "MID", lvl: state.midLevel, kpa: Math.round(state.pressure.mid) },
      { label: "LWR", lvl: state.lowerLevel, kpa: Math.round(state.pressure.lower) },
    ];
    rows.forEach((r, idx) => {
      const ry = y + 38 + idx * 21;
      const danger = r.lvl >= 0.88;
      const warn = !danger && r.lvl >= 0.72;
      ctx.fillStyle = "rgba(210, 226, 240, 0.82)";
      ctx.font = "600 10px 'Segoe UI', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(r.label, x + 12, ry);

      // Mini water level bar
      const bx = x + 46;
      const bw = 78;
      ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
      ctx.fillRect(bx, ry - 8, bw, 9);
      ctx.fillStyle = danger ? "#e05a47" : warn ? "#e6b84c" : "#4cd98e";
      ctx.fillRect(bx, ry - 8, bw * Math.min(1, r.lvl), 9);

      // Pressure & level readout
      ctx.fillStyle = danger ? "#ff8270" : "#e6eef5";
      ctx.textAlign = "right";
      ctx.fillText(`${Math.round(r.lvl * 100)}% • ${r.kpa}kPa`, x + w - 12, ry);
    });

    // Warning summary line
    ctx.textAlign = "left";
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    if (state.activeHazards.length > 0) {
      ctx.fillStyle = "#ff6b57";
      ctx.fillText(`⚠ ${state.activeHazards.length} WARNING(S) ACTIVE`, x + 12, y + h - 10);
    } else {
      ctx.fillStyle = "#4cd98e";
      ctx.fillText("● ALL SYSTEMS NOMINAL", x + 12, y + h - 10);
    }
    ctx.restore();
  }

  function renderHUD() {
    ctx.save();
    // Top bar
    ctx.fillStyle = "rgba(10, 16, 22, 0.6)";
    ctx.fillRect(0, 0, SCREEN.width, 48);
    ctx.strokeStyle = "rgba(196, 164, 98, 0.25)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 48);
    ctx.lineTo(SCREEN.width, 48);
    ctx.stroke();

    ctx.fillStyle = "#e6d29e";
    ctx.font = "700 18px 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("MONSOON MANOMETER", 24, 30);

    ctx.fillStyle = "rgba(210, 226, 240, 0.78)";
    ctx.font = "500 13px 'Segoe UI', sans-serif";
    ctx.textAlign = "right";
    const stageName = state.stage === "beginner" ? "LEVEL 1 (BEGINNER)" : "LEVEL 2 (ADVANCED)";
    const muteTag = state.muted ? "MUTED" : "SFX ON";
    ctx.fillText(
      `Monsoon Manometer  •  ${stageName}  •  M: ${muteTag}  •  ${state.fps} FPS`,
      SCREEN.width - 24,
      29
    );

    renderTelemetryHUD();

    // Dual Pressure Target Tracker pill in Level 2 (tighter ±9 kPa tolerance)
    if (state.stage === "monsoon" && state.levelStatus === "playing") {
      const abOk = Math.abs(state.pressure.diffAB) <= 9;
      const bcOk = Math.abs(state.pressure.diffBC) <= 9;
      ctx.fillStyle = "rgba(13, 22, 30, 0.88)";
      ctx.strokeStyle = abOk && bcOk ? "#4cd98e" : "rgba(196, 164, 98, 0.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(260, 90, 214, 22, 6);
      ctx.fill();
      ctx.stroke();

      ctx.font = "700 10px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = abOk ? "#4cd98e" : "#e6b84c";
      ctx.fillText(`ΔP A-B: ${abOk ? "✓" : "…"}`, 314, 105);
      ctx.fillStyle = bcOk ? "#4cd98e" : "#e6b84c";
      ctx.fillText(`ΔP B-C: ${bcOk ? "✓" : "…"}`, 418, 105);
    }

    // Guided instruction banner (bottom-left above controls)
    if (state.guideText && state.levelStatus === "playing") {
      const gx = 28;
      const gy = 58;
      ctx.fillStyle = "rgba(13, 22, 30, 0.88)";
      ctx.strokeStyle = "rgba(76, 217, 142, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(gx, gy, 446, 28, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#e6f5ed";
      ctx.font = "600 12px 'Segoe UI', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(state.guideText, gx + 12, gy + 18);
    }

    // Objective progress bar (top-left under guide banner)
    if (state.levelStatus === "playing") {
      const pct = state.holdProgress / state.holdTarget;
      ctx.fillStyle = "rgba(10, 16, 22, 0.78)";
      ctx.fillRect(28, 92, 220, 8);
      ctx.fillStyle = "#4cd98e";
      ctx.fillRect(28, 92, 220 * pct, 8);
      ctx.strokeStyle = "rgba(196, 164, 98, 0.45)";
      ctx.lineWidth = 1;
      ctx.strokeRect(28, 92, 220, 8);
    }

    // Level 1 Complete overlay
    if (state.levelStatus === "complete") {
      ctx.fillStyle = "rgba(8, 13, 18, 0.72)";
      ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);

      ctx.fillStyle = "rgba(18, 28, 38, 0.96)";
      ctx.strokeStyle = "#4cd98e";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(SCREEN.width / 2 - 210, SCREEN.height / 2 - 90, 420, 180, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#4cd98e";
      ctx.font = "700 28px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        state.stage === "monsoon" ? "LEVEL 2 COMPLETE!" : "LEVEL 1 COMPLETE!",
        SCREEN.width / 2,
        SCREEN.height / 2 - 28
      );

      ctx.fillStyle = "#e6eef5";
      ctx.font = "500 15px 'Segoe UI', sans-serif";
      ctx.fillText(
        "Pressure equalized & manometer balanced successfully.",
        SCREEN.width / 2,
        SCREEN.height / 2 + 12
      );

      ctx.fillStyle = "#e6d29e";
      ctx.font = "600 13px 'Segoe UI', sans-serif";
      ctx.fillText(
        state.stage === "beginner"
          ? "Click or press Enter for Level 2  •  R to Replay"
          : "Click anywhere or press R to replay",
        SCREEN.width / 2,
        SCREEN.height / 2 + 54
      );
    }

    // Failure overlay (Pressure Blowout / Overflow)
    if (state.levelStatus === "failed") {
      ctx.fillStyle = "rgba(18, 8, 8, 0.78)";
      ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);

      ctx.fillStyle = "rgba(32, 16, 16, 0.96)";
      ctx.strokeStyle = "#e05a47";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(SCREEN.width / 2 - 220, SCREEN.height / 2 - 92, 440, 184, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#ff6b57";
      ctx.font = "700 28px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        state.failReason === "BLOWOUT" ? "PRESSURE BLOWOUT!" : "RESERVOIR OVERFLOW!",
        SCREEN.width / 2,
        SCREEN.height / 2 - 28
      );

      ctx.fillStyle = "#f2dfdf";
      ctx.font = "500 14px 'Segoe UI', sans-serif";
      ctx.fillText(
        state.failReason === "BLOWOUT"
          ? "Extreme pressure differential ruptured the sluice seal."
          : "Water breached the maximum tank capacity.",
        SCREEN.width / 2,
        SCREEN.height / 2 + 12
      );

      ctx.fillStyle = "#e6d29e";
      ctx.font = "600 13px 'Segoe UI', sans-serif";
      ctx.fillText("Click anywhere or press R to retry instantly", SCREEN.width / 2, SCREEN.height / 2 + 54);
    }

    // Compact hazard status badge (top-right under header)
    if (state.activeHazards.length > 0) {
      const msg = `⚠ ${state.activeHazards[0]}`;
      ctx.fillStyle = "rgba(115, 28, 22, 0.9)";
      ctx.strokeStyle = "#ff6b57";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(SCREEN.width - 210, 58, 190, 26, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffd2cb";
      ctx.font = "700 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(msg, SCREEN.width - 115, 75);
    }

    // Top-center 10-second submerge countdown badge
    const urgent = state.submergeTimer <= 3.0 || state.submergePulse > 0;
    ctx.fillStyle = urgent ? "rgba(110, 28, 22, 0.9)" : "rgba(18, 28, 38, 0.85)";
    ctx.strokeStyle = urgent ? "#ff6b57" : "rgba(196, 164, 98, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(SCREEN.width / 2 - 118, 9, 236, 30, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = urgent ? "#ffd2cb" : "#e6d29e";
    ctx.font = "700 12px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      `SURGE IN ${state.submergeTimer.toFixed(1)}s  •  SUBMERGE ${state.submergeStage}/4`,
      SCREEN.width / 2,
      28
    );

    // Compact controls hint
    ctx.fillStyle = "rgba(210, 226, 240, 0.65)";
    ctx.font = "500 12px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    const autoTag = state.autoEqualize ? "ON" : "OFF";
    ctx.fillText(
      `Drag/Scroll Gates  •  W/S or ↑/↓: Gate A  •  I/K: Gate B  •  A/D or Click P₁/P₂: Balance  •  E: Auto (${autoTag})  •  R: Reset`,
      SCREEN.width / 2,
      686
    );

    // Bottom subtle labels with live hydrostatic pressures
    ctx.fillStyle = "rgba(210, 226, 240, 0.72)";
    ctx.font = "600 12px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`UPPER (${Math.round(state.pressure.upper)} kPa)`, 220, 648);
    ctx.fillText(`GATE A (${Math.round(state.gateA * 100)}%)`, 466, 648);
    ctx.fillText(`MID (${Math.round(state.pressure.mid)} kPa)`, 665, 648);
    ctx.fillText(`GATE B (${Math.round(state.gateB * 100)}%)`, 864, 648);
    ctx.fillText(`LOWER (${Math.round(state.pressure.lower)} kPa)`, 1085, 648);
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (state.shakeTime > 0) {
      const mag = state.shakeTime * 16;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    renderSky();
    renderRain();
    renderWater();
    renderTerrainAndDam();
    renderManometerFrame();
    renderPressureBadges();

    // Subtle lightning / blowout flash overlay
    if (state.lightningAlpha > 0.01) {
      ctx.fillStyle = `rgba(215, 240, 255, ${state.lightningAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
    }

    // Pulsing pressure warning edge vignette
    if (state.activeHazards.length > 0 && state.levelStatus === "playing") {
      const pulse = 0.08 + Math.abs(Math.sin(state.time * 5)) * 0.1;
      ctx.strokeStyle = `rgba(224, 90, 71, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 18;
      ctx.strokeRect(0, 0, SCREEN.width, SCREEN.height);
    }

    renderHUD();
    ctx.restore();
  }

  // --- Main Loop (fixed-capped delta time) ---
  let lastTimestamp = 0;

  function frame(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const rawDt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // --- Bootstrap ---
  createSprites();
  seedAtmosphere();
  resetGame();
  setupControls();
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  requestAnimationFrame(frame);
})();
