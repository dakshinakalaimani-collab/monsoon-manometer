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

  // Runtime state for Phase 2 rendering system
  const state = {
    time: 0,
    dt: 0,
    fps: 60,
    fpsTimer: 0,
    fpsFrames: 0,
    dpr: 1,
    reservoirLevel: 0.58, // 0..1 normalized (placeholder breathing animation)
    basinLevel: 0.28, // 0..1 normalized
    rainIntensity: 0.65,
    raindrops: [],
    clouds: [],
  };

  function seedAtmosphere() {
    state.raindrops = Array.from({ length: 140 }, () => ({
      x: Math.random() * SCREEN.width,
      y: Math.random() * SCREEN.height,
      len: 12 + Math.random() * 18,
      speed: 520 + Math.random() * 280,
      alpha: 0.14 + Math.random() * 0.26,
    }));

    state.clouds = [
      { x: 140, y: 95, rx: 140, ry: 42, speed: 12 },
      { x: 420, y: 72, rx: 185, ry: 50, speed: 8 },
      { x: 780, y: 90, rx: 170, ry: 46, speed: 10 },
      { x: 1090, y: 68, rx: 155, ry: 44, speed: 14 },
    ];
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

  // --- Update Loop ---
  function update(dt) {
    state.time += dt;
    state.dt = dt;

    // Gentle placeholder animation to verify live rendering loop
    state.reservoirLevel = 0.56 + Math.sin(state.time * 0.8) * 0.06;
    state.basinLevel = 0.27 + Math.sin(state.time * 0.8 - 0.9) * 0.04;

    // Move clouds
    for (const cloud of state.clouds) {
      cloud.x += cloud.speed * dt;
      if (cloud.x - cloud.rx > SCREEN.width + 40) {
        cloud.x = -cloud.rx - 40;
      }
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
  function renderSky() {
    const grad = ctx.createLinearGradient(0, 0, 0, SCREEN.height);
    grad.addColorStop(0, "#14202b");
    grad.addColorStop(0.38, "#223445");
    grad.addColorStop(0.75, "#192633");
    grad.addColorStop(1, "#0f1821");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);

    // Distant mountain silhouettes
    ctx.fillStyle = "#172430";
    ctx.beginPath();
    ctx.moveTo(0, 320);
    ctx.lineTo(180, 210);
    ctx.lineTo(390, 275);
    ctx.lineTo(610, 195);
    ctx.lineTo(860, 265);
    ctx.lineTo(1080, 200);
    ctx.lineTo(1280, 260);
    ctx.lineTo(1280, SCREEN.height);
    ctx.lineTo(0, SCREEN.height);
    ctx.closePath();
    ctx.fill();

    // Storm clouds
    for (const cloud of state.clouds) {
      ctx.fillStyle = "rgba(18, 28, 38, 0.72)";
      ctx.beginPath();
      ctx.ellipse(cloud.x, cloud.y, cloud.rx, cloud.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(
        cloud.x - cloud.rx * 0.45,
        cloud.y + 10,
        cloud.rx * 0.55,
        cloud.ry * 0.72,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(
        cloud.x + cloud.rx * 0.48,
        cloud.y + 8,
        cloud.rx * 0.5,
        cloud.ry * 0.68,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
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

  function renderWater() {
    const resDepth = LAYOUT.groundY - (LAYOUT.damTop + 25);
    const resSurfaceY = LAYOUT.groundY - state.reservoirLevel * resDepth;

    renderWaterBody(
      LAYOUT.reservoirLeft,
      LAYOUT.reservoirRight,
      resSurfaceY,
      LAYOUT.groundY,
      "rgba(42, 134, 178, 0.85)",
      "rgba(16, 62, 92, 0.94)",
      4,
      2.6
    );

    const basinDepth = 220;
    const basinSurfaceY = LAYOUT.groundY - state.basinLevel * basinDepth;

    renderWaterBody(
      LAYOUT.basinLeft,
      LAYOUT.basinRight - LAYOUT.basinLeft,
      basinSurfaceY,
      LAYOUT.groundY,
      "rgba(52, 152, 190, 0.82)",
      "rgba(18, 68, 96, 0.94)",
      3,
      3.4
    );
  }

  function renderTerrainAndDam() {
    // Stone masonry dam wall
    const damGrad = ctx.createLinearGradient(LAYOUT.damX, 0, LAYOUT.damX + LAYOUT.damWidth, 0);
    damGrad.addColorStop(0, "#4f5963");
    damGrad.addColorStop(0.5, "#64707c");
    damGrad.addColorStop(1, "#3f4852");

    ctx.fillStyle = damGrad;
    ctx.fillRect(LAYOUT.damX, LAYOUT.damTop, LAYOUT.damWidth, LAYOUT.groundY - LAYOUT.damTop);

    // Subtle masonry lines
    ctx.strokeStyle = "rgba(15, 22, 29, 0.35)";
    ctx.lineWidth = 1.5;
    for (let y = LAYOUT.damTop + 28; y < LAYOUT.groundY; y += 28) {
      ctx.beginPath();
      ctx.moveTo(LAYOUT.damX, y);
      ctx.lineTo(LAYOUT.damX + LAYOUT.damWidth, y);
      ctx.stroke();
    }

    // Dam crest cap
    ctx.fillStyle = "#7a8590";
    ctx.fillRect(LAYOUT.damX - 10, LAYOUT.damTop - 10, LAYOUT.damWidth + 20, 14);

    // Sluice gate tunnel cutout
    ctx.fillStyle = "#18232d";
    ctx.fillRect(LAYOUT.damX, LAYOUT.gateY, LAYOUT.gateWidth, LAYOUT.gateHeight);

    // Sluice gate steel plate placeholder (partially open)
    ctx.fillStyle = "#2d3b46";
    ctx.strokeStyle = "#c4a462";
    ctx.lineWidth = 2;
    ctx.fillRect(LAYOUT.damX + 8, LAYOUT.gateY - 22, LAYOUT.gateWidth - 16, 76);
    ctx.strokeRect(LAYOUT.damX + 8, LAYOUT.gateY - 22, LAYOUT.gateWidth - 16, 76);

    // Crossbar ribs on gate
    ctx.strokeStyle = "rgba(196, 164, 98, 0.45)";
    ctx.beginPath();
    ctx.moveTo(LAYOUT.damX + 8, LAYOUT.gateY + 4);
    ctx.lineTo(LAYOUT.damX + LAYOUT.damWidth - 8, LAYOUT.gateY + 4);
    ctx.moveTo(LAYOUT.damX + 8, LAYOUT.gateY + 30);
    ctx.lineTo(LAYOUT.damX + LAYOUT.damWidth - 8, LAYOUT.gateY + 30);
    ctx.stroke();

    // Ground bedrock
    const groundGrad = ctx.createLinearGradient(0, LAYOUT.groundY, 0, SCREEN.height);
    groundGrad.addColorStop(0, "#2b2f33");
    groundGrad.addColorStop(1, "#16191c");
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
    const x = 60;
    const y = 110;
    const w = 136;
    const h = 230;

    // Brass backing panel
    ctx.save();
    ctx.fillStyle = "rgba(18, 25, 32, 0.85)";
    ctx.strokeStyle = "#c4a462";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.stroke();

    // Label
    ctx.fillStyle = "#e6d29e";
    ctx.font = "600 12px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("MANOMETER", x + w / 2, y + 22);

    // U-tube track
    ctx.strokeStyle = "rgba(220, 238, 250, 0.25)";
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x + 42, y + 46);
    ctx.lineTo(x + 42, y + 186);
    ctx.arc(x + 68, y + 186, 26, Math.PI, 0, true);
    ctx.lineTo(x + 94, y + 46);
    ctx.stroke();

    // Mercury / fluid level reflecting placeholder reservoirLevel
    const fillFrac = state.reservoirLevel;
    const rightTop = y + 178 - fillFrac * 124;
    ctx.strokeStyle = fillFrac > 0.78 ? "#e05a47" : fillFrac > 0.62 ? "#e6b84c" : "#4fc3e8";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(x + 42, y + 186 - (1 - fillFrac) * 60);
    ctx.lineTo(x + 42, y + 186);
    ctx.arc(x + 68, y + 186, 26, Math.PI, 0, true);
    ctx.lineTo(x + 94, rightTop);
    ctx.stroke();

    // Scale tick marks
    ctx.strokeStyle = "rgba(230, 210, 158, 0.55)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= 5; i++) {
      const ty = y + 54 + i * 24;
      ctx.beginPath();
      ctx.moveTo(x + 108, ty);
      ctx.lineTo(x + 118, ty);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(230, 238, 245, 0.85)";
    ctx.font = "600 11px 'Segoe UI', sans-serif";
    ctx.fillText(`${Math.round(fillFrac * 100)}%`, x + w / 2, y + h - 10);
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
    ctx.fillText(
      `Phase 2: Canvas Setup  •  ${SCREEN.width}×${SCREEN.height}  •  ${state.fps} FPS`,
      SCREEN.width - 24,
      29
    );

    // Bottom subtle labels
    ctx.fillStyle = "rgba(210, 226, 240, 0.55)";
    ctx.font = "600 13px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("RESERVOIR", 300, 648);
    ctx.fillText("SLUICE DAM", LAYOUT.damX + LAYOUT.damWidth / 2, 648);
    ctx.fillText("DOWNSTREAM BASIN", 995, 648);
    ctx.restore();
  }

  function render() {
    renderSky();
    renderRain();
    renderWater();
    renderTerrainAndDam();
    renderManometerFrame();
    renderHUD();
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
  seedAtmosphere();
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  requestAnimationFrame(frame);
})();
