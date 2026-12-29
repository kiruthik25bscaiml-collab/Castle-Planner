(() => {
  "use strict";

  // Logical pixel-art resolution (scaled cleanly to CSS container)
  const WIDTH = 640;
  const HEIGHT = 360;
  const TILE = 16;
  const COLS = WIDTH / TILE;   // 40
  const ROWS = HEIGHT / TILE;  // 22.5 -> use 22 full rows + slight edge

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  // UI elements
  const elGold = document.getElementById("stat-gold");
  const elHp = document.getElementById("stat-hp");
  const elWave = document.getElementById("stat-wave");
  const elMaxWave = document.getElementById("stat-max-wave");
  const elScore = document.getElementById("stat-score");
  const elHint = document.getElementById("status-hint");
  const btnSpeed = document.getElementById("btn-speed");
  const btnPause = document.getElementById("btn-pause");
  const btnWave = document.getElementById("btn-wave");
  const btnRepair = document.getElementById("btn-repair");
  const btnRestart = document.getElementById("btn-restart");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlaySubtitle = document.getElementById("overlay-subtitle");
  const overlayScore = document.getElementById("overlay-score");
  const toolButtons = Array.from(document.querySelectorAll(".build-btn"));

  // Structure definitions
  const STRUCTURES = {
    archer: { name: "Archer", cost: 50, range: 86, rate: 0.72, damage: 14, color: "#c99b56" },
    ballista: { name: "Ballista", cost: 90, range: 112, rate: 1.35, damage: 34, color: "#7f8c9a" },
    wall: { name: "Wall", cost: 30, hp: 120, color: "#9da0a4" }
  };

  // Three enemy routes entering from the right and converging on the castle gate
  const CASTLE_GATE = { x: 108, y: 184 };
  const ENEMY_ROUTES = [
    [
      { x: 656, y: 76 },
      { x: 520, y: 76 },
      { x: 472, y: 104 },
      { x: 392, y: 104 },
      { x: 344, y: 136 },
      { x: 248, y: 136 },
      { x: 204, y: 184 },
      { x: 110, y: 184 }
    ],
    [
      { x: 656, y: 184 },
      { x: 512, y: 184 },
      { x: 448, y: 176 },
      { x: 320, y: 192 },
      { x: 232, y: 184 },
      { x: 110, y: 184 }
    ],
    [
      { x: 656, y: 292 },
      { x: 512, y: 292 },
      { x: 460, y: 260 },
      { x: 368, y: 260 },
      { x: 320, y: 228 },
      { x: 232, y: 228 },
      { x: 204, y: 184 },
      { x: 110, y: 184 }
    ]
  ];

  // Build slot coordinates (strategic positions around the 3 routes)
  const BUILD_SPOTS = [
    // Forward northern flank
    { x: 480, y: 136 }, { x: 408, y: 68 }, { x: 368, y: 108 }, { x: 300, y: 108 },
    // Middle corridor
    { x: 536, y: 148 }, { x: 448, y: 212 }, { x: 384, y: 156 }, { x: 296, y: 164 },
    // Southern flank
    { x: 492, y: 236 }, { x: 416, y: 292 }, { x: 356, y: 228 }, { x: 280, y: 260 },
    // Inner courtyard defense near castle
    { x: 216, y: 144 }, { x: 216, y: 224 }, { x: 160, y: 148 }, { x: 160, y: 220 }
  ];

  // Deterministic seeded PRNG for consistent pixel-art environment
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Generate static scenic props (trees, rocks, flowers, barrels, crates)
  const rng = mulberry32(20261229);
  const trees = [];
  const flowers = [];
  const pebbles = [];
  const crates = [
    { x: 118, y: 134, type: "barrel" },
    { x: 126, y: 138, type: "crate" },
    { x: 118, y: 226, type: "crate" },
    { x: 128, y: 230, type: "barrel" },
    { x: 148, y: 92, type: "hay" },
    { x: 162, y: 96, type: "hay" }
  ];
  const signposts = [
    { x: 590, y: 52 },
    { x: 592, y: 158 },
    { x: 590, y: 266 }
  ];

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return Math.hypot(px - cx, py - cy);
  }

  function isNearRoad(x, y, margin) {
    for (const route of ENEMY_ROUTES) {
      for (let i = 0; i < route.length - 1; i++) {
        if (distToSegment(x, y, route[i].x, route[i].y, route[i + 1].x, route[i + 1].y) < margin) {
          return true;
        }
      }
    }
    return false;
  }

  function isNearBuildSpot(x, y, margin) {
    return BUILD_SPOTS.some(s => Math.hypot(x - s.x, y - s.y) < margin);
  }

  // Place pixel-art trees around the edges and open meadows
  for (let i = 0; i < 65; i++) {
    const tx = 136 + rng() * (WIDTH - 150);
    const ty = 18 + rng() * (HEIGHT - 36);
    if (isNearRoad(tx, ty, 30)) continue;
    if (isNearBuildSpot(tx, ty, 28)) continue;
    if (tx < 180 && ty > 110 && ty < 250) continue;
    if (trees.some(t => Math.hypot(tx - t.x, ty - t.y) < 22)) continue;
    trees.push({
      x: Math.round(tx),
      y: Math.round(ty),
      kind: rng() > 0.45 ? "pine" : "oak",
      shade: rng() > 0.5 ? 0 : 1
    });
  }
  // Sort trees by Y for clean overlap
  trees.sort((a, b) => a.y - b.y);

  // Scatter grass tufts / wildflowers
  const flowerColors = ["#f7e98e", "#ffffff", "#e58b8b", "#8fd3ff"];
  for (let i = 0; i < 95; i++) {
    const fx = Math.round(118 + rng() * (WIDTH - 126));
    const fy = Math.round(8 + rng() * (HEIGHT - 16));
    if (isNearRoad(fx, fy, 18)) continue;
    flowers.push({
      x: fx,
      y: fy,
      c: flowerColors[Math.floor(rng() * flowerColors.length)],
      isFlower: rng() > 0.45
    });
  }

  // Scatter pebbles on the roads
  for (let i = 0; i < 80; i++) {
    const route = ENEMY_ROUTES[Math.floor(rng() * ENEMY_ROUTES.length)];
    const seg = Math.floor(rng() * (route.length - 1));
    const t = rng();
    const px = route[seg].x + (route[seg + 1].x - route[seg].x) * t + (rng() - 0.5) * 16;
    const py = route[seg].y + (route[seg + 1].y - route[seg].y) * t + (rng() - 0.5) * 16;
    if (px < 118 || px > WIDTH - 2) continue;
    pebbles.push({ x: Math.round(px), y: Math.round(py), s: rng() > 0.5 ? 2 : 1 });
  }

  // Pre-render static background (grass tiles, dirt paths, stone courtyard) onto an offscreen canvas
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = WIDTH;
  bgCanvas.height = HEIGHT;
  const bgCtx = bgCanvas.getContext("2d");
  bgCtx.imageSmoothingEnabled = false;

  function drawStaticBackground() {
    // Grass tile grid
    const grassPalette = ["#4b7f36", "#4f8539", "#477832", "#538a3c"];
    for (let r = 0; r < Math.ceil(HEIGHT / TILE); r++) {
      for (let c = 0; c < COLS; c++) {
        const hash = Math.abs((c * 73856093) ^ (r * 19349663)) % grassPalette.length;
        bgCtx.fillStyle = grassPalette[hash];
        bgCtx.fillRect(c * TILE, r * TILE, TILE, TILE);

        // Subtle pixel grass blades
        if ((c + r) % 2 === 0) {
          bgCtx.fillStyle = "#5d9644";
          bgCtx.fillRect(c * TILE + 3, r * TILE + 5, 2, 1);
          bgCtx.fillRect(c * TILE + 10, r * TILE + 11, 2, 1);
        } else {
          bgCtx.fillStyle = "#3f6e2d";
          bgCtx.fillRect(c * TILE + 6, r * TILE + 3, 1, 2);
          bgCtx.fillRect(c * TILE + 12, r * TILE + 9, 2, 1);
        }
      }
    }

    // Castle cobblestone courtyard
    bgCtx.fillStyle = "#6e6961";
    bgCtx.fillRect(0, 108, 128, 152);
    bgCtx.fillStyle = "#817b72";
    for (let y = 110; y < 258; y += 8) {
      for (let x = 2; x < 126; x += 12) {
        const off = (y / 8) % 2 === 0 ? 0 : 6;
        bgCtx.fillRect(x + off, y, 10, 6);
      }
    }
    // Dirt border along enemy routes
    bgCtx.lineCap = "round";
    bgCtx.lineJoin = "round";
    for (const route of ENEMY_ROUTES) {
      bgCtx.strokeStyle = "#5f4c35";
      bgCtx.lineWidth = 28;
      bgCtx.beginPath();
      route.forEach((p, i) => (i === 0 ? bgCtx.moveTo(p.x, p.y) : bgCtx.lineTo(p.x, p.y)));
      bgCtx.stroke();
    }
    // Main dirt road fill
    for (const route of ENEMY_ROUTES) {
      bgCtx.strokeStyle = "#9c7e56";
      bgCtx.lineWidth = 22;
      bgCtx.beginPath();
      route.forEach((p, i) => (i === 0 ? bgCtx.moveTo(p.x, p.y) : bgCtx.lineTo(p.x, p.y)));
      bgCtx.stroke();
    }
    // Lighter center track
    for (const route of ENEMY_ROUTES) {
      bgCtx.strokeStyle = "#b19367";
      bgCtx.lineWidth = 10;
      bgCtx.beginPath();
      route.forEach((p, i) => (i === 0 ? bgCtx.moveTo(p.x, p.y) : bgCtx.lineTo(p.x, p.y)));
      bgCtx.stroke();
    }

    // Road pebbles
    for (const p of pebbles) {
      bgCtx.fillStyle = p.s === 2 ? "#7a6345" : "#c7ac82";
      bgCtx.fillRect(p.x, p.y, p.s, p.s);
    }

    // Grass tufts & wildflowers
    for (const f of flowers) {
      bgCtx.fillStyle = f.isFlower ? f.c : "#3d6b2b";
      bgCtx.fillRect(f.x, f.y, 2, 2);
      if (f.isFlower) {
        bgCtx.fillStyle = "#5d9644";
        bgCtx.fillRect(f.x, f.y + 2, 2, 1);
      }
    }

    // Small decorative northern pond
    bgCtx.fillStyle = "#3f6e2d";
    bgCtx.fillRect(216, 30, 62, 34);
    bgCtx.fillStyle = "#3676a1";
    bgCtx.fillRect(220, 34, 54, 26);
    bgCtx.fillStyle = "#4d94c2";
    bgCtx.fillRect(226, 38, 36, 16);
    bgCtx.fillStyle = "#8ecae6";
    bgCtx.fillRect(232, 42, 12, 2);
    bgCtx.fillRect(252, 48, 8, 2);

    // Subtle stone perimeter walls at top & bottom corners near castle
    drawStoneWallSegment(bgCtx, 0, 12, 92, 16);
    drawStoneWallSegment(bgCtx, 0, 332, 92, 16);

    // Static castle structure (animated flags/torches drawn per frame)
    drawCastleBase(bgCtx);
  }

  function drawStoneWallSegment(c, x, y, w, h) {
    c.fillStyle = "#3c3b3d";
    c.fillRect(x, y, w, h);
    c.fillStyle = "#7e8085";
    c.fillRect(x, y + 2, w - 2, h - 4);
    c.fillStyle = "#a3a6ab";
    for (let bx = x + 2; bx < x + w - 4; bx += 12) {
      c.fillRect(bx, y + 2, 8, 5);
    }
    // Crenellations
    c.fillStyle = "#626469";
    for (let bx = x; bx < x + w; bx += 12) {
      c.fillRect(bx, y - 3, 6, 4);
    }
  }

  function drawCastleBase(c) {
    // Castle shadow
    c.fillStyle = "rgba(18, 16, 12, 0.35)";
    c.fillRect(10, 62, 106, 250);

    // Outer stone wall curtain
    c.fillStyle = "#4d4e52";
    c.fillRect(6, 58, 100, 246);

    // Main wall face
    c.fillStyle = "#83858a";
    c.fillRect(12, 64, 88, 234);

    // Stone brick detailing
    c.fillStyle = "#6c6e73";
    for (let y = 68; y < 296; y += 10) {
      for (let x = 14; x < 96; x += 14) {
        const off = ((y - 68) / 10) % 2 === 0 ? 0 : 7;
        c.fillRect(x + off, y, 12, 2);
        c.fillRect(x + off, y, 1, 10);
      }
    }

    // Inner Keep (taller central tower)
    c.fillStyle = "#5f6166";
    c.fillRect(14, 124, 64, 120);
    c.fillStyle = "#96989e";
    c.fillRect(18, 128, 56, 112);

    // Keep red-slate roof trim
    c.fillStyle = "#8c332c";
    c.fillRect(16, 126, 60, 8);
    c.fillRect(16, 232, 60, 8);

    // Corner bastions (top and bottom right)
    const drawTower = (tx, ty) => {
      c.fillStyle = "#45464a";
      c.fillRect(tx - 2, ty - 2, 34, 34);
      c.fillStyle = "#8f9298";
      c.fillRect(tx, ty, 30, 30);
      c.fillStyle = "#6d6f75";
      c.fillRect(tx + 4, ty + 4, 22, 22);
      // Crenellations
      c.fillStyle = "#aeb1b8";
      for (let i = 0; i < 3; i++) {
        c.fillRect(tx + i * 11, ty - 4, 7, 5);
        c.fillRect(tx + i * 11, ty + 29, 7, 5);
      }
      // Arrow slits
      c.fillStyle = "#221e1b";
      c.fillRect(tx + 24, ty + 10, 3, 9);
    };
    drawTower(80, 52);
    drawTower(80, 278);

    // Gatehouse arch on the right face (facing enemy routes)
    c.fillStyle = "#4f5157";
    c.fillRect(88, 152, 22, 64);
    c.fillStyle = "#2b1d14";
    c.fillRect(92, 162, 16, 44);
    // Iron portcullis bars
    c.fillStyle = "#5c5957";
    for (let x = 94; x < 108; x += 4) {
      c.fillRect(x, 162, 2, 44);
    }
    for (let y = 168; y < 206; y += 8) {
      c.fillRect(92, y, 16, 2);
    }
    // Front battlements along wall
    c.fillStyle = "#aeb1b8";
    for (let y = 92; y < 148; y += 12) {
      c.fillRect(98, y, 8, 6);
    }
    for (let y = 218; y < 276; y += 12) {
      c.fillRect(98, y, 8, 6);
    }
  }

  // Game state
  let state;
  let hoveredSpot = null;
  let mouseX = -100;
  let mouseY = -100;
  let animTime = 0;

  function createInitialState() {
    return {
      gold: 180,
      hp: 100,
      maxHp: 100,
      wave: 0,
      maxWaves: 5,
      score: 0,
      selectedTool: "archer",
      speed: 1,
      paused: false,
      gameOver: false,
      victory: false,
      waveActive: false,
      spawnQueue: [],
      spawnTimer: 0,
      towers: [],       // { spotIndex, x, y, type, cooldown, angle, hp, maxHp }
      enemies: [],      // { x, y, routeIdx, wpIdx, type, hp, maxHp, speed, reward, damage, hitFlash }
      projectiles: [],  // { x, y, vx, vy, target, damage, life, color }
      particles: [],    // { x, y, vx, vy, life, maxLife, color, size }
      floatingTexts: [] // { x, y, text, color, life }
    };
  }

  function resetGame() {
    state = createInitialState();
    overlay.classList.add("hidden");
    updateHUD();
    setHint("Build defenses on highlighted grass plots, then press SEND WAVE.");
  }

  function setHint(text) {
    elHint.textContent = text;
  }

  function updateHUD() {
    elGold.textContent = state.gold;
    elHp.textContent = Math.max(0, Math.round(state.hp));
    elWave.textContent = state.wave;
    elMaxWave.textContent = state.maxWaves;
    elScore.textContent = state.score;
    btnSpeed.textContent = `${state.speed}x`;
    btnPause.textContent = state.paused ? "RESUME" : "PAUSE";
    btnWave.disabled = state.waveActive || state.gameOver || state.victory;
    btnRepair.disabled = state.gold < 25 || state.hp >= state.maxHp || state.gameOver;
  }

  function selectTool(tool) {
    state.selectedTool = tool;
    toolButtons.forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tool === tool);
    });
    if (tool === "sell") {
      setHint("Click any built structure to remove it for a 60% gold refund.");
    } else {
      const def = STRUCTURES[tool];
      setHint(`Selected ${def.name} (${def.cost}g) — click a build plot.`);
    }
  }

  function spawnWave() {
    if (state.waveActive || state.gameOver || state.victory) return;
    state.wave += 1;
    state.waveActive = true;
    state.spawnQueue = [];
    const w = state.wave;

    const count = 6 + w * 4;
    for (let i = 0; i < count; i++) {
      const routeIdx = i % ENEMY_ROUTES.length;
      let type = "goblin";
      if (w >= 2 && i % 4 === 2) type = "raider";
      if (w >= 3 && i % 6 === 5) type = "knight";
      state.spawnQueue.push({ type, routeIdx });
    }
    state.spawnTimer = 0.25;
    setHint(`Wave ${w} incoming from the eastern roads!`);
    updateHUD();
  }

  function createEnemy(type, routeIdx) {
    const start = ENEMY_ROUTES[routeIdx][0];
    const scale = 1 + (state.wave - 1) * 0.16;
    if (type === "knight") {
      return {
        x: start.x, y: start.y, routeIdx, wpIdx: 1, type,
        hp: Math.round(95 * scale), maxHp: Math.round(95 * scale),
        speed: 22, reward: 22, damage: 16, hitFlash: 0
      };
    }
    if (type === "raider") {
      return {
        x: start.x, y: start.y, routeIdx, wpIdx: 1, type,
        hp: Math.round(52 * scale), maxHp: Math.round(52 * scale),
        speed: 34, reward: 14, damage: 10, hitFlash: 0
      };
    }
    return {
      x: start.x, y: start.y, routeIdx, wpIdx: 1, type: "goblin",
      hp: Math.round(30 * scale), maxHp: Math.round(30 * scale),
      speed: 42, reward: 9, damage: 6, hitFlash: 0
    };
  }

  function addParticles(x, y, color, count, speed = 35) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (0.3 + Math.random() * 0.9) * speed;
      state.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
        color,
        size: Math.random() > 0.5 ? 2 : 1
      });
    }
  }

  function addFloatingText(x, y, text, color) {
    state.floatingTexts.push({ x, y, text, color, life: 0.85 });
  }

  function showOverlay(title, subtitle) {
    overlayTitle.textContent = title;
    overlaySubtitle.textContent = subtitle;
    overlayScore.textContent = `Score: ${state.score} | Wave ${state.wave}/${state.maxWaves}`;
    overlay.classList.remove("hidden");
  }

  // Main simulation update
  function update(dt) {
    animTime += dt;
    if (state.paused || state.gameOver || state.victory) return;

    const simDt = dt * state.speed;

    // Spawn enemies from queue
    if (state.waveActive && state.spawnQueue.length > 0) {
      state.spawnTimer -= simDt;
      if (state.spawnTimer <= 0) {
        const next = state.spawnQueue.shift();
        state.enemies.push(createEnemy(next.type, next.routeIdx));
        state.spawnTimer = Math.max(0.42, 1.05 - state.wave * 0.08);
      }
    }

    // Move enemies along their routes
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      if (e.hitFlash > 0) e.hitFlash -= simDt;

      // Check if blocked by a nearby stone wall structure
      const blockingWall = state.towers.find(
        t => t.type === "wall" && Math.hypot(t.x - e.x, t.y - e.y) < 18
      );
      if (blockingWall) {
        blockingWall.hp -= e.damage * 0.7 * simDt;
        if (Math.random() < 0.05) addParticles(blockingWall.x, blockingWall.y, "#c7c9cc", 1, 20);
        if (blockingWall.hp <= 0) {
          addParticles(blockingWall.x, blockingWall.y, "#9da0a4", 10, 45);
          state.towers = state.towers.filter(t => t !== blockingWall);
        }
        continue;
      }

      const route = ENEMY_ROUTES[e.routeIdx];
      const target = route[e.wpIdx];
      if (!target) continue;

      const dx = target.x - e.x;
      const dy = target.y - e.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= e.speed * simDt) {
        e.x = target.x;
        e.y = target.y;
        e.wpIdx += 1;
        if (e.wpIdx >= route.length) {
          // Reached castle gate
          state.hp -= e.damage;
          addParticles(CASTLE_GATE.x, CASTLE_GATE.y, "#d94a38", 10, 48);
          addFloatingText(CASTLE_GATE.x - 10, CASTLE_GATE.y - 16, `-${e.damage}`, "#ff7060");
          state.enemies.splice(i, 1);
          updateHUD();
          if (state.hp <= 0) {
            state.hp = 0;
            state.gameOver = true;
            showOverlay("DEFEAT", "The castle gate has fallen.");
            updateHUD();
            return;
          }
        }
      } else {
        e.x += (dx / dist) * e.speed * simDt;
        e.y += (dy / dist) * e.speed * simDt;
      }
    }

    // Update towers
    for (const t of state.towers) {
      if (t.type === "wall") continue;
      const def = STRUCTURES[t.type];
      t.cooldown -= simDt;
      if (t.cooldown <= 0) {
        let best = null;
        let bestProgress = -1;
        for (const e of state.enemies) {
          const d = Math.hypot(e.x - t.x, e.y - t.y);
          if (d <= def.range) {
            const prog = e.wpIdx + (1 - d / 500);
            if (prog > bestProgress) {
              bestProgress = prog;
              best = e;
            }
          }
        }
        if (best) {
          t.cooldown = def.rate;
          const dx = best.x - t.x;
          const dy = best.y - t.y;
          const dist = Math.hypot(dx, dy) || 1;
          t.angle = Math.atan2(dy, dx);
          const projSpeed = t.type === "ballista" ? 210 : 175;
          state.projectiles.push({
            x: t.x,
            y: t.y - 6,
            vx: (dx / dist) * projSpeed,
            vy: (dy / dist) * projSpeed,
            target: best,
            damage: def.damage,
            life: 1.1,
            color: t.type === "ballista" ? "#e5f0ff" : "#f4d18c",
            size: t.type === "ballista" ? 3 : 2
          });
        }
      }
    }

    // Update projectiles
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      p.life -= simDt;
      p.x += p.vx * simDt;
      p.y += p.vy * simDt;

      let hit = false;
      for (let j = state.enemies.length - 1; j >= 0; j--) {
        const e = state.enemies[j];
        if (Math.hypot(e.x - p.x, e.y - p.y) < 10) {
          e.hp -= p.damage;
          e.hitFlash = 0.12;
          addParticles(p.x, p.y, "#f7c873", 4, 28);
          hit = true;
          if (e.hp <= 0) {
            state.gold += e.reward;
            state.score += e.reward * 10;
            addParticles(e.x, e.y, "#e04f3e", 8, 42);
            addFloatingText(e.x - 6, e.y - 10, `+${e.reward}g`, "#f4c542");
            state.enemies.splice(j, 1);
            updateHUD();
          }
          break;
        }
      }
      if (hit || p.life <= 0) {
        state.projectiles.splice(i, 1);
      }
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= simDt;
      pt.x += pt.vx * simDt;
      pt.y += pt.vy * simDt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }

    // Update floating text
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.life -= simDt;
      ft.y -= 14 * simDt;
      if (ft.life <= 0) state.floatingTexts.splice(i, 1);
    }

    // Check wave completion
    if (state.waveActive && state.spawnQueue.length === 0 && state.enemies.length === 0) {
      state.waveActive = false;
      const bonus = 30 + state.wave * 10;
      state.gold += bonus;
      state.score += bonus * 5;
      addFloatingText(280, 90, `WAVE CLEAR +${bonus}g`, "#7ed967");
      if (state.wave >= state.maxWaves) {
        state.victory = true;
        showOverlay("VICTORY", "All enemy waves have been repelled!");
      } else {
        setHint(`Wave ${state.wave} cleared! +${bonus}g bonus. Prepare for Wave ${state.wave + 1}.`);
      }
      updateHUD();
    }
  }

  // Rendering helpers
  function drawAnimatedCastleDetails() {
    // Fluttering royal banners on the two outer towers
    const waveOffset = Math.sin(animTime * 4) > 0 ? 1 : 0;
    const drawFlag = (fx, fy) => {
      ctx.fillStyle = "#453322";
      ctx.fillRect(fx, fy - 16, 2, 16);
      ctx.fillStyle = "#b8302c";
      ctx.fillRect(fx + 2, fy - 15, 10, 6);
      ctx.fillStyle = "#d94a38";
      ctx.fillRect(fx + 10, fy - 15 + waveOffset, 4, 5);
      ctx.fillStyle = "#f4c542";
      ctx.fillRect(fx + 4, fy - 13, 3, 2);
    };
    drawFlag(94, 52);
    drawFlag(94, 278);

    // Gate torches with subtle flicker
    const flicker = Math.sin(animTime * 11) * 0.5 + 0.5;
    const torches = [
      { x: 108, y: 156 },
      { x: 108, y: 212 }
    ];
    for (const t of torches) {
      ctx.fillStyle = "rgba(255, 175, 64, 0.22)";
      ctx.beginPath();
      ctx.arc(t.x, t.y, 6 + flicker * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#4a3321";
      ctx.fillRect(t.x - 1, t.y, 2, 4);
      ctx.fillStyle = flicker > 0.5 ? "#ffdf6b" : "#ff9b3d";
      ctx.fillRect(t.x - 1, t.y - 2, 2, 3);
    }
  }

  function drawTree(t) {
    // Ground shadow
    ctx.fillStyle = "rgba(20, 32, 14, 0.35)";
    ctx.fillRect(t.x - 7, t.y + 4, 14, 5);
    // Trunk
    ctx.fillStyle = "#5c3d28";
    ctx.fillRect(t.x - 2, t.y - 1, 4, 7);

    if (t.kind === "pine") {
      const dark = t.shade ? "#1f4d27" : "#245429";
      const mid = t.shade ? "#2d6b34" : "#35783a";
      const light = "#4f9648";
      ctx.fillStyle = dark;
      ctx.fillRect(t.x - 8, t.y - 5, 16, 5);
      ctx.fillRect(t.x - 6, t.y - 11, 12, 6);
      ctx.fillRect(t.x - 4, t.y - 16, 8, 5);
      ctx.fillStyle = mid;
      ctx.fillRect(t.x - 6, t.y - 6, 10, 4);
      ctx.fillRect(t.x - 4, t.y - 12, 7, 5);
      ctx.fillStyle = light;
      ctx.fillRect(t.x - 2, t.y - 18, 4, 4);
      ctx.fillRect(t.x - 3, t.y - 13, 3, 2);
    } else {
      const dark = "#295c26";
      const mid = "#3c7d31";
      const light = "#65ab46";
      ctx.fillStyle = dark;
      ctx.fillRect(t.x - 9, t.y - 10, 18, 10);
      ctx.fillRect(t.x - 6, t.y - 14, 12, 4);
      ctx.fillStyle = mid;
      ctx.fillRect(t.x - 7, t.y - 12, 12, 9);
      ctx.fillStyle = light;
      ctx.fillRect(t.x - 5, t.y - 13, 6, 4);
    }
  }

  function drawCrateOrProp(p) {
    if (p.type === "crate") {
      ctx.fillStyle = "#5c3f26";
      ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
      ctx.fillStyle = "#8a623c";
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
      ctx.fillStyle = "#5c3f26";
      ctx.fillRect(p.x - 3, p.y, 6, 1);
    } else if (p.type === "barrel") {
      ctx.fillStyle = "#4d321c";
      ctx.fillRect(p.x - 3, p.y - 4, 6, 8);
      ctx.fillStyle = "#7a5230";
      ctx.fillRect(p.x - 2, p.y - 3, 4, 6);
      ctx.fillStyle = "#3a3a3d";
      ctx.fillRect(p.x - 3, p.y - 2, 6, 1);
      ctx.fillRect(p.x - 3, p.y + 1, 6, 1);
    } else if (p.type === "hay") {
      ctx.fillStyle = "#a38333";
      ctx.fillRect(p.x - 6, p.y - 4, 12, 8);
      ctx.fillStyle = "#d9b64e";
      ctx.fillRect(p.x - 5, p.y - 3, 10, 5);
      ctx.fillStyle = "#b8953a";
      ctx.fillRect(p.x - 2, p.y - 3, 1, 7);
      ctx.fillRect(p.x + 2, p.y - 3, 1, 7);
    }
  }

  function drawSignpost(s) {
    ctx.fillStyle = "#4f3723";
    ctx.fillRect(s.x, s.y, 2, 12);
    ctx.fillStyle = "#8c6540";
    ctx.fillRect(s.x - 6, s.y + 2, 11, 5);
    ctx.fillStyle = "#b58b5f";
    ctx.fillRect(s.x - 5, s.y + 3, 7, 3);
    // Tiny arrow pointing left toward castle
    ctx.fillStyle = "#4f3723";
    ctx.fillRect(s.x - 4, s.y + 4, 2, 1);
  }

  function drawRouteArrows() {
    if (state.waveActive) return;
    const pulse = 0.45 + Math.sin(animTime * 4) * 0.25;
    ctx.fillStyle = `rgba(255, 224, 130, ${pulse})`;
    for (const route of ENEMY_ROUTES) {
      const p = route[0];
      const x = Math.min(WIDTH - 14, p.x - 14);
      const y = p.y;
      ctx.fillRect(x - 6, y - 1, 8, 2);
      ctx.fillRect(x - 4, y - 3, 2, 6);
      ctx.fillRect(x - 6, y - 2, 2, 4);
    }
  }

  function drawBuildSpots() {
    for (let i = 0; i < BUILD_SPOTS.length; i++) {
      const s = BUILD_SPOTS[i];
      const occupied = state.towers.some(t => t.spotIndex === i);
      const isHover = hoveredSpot === i;

      if (!occupied) {
        ctx.fillStyle = isHover ? "rgba(244, 197, 66, 0.35)" : "rgba(255, 245, 200, 0.14)";
        ctx.fillRect(s.x - 10, s.y - 10, 20, 20);
        ctx.strokeStyle = isHover ? "#f4c542" : "rgba(255, 245, 200, 0.45)";
        ctx.lineWidth = 1;
        ctx.strokeRect(s.x - 9.5, s.y - 9.5, 19, 19);
      } else if (isHover && state.selectedTool === "sell") {
        ctx.strokeStyle = "#d94a38";
        ctx.lineWidth = 2;
        ctx.strokeRect(s.x - 10, s.y - 10, 20, 20);
      }

      // Range preview on hover
      if (isHover && state.selectedTool !== "sell" && state.selectedTool !== "wall" && !occupied) {
        const def = STRUCTURES[state.selectedTool];
        ctx.fillStyle = "rgba(244, 197, 66, 0.08)";
        ctx.strokeStyle = "rgba(244, 197, 66, 0.5)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(s.x, s.y, def.range, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  function drawTower(t) {
    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(t.x - 9, t.y + 4, 18, 5);

    if (t.type === "wall") {
      ctx.fillStyle = "#525458";
      ctx.fillRect(t.x - 9, t.y - 6, 18, 13);
      ctx.fillStyle = "#9da0a4";
      ctx.fillRect(t.x - 8, t.y - 5, 16, 10);
      ctx.fillStyle = "#c2c5c9";
      ctx.fillRect(t.x - 8, t.y - 8, 4, 4);
      ctx.fillRect(t.x - 2, t.y - 8, 4, 4);
      ctx.fillRect(t.x + 4, t.y - 8, 4, 4);
      // HP bar if damaged
      if (t.hp < t.maxHp) {
        const ratio = Math.max(0, t.hp / t.maxHp);
        ctx.fillStyle = "#1a1412";
        ctx.fillRect(t.x - 8, t.y - 12, 16, 3);
        ctx.fillStyle = "#6ec458";
        ctx.fillRect(t.x - 8, t.y - 12, Math.round(16 * ratio), 3);
      }
      return;
    }

    // Tower base
    ctx.fillStyle = "#4d4e52";
    ctx.fillRect(t.x - 8, t.y - 4, 16, 11);
    ctx.fillStyle = "#8a8d94";
    ctx.fillRect(t.x - 7, t.y - 3, 14, 9);

    if (t.type === "archer") {
      ctx.fillStyle = "#694c31";
      ctx.fillRect(t.x - 7, t.y - 10, 14, 7);
      ctx.fillStyle = "#b58550";
      ctx.fillRect(t.x - 6, t.y - 9, 12, 5);
      // Tiny archer cap
      ctx.fillStyle = "#3f7d3a";
      ctx.fillRect(t.x - 2, t.y - 13, 4, 4);
    } else if (t.type === "ballista") {
      ctx.fillStyle = "#525c69";
      ctx.fillRect(t.x - 8, t.y - 10, 16, 7);
      ctx.fillStyle = "#9aa7b8";
      ctx.fillRect(t.x - 7, t.y - 9, 14, 5);
      // Crossbow arms
      ctx.fillStyle = "#4f3723";
      ctx.fillRect(t.x - 6, t.y - 12, 12, 2);
      ctx.fillStyle = "#e5f0ff";
      ctx.fillRect(t.x - 1, t.y - 14, 2, 5);
    }
  }

  function drawEnemy(e) {
    const bob = Math.sin(animTime * 10 + e.routeIdx + e.wpIdx) > 0 ? 0 : 1;
    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(e.x - 4, e.y + 3, 8, 3);

    if (e.type === "knight") {
      ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : "#404552";
      ctx.fillRect(e.x - 5, e.y - 8 + bob, 10, 11);
      ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : "#a8b2c4";
      ctx.fillRect(e.x - 4, e.y - 10 + bob, 8, 5);
      ctx.fillStyle = "#c93832";
      ctx.fillRect(e.x - 1, e.y - 12 + bob, 3, 3);
    } else if (e.type === "raider") {
      ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : "#7a2c26";
      ctx.fillRect(e.x - 4, e.y - 6 + bob, 8, 9);
      ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : "#d9a679";
      ctx.fillRect(e.x - 3, e.y - 9 + bob, 6, 4);
    } else {
      // Goblin
      ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : "#518a3a";
      ctx.fillRect(e.x - 3, e.y - 5 + bob, 6, 8);
      ctx.fillStyle = e.hitFlash > 0 ? "#ffffff" : "#6bb54c";
      ctx.fillRect(e.x - 3, e.y - 8 + bob, 6, 4);
    }

    // Mini HP bar
    if (e.hp < e.maxHp) {
      const ratio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = "#171110";
      ctx.fillRect(e.x - 5, e.y - 14 + bob, 10, 2);
      ctx.fillStyle = ratio > 0.45 ? "#6ec458" : "#d94a38";
      ctx.fillRect(e.x - 5, e.y - 14 + bob, Math.round(10 * ratio), 2);
    }
  }

  function render() {
    ctx.drawImage(bgCanvas, 0, 0);
    drawAnimatedCastleDetails();
    drawRouteArrows();

    // Decorative props
    for (const c of crates) drawCrateOrProp(c);
    for (const s of signposts) drawSignpost(s);

    // Build spots
    drawBuildSpots();

    // Trees, towers, and enemies depth-sorted lightly
    for (const t of trees) drawTree(t);
    for (const tw of state.towers) drawTower(tw);
    for (const e of state.enemies) drawEnemy(e);

    // Projectiles
    for (const p of state.projectiles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
    }

    // Particles
    for (const pt of state.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
    }

    // Floating combat text
    ctx.font = "bold 9px monospace";
    for (const ft of state.floatingTexts) {
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }

    // Subtle pixel cursor highlight on battlefield
    if (hoveredSpot === null && mouseX > 0 && mouseY > 0) {
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1;
      ctx.strokeRect(
        Math.floor(mouseX / TILE) * TILE + 0.5,
        Math.floor(mouseY / TILE) * TILE + 0.5,
        TILE - 1,
        TILE - 1
      );
    }
  }

  // Main game loop using requestAnimationFrame with clamped dt
  let lastTime = performance.now();
  function gameLoop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt);
    render();
    requestAnimationFrame(gameLoop);
  }

  // Input handling
  function getCanvasCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - rect.left) / rect.width) * WIDTH,
      y: ((evt.clientY - rect.top) / rect.height) * HEIGHT
    };
  }

  canvas.addEventListener("mousemove", evt => {
    const pos = getCanvasCoords(evt);
    mouseX = pos.x;
    mouseY = pos.y;
    hoveredSpot = null;
    for (let i = 0; i < BUILD_SPOTS.length; i++) {
      if (Math.hypot(pos.x - BUILD_SPOTS[i].x, pos.y - BUILD_SPOTS[i].y) < 14) {
        hoveredSpot = i;
        break;
      }
    }
  });

  canvas.addEventListener("mouseleave", () => {
    hoveredSpot = null;
    mouseX = -100;
    mouseY = -100;
  });

  canvas.addEventListener("click", () => {
    if (state.gameOver || state.victory || hoveredSpot === null) return;
    const spot = BUILD_SPOTS[hoveredSpot];
    const existingIdx = state.towers.findIndex(t => t.spotIndex === hoveredSpot);

    if (state.selectedTool === "sell") {
      if (existingIdx !== -1) {
        const removed = state.towers.splice(existingIdx, 1)[0];
        const refund = Math.round(STRUCTURES[removed.type].cost * 0.6);
        state.gold += refund;
        addFloatingText(spot.x - 10, spot.y - 10, `+${refund}g`, "#f4c542");
        addParticles(spot.x, spot.y, "#c7c9cc", 6, 30);
        updateHUD();
      }
      return;
    }

    if (existingIdx !== -1) {
      setHint("That plot already has a structure.");
      return;
    }

    const def = STRUCTURES[state.selectedTool];
    if (state.gold < def.cost) {
      setHint(`Not enough gold for ${def.name} (need ${def.cost}g).`);
      return;
    }

    state.gold -= def.cost;
    state.towers.push({
      spotIndex: hoveredSpot,
      x: spot.x,
      y: spot.y,
      type: state.selectedTool,
      cooldown: 0,
      angle: 0,
      hp: def.hp || 100,
      maxHp: def.hp || 100
    });
    addParticles(spot.x, spot.y, "#f4d18c", 8, 35);
    addFloatingText(spot.x - 10, spot.y - 12, `-${def.cost}g`, "#f4c542");
    updateHUD();
  });

  // UI buttons & keyboard shortcuts
  toolButtons.forEach(btn => {
    btn.addEventListener("click", () => selectTool(btn.dataset.tool));
  });

  btnWave.addEventListener("click", spawnWave);

  btnRepair.addEventListener("click", () => {
    if (state.gold >= 25 && state.hp < state.maxHp && !state.gameOver) {
      state.gold -= 25;
      state.hp = Math.min(state.maxHp, state.hp + 20);
      addFloatingText(CASTLE_GATE.x - 12, CASTLE_GATE.y - 18, "+20 HP", "#7ed967");
      updateHUD();
    }
  });

  btnSpeed.addEventListener("click", () => {
    state.speed = state.speed === 1 ? 2 : 1;
    updateHUD();
  });

  btnPause.addEventListener("click", () => {
    state.paused = !state.paused;
    updateHUD();
  });

  btnRestart.addEventListener("click", resetGame);

  window.addEventListener("keydown", evt => {
    if (evt.key === "1") selectTool("archer");
    else if (evt.key === "2") selectTool("ballista");
    else if (evt.key === "3") selectTool("wall");
    else if (evt.key === "4") selectTool("sell");
    else if (evt.key === " ") {
      evt.preventDefault();
      state.paused = !state.paused;
      updateHUD();
    }
  });

  // Initialize and start loop
  drawStaticBackground();
  resetGame();
  requestAnimationFrame(gameLoop);
})();
