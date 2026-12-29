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
    splashes: [],
    mistOffset: 0,
  };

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
      x: Math.random() * SCREEN.width,
      y: 420 + Math.random() * 170,
      phase: Math.random() * Math.PI * 2,
      speed: 3 + Math.random() * 3,
      radius: 4 + Math.random() * 6,
    }));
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
    const grad = ctx.createLinearGradient(0, 0, 0, SCREEN.height);
    grad.addColorStop(0, "#101b26");
    grad.addColorStop(0.32, "#1f3344");
    grad.addColorStop(0.62, "#243b46");
    grad.addColorStop(1, "#0f1821");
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
      `Phase 3: 2D Background Design  •  ${SCREEN.width}×${SCREEN.height}  •  ${state.fps} FPS`,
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
