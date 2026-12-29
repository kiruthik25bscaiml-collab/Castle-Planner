(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  // Logical grid: 32 x 18 tiles at 16x16 px = 512x288
  const TILE = 16;
  const COLS = 32;
  const ROWS = 18;
  const TOWER_COST = 40;

  // UI elements
  const hpEl = document.getElementById("hpValue");
  const goldEl = document.getElementById("goldValue");
  const waveEl = document.getElementById("waveValue");
  const fpsEl = document.getElementById("fpsValue");
  const statusBadge = document.getElementById("statusBadge");
  const hintText = document.getElementById("hintText");
  const waveBtn = document.getElementById("waveBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const speedBtn = document.getElementById("speedBtn");
  const resetBtn = document.getElementById("resetBtn");

  // Deterministic pseudo-random helper for stable pixel-art texture
  function hash(x, y) {
    let n = x * 374761393 + y * 668265263;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  }

  // Two distinct enemy entry routes converging at the castle gatehouse
  const ROUTES = [
    [
      { c: 31, r: 4 },
      { c: 25, r: 4 },
      { c: 22, r: 6 },
      { c: 16, r: 6 },
      { c: 13, r: 8 },
      { c: 9, r: 8 },
      { c: 5, r: 9 },
    ],
    [
      { c: 31, r: 13 },
      { c: 25, r: 13 },
      { c: 21, r: 11 },
      { c: 16, r: 11 },
      { c: 12, r: 10 },
      { c: 9, r: 10 },
      { c: 5, r: 9 },
    ],
  ];

  // Expand route waypoints into a tile set for road rendering & collision
  const roadTiles = new Set();
  function markRoadSegment(a, b) {
    let c = a.c;
    let r = a.r;
    roadTiles.add(`${c},${r}`);
    while (c !== b.c || r !== b.r) {
      if (c !== b.c) c += Math.sign(b.c - c);
      else if (r !== b.r) r += Math.sign(b.r - r);
      roadTiles.add(`${c},${r}`);
    }
  }
  ROUTES.forEach((route) => {
    for (let i = 0; i < route.length - 1; i++) {
      markRoadSegment(route[i], route[i + 1]);
    }
  });

  // Static trees & medieval decorations (placed carefully off roads and castle)
  const TREES = [
    { c: 7, r: 2, type: "oak" }, { c: 9, r: 1, type: "pine" }, { c: 11, r: 3, type: "oak" },
    { c: 14, r: 2, type: "pine" }, { c: 18, r: 1, type: "oak" }, { c: 20, r: 2, type: "pine" },
    { c: 24, r: 1, type: "oak" }, { c: 27, r: 2, type: "pine" }, { c: 29, r: 1, type: "oak" },
    { c: 30, r: 7, type: "pine" }, { c: 28, r: 9, type: "oak" }, { c: 30, r: 10, type: "pine" },
    { c: 7, r: 15, type: "pine" }, { c: 10, r: 16, type: "oak" }, { c: 13, r: 15, type: "pine" },
    { c: 17, r: 16, type: "oak" }, { c: 21, r: 15, type: "pine" }, { c: 24, r: 16, type: "oak" },
    { c: 27, r: 15, type: "pine" }, { c: 29, r: 16, type: "oak" },
    { c: 19, r: 8, type: "oak" }, { c: 25, r: 8, type: "pine" },
  ];

  const DECORATIONS = [
    { c: 7, r: 7, kind: "bale" },
    { c: 7, r: 11, kind: "barrel" },
    { c: 15, r: 8, kind: "signpost" },
    { c: 23, r: 10, kind: "rock" },
    { c: 26, r: 6, kind: "rock" },
    { c: 26, r: 12, kind: "rock" },
    { c: 11, r: 13, kind: "fence" },
    { c: 12, r: 13, kind: "fence" },
    { c: 14, r: 4, kind: "fence" },
    { c: 15, r: 4, kind: "fence" },
    { c: 29, r: 3, kind: "enemyBanner" },
    { c: 29, r: 14, kind: "enemyBanner" },
    { c: 28, r: 5, kind: "stake" },
    { c: 28, r: 12, kind: "stake" },
  ];

  // Build lookup sets so players only build on valid meadow tiles
  const blockedTiles = new Set();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= 5; c++) blockedTiles.add(`${c},${r}`);
    for (let c = 28; c < COLS; c++) blockedTiles.add(`${c},${r}`);
  }
  roadTiles.forEach((k) => blockedTiles.add(k));
  TREES.forEach((t) => blockedTiles.add(`${t.c},${t.r}`));
  DECORATIONS.forEach((d) => blockedTiles.add(`${d.c},${d.r}`));

  // Game state
  let state = {
    hp: 20,
    gold: 120,
    wave: 0,
    paused: false,
    speed: 1,
    gameOver: false,
    time: 0,
    hoverTile: null,
    towers: [],
    enemies: [],
    projectiles: [],
    particles: [],
    spawnQueue: [],
    spawnTimer: 0,
  };

  function resetGame() {
    state = {
      hp: 20,
      gold: 120,
      wave: 0,
      paused: false,
      speed: 1,
      gameOver: false,
      time: 0,
      hoverTile: null,
      towers: [],
      enemies: [],
      projectiles: [],
      particles: [],
      spawnQueue: [],
      spawnTimer: 0,
    };
    speedBtn.textContent = "1x Speed";
    pauseBtn.textContent = "Pause";
    updateHUD();
  }

  function updateHUD() {
    hpEl.textContent = state.hp;
    goldEl.textContent = state.gold;
    waveEl.textContent = state.wave;
    if (state.gameOver) {
      statusBadge.textContent = "DEFEAT";
      statusBadge.className = "badge gameover";
    } else if (state.paused) {
      statusBadge.textContent = "PAUSED";
      statusBadge.className = "badge paused";
    } else if (state.enemies.length > 0 || state.spawnQueue.length > 0) {
      statusBadge.textContent = "BATTLE";
      statusBadge.className = "badge";
    } else {
      statusBadge.textContent = "READY";
      statusBadge.className = "badge";
    }
  }

  function startWave() {
    if (state.gameOver) return;
    state.wave += 1;
    const count = 4 + state.wave * 2;
    for (let i = 0; i < count; i++) {
      const routeIdx = i % 2;
      state.spawnQueue.push({
        routeIdx,
        hp: 24 + state.wave * 10,
        maxHp: 24 + state.wave * 10,
        speed: 24 + Math.min(state.wave * 2, 16),
        reward: 10 + state.wave,
      });
    }
    state.spawnTimer = 0.2;
    hintText.textContent = `Wave ${state.wave} marching from the eastern entry routes!`;
    updateHUD();
  }

  // Controls
  waveBtn.addEventListener("click", startWave);
  pauseBtn.addEventListener("click", () => {
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? "Resume" : "Pause";
    updateHUD();
  });
  speedBtn.addEventListener("click", () => {
    state.speed = state.speed === 1 ? 2 : 1;
    speedBtn.textContent = `${state.speed}x Speed`;
  });
  resetBtn.addEventListener("click", () => {
    resetGame();
    hintText.textContent = "Click a green meadow plot to place an Archer Tower (40g)";
  });

  function screenToTile(evt) {
    const rect = canvas.getBoundingClientRect();
    const x = ((evt.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((evt.clientY - rect.top) / rect.height) * canvas.height;
    const c = Math.floor(x / TILE);
    const r = Math.floor(y / TILE);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
    return { c, r };
  }

  function canBuildAt(c, r) {
    if (blockedTiles.has(`${c},${r}`)) return false;
    return !state.towers.some((t) => t.c === c && t.r === r);
  }

  canvas.addEventListener("mousemove", (evt) => {
    state.hoverTile = screenToTile(evt);
  });
  canvas.addEventListener("mouseleave", () => {
    state.hoverTile = null;
  });
  canvas.addEventListener("click", (evt) => {
    if (state.gameOver) return;
    const tile = screenToTile(evt);
    if (!tile) return;
    if (!canBuildAt(tile.c, tile.r)) {
      hintText.textContent = "Cannot build there. Choose an open grass tile.";
      return;
    }
    if (state.gold < TOWER_COST) {
      hintText.textContent = `Need ${TOWER_COST} gold to build an Archer Tower.`;
      return;
    }
    state.gold -= TOWER_COST;
    state.towers.push({
      c: tile.c,
      r: tile.r,
      x: tile.c * TILE + TILE / 2,
      y: tile.r * TILE + TILE / 2,
      range: 64,
      cooldown: 0,
      fireRate: 0.75,
    });
    spawnParticles(tile.c * TILE + 8, tile.r * TILE + 8, "#d9c39b", 8);
    hintText.textContent = "Archer Tower built! Ready to defend the gatehouse.";
    updateHUD();
  });

  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 12 + Math.random() * 28;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 8,
        life: 0.35 + Math.random() * 0.25,
        color,
      });
    }
  }

  // Main simulation update
  function update(dt) {
    state.time += dt;

    // Spawn enemies from queue
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const next = state.spawnQueue.shift();
        const start = ROUTES[next.routeIdx][0];
        state.enemies.push({
          routeIdx: next.routeIdx,
          wpIdx: 1,
          x: start.c * TILE + TILE / 2,
          y: start.r * TILE + TILE / 2,
          hp: next.hp,
          maxHp: next.maxHp,
          speed: next.speed,
          reward: next.reward,
          bobOffset: Math.random() * Math.PI * 2,
        });
        state.spawnTimer = 0.75;
      }
    }

    // Move enemies along routes
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      const route = ROUTES[e.routeIdx];
      const target = route[e.wpIdx];
      const tx = target.c * TILE + TILE / 2;
      const ty = target.r * TILE + TILE / 2;
      const dx = tx - e.x;
      const dy = ty - e.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= e.speed * dt + 1) {
        e.x = tx;
        e.y = ty;
        e.wpIdx += 1;
        if (e.wpIdx >= route.length) {
          state.enemies.splice(i, 1);
          state.hp = Math.max(0, state.hp - 1);
          spawnParticles(e.x, e.y, "#c9473a", 10);
          if (state.hp === 0) {
            state.gameOver = true;
            hintText.textContent = "The castle gate has fallen! Press Reset to play again.";
          }
          updateHUD();
        }
      } else {
        e.x += (dx / dist) * e.speed * dt;
        e.y += (dy / dist) * e.speed * dt;
      }
    }

    // Tower targeting and firing
    for (const t of state.towers) {
      t.cooldown -= dt;
      if (t.cooldown > 0) continue;

      let target = null;
      let bestDist = t.range;
      for (const e of state.enemies) {
        const d = Math.hypot(e.x - t.x, e.y - t.y);
        if (d <= bestDist) {
          bestDist = d;
          target = e;
        }
      }
      if (target) {
        t.cooldown = t.fireRate;
        const dx = target.x - t.x;
        const dy = target.y - (t.y - 6);
        const len = Math.hypot(dx, dy) || 1;
        state.projectiles.push({
          x: t.x,
          y: t.y - 6,
          vx: (dx / len) * 165,
          vy: (dy / len) * 165,
          damage: 14,
          target,
        });
      }
    }

    // Update arrows
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const p = state.projectiles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.x < 0 || p.x > canvas.width || p.y < 0 || p.y > canvas.height) {
        state.projectiles.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let j = state.enemies.length - 1; j >= 0; j--) {
        const e = state.enemies[j];
        if (Math.hypot(e.x - p.x, e.y - p.y) < 7) {
          e.hp -= p.damage;
          spawnParticles(p.x, p.y, "#f3e8d2", 3);
          hit = true;
          if (e.hp <= 0) {
            state.gold += e.reward;
            spawnParticles(e.x, e.y, "#6ec24f", 8);
            state.enemies.splice(j, 1);
            updateHUD();
          }
          break;
        }
      }
      if (hit) state.projectiles.splice(i, 1);
    }

    // Particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 45 * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
  }

  // ===== PIXEL-ART RENDERING =====

  function drawGrassAndRoads() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = c * TILE;
        const y = r * TILE;
        const key = `${c},${r}`;
        const h = hash(c, r);

        if (roadTiles.has(key)) {
          // Dirt road with subtle pebble texture
          ctx.fillStyle = (c + r) % 2 === 0 ? "#b89668" : "#ad8b5e";
          ctx.fillRect(x, y, TILE, TILE);
          if (h > 0.65) {
            ctx.fillStyle = "#8c6d47";
            ctx.fillRect(x + 3, y + 5, 2, 2);
            ctx.fillRect(x + 11, y + 10, 2, 1);
          } else if (h < 0.25) {
            ctx.fillStyle = "#cbb084";
            ctx.fillRect(x + 6, y + 3, 2, 1);
          }
          // Road edges
          ctx.fillStyle = "#8c6d47";
          if (!roadTiles.has(`${c},${r - 1}`)) ctx.fillRect(x, y, TILE, 1);
          if (!roadTiles.has(`${c},${r + 1}`)) ctx.fillRect(x, y + TILE - 1, TILE, 1);
        } else {
          // Clean checkerboard pixel grass
          ctx.fillStyle = (c + r) % 2 === 0 ? "#5f9642" : "#588c3d";
          ctx.fillRect(x, y, TILE, TILE);
          // Subtle grass blades & wildflowers
          if (h > 0.78) {
            ctx.fillStyle = "#73ad50";
            ctx.fillRect(x + 4, y + 6, 1, 2);
            ctx.fillRect(x + 10, y + 11, 1, 2);
          } else if (h < 0.08 && c > 5 && c < 28) {
            ctx.fillStyle = h < 0.04 ? "#f5e36e" : "#f2f0e6";
            ctx.fillRect(x + 7, y + 7, 2, 2);
          }
        }
      }
    }

    // Enemy spawn entry markers on the right edge
    [4, 13].forEach((r) => {
      const y = r * TILE;
      ctx.fillStyle = "#5c3f28";
      ctx.fillRect(31 * TILE + 8, y + 1, 8, TILE - 2);
      ctx.fillStyle = "#c9473a";
      ctx.fillRect(31 * TILE + 12, y + 4, 2, 8);
    });
  }

  function drawCastle() {
    // Stone courtyard floor (cols 0-4)
    for (let r = 2; r < ROWS - 2; r++) {
      for (let c = 0; c < 5; c++) {
        const x = c * TILE;
        const y = r * TILE;
        ctx.fillStyle = (c + r) % 2 === 0 ? "#85898f" : "#7a7e84";
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = "#62666c";
        ctx.fillRect(x, y + TILE - 1, TILE, 1);
      }
    }

    // Outer curtain wall (col 5)
    for (let r = 1; r < ROWS - 1; r++) {
      const x = 5 * TILE;
      const y = r * TILE;
      if (r === 9) continue; // Gatehouse opening
      ctx.fillStyle = "#9ca2aa";
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = "#b8bec6";
      ctx.fillRect(x, y, 4, TILE);
      ctx.fillStyle = "#656a72";
      ctx.fillRect(x + TILE - 3, y, 3, TILE);
      // Battlement crenels
      ctx.fillStyle = "#595e66";
      ctx.fillRect(x + 4, y + 2, 6, 4);
      ctx.fillRect(x + 4, y + 10, 6, 4);
    }

    // Top & bottom wall borders
    ctx.fillStyle = "#7c828a";
    ctx.fillRect(0, TILE, 6 * TILE, 12);
    ctx.fillRect(0, (ROWS - 2) * TILE + 4, 6 * TILE, 12);

    // Gatehouse arch at row 9, col 5
    const gx = 5 * TILE;
    const gy = 9 * TILE;
    ctx.fillStyle = "#545961";
    ctx.fillRect(gx, gy - 4, TILE, TILE + 8);
    ctx.fillStyle = "#3b281c";
    ctx.fillRect(gx + 2, gy + 1, TILE - 2, TILE - 2);
    // Iron portcullis bars
    ctx.fillStyle = "#2b2b2e";
    for (let bx = 4; bx < TILE - 2; bx += 4) {
      ctx.fillRect(gx + bx, gy + 1, 2, TILE - 2);
    }
    ctx.fillRect(gx + 2, gy + 5, TILE - 4, 2);
    ctx.fillRect(gx + 2, gy + 10, TILE - 4, 2);

    // Main Castle Keep (cols 0-2, rows 6-11)
    const kx = 8;
    const ky = 6 * TILE;
    ctx.fillStyle = "#6d737b";
    ctx.fillRect(kx, ky, 44, 96);
    ctx.fillStyle = "#9aa1a9";
    ctx.fillRect(kx + 2, ky + 2, 40, 88);
    // Roof / crenellations
    ctx.fillStyle = "#4f545c";
    for (let cy = ky; cy < ky + 96; cy += 12) {
      ctx.fillRect(kx + 42, cy, 4, 6);
    }
    // Keep windows
    ctx.fillStyle = "#2b221e";
    ctx.fillRect(kx + 12, ky + 18, 6, 10);
    ctx.fillRect(kx + 12, ky + 66, 6, 10);
    ctx.fillStyle = "#f2c14e";
    ctx.fillRect(kx + 14, ky + 22, 2, 4);
    ctx.fillRect(kx + 14, ky + 70, 2, 4);
    // Keep royal door
    ctx.fillStyle = "#5b3b24";
    ctx.fillRect(kx + 32, ky + 40, 10, 16);

    // Corner Towers
    drawCastleTower(5 * TILE - 4, 1 * TILE - 2);
    drawCastleTower(5 * TILE - 4, (ROWS - 2) * TILE - 6);

    // Flickering gatehouse torches
    drawTorch(gx + 2, gy - 6);
    drawTorch(gx + 2, gy + TILE + 4);
  }

  function drawCastleTower(x, y) {
    ctx.fillStyle = "#656a72";
    ctx.fillRect(x, y, 22, 22);
    ctx.fillStyle = "#aeb4bc";
    ctx.fillRect(x + 2, y + 2, 18, 18);
    ctx.fillStyle = "#4d5259";
    ctx.fillRect(x + 5, y + 5, 12, 12);
    // Animated crimson banner
    const wave = Math.sin(state.time * 5 + y) > 0 ? 1 : 0;
    ctx.fillStyle = "#3b281c";
    ctx.fillRect(x + 10, y - 10, 2, 14);
    ctx.fillStyle = "#c93b2e";
    ctx.fillRect(x + 12, y - 10, 8, 5);
    ctx.fillRect(x + 19, y - 10 + wave, 2, 4);
  }

  function drawTorch(x, y) {
    const flicker = Math.sin(state.time * 14 + y) > 0 ? 0 : 1;
    ctx.fillStyle = "#4a321f";
    ctx.fillRect(x, y, 2, 5);
    ctx.fillStyle = "#ff9d2e";
    ctx.fillRect(x - 1, y - 3 + flicker, 4, 3);
    ctx.fillStyle = "#ffe869";
    ctx.fillRect(x, y - 2 + flicker, 2, 2);
  }

  function drawTree(t) {
    const x = t.c * TILE;
    const y = t.r * TILE;
    const sway = Math.round(Math.sin(state.time * 2 + t.c) * 0.6);

    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(x + 3, y + 12, 10, 3);
    // Trunk
    ctx.fillStyle = "#614128";
    ctx.fillRect(x + 6, y + 9, 4, 6);

    if (t.type === "pine") {
      ctx.fillStyle = "#2b592c";
      ctx.fillRect(x + 2 + sway, y + 6, 12, 4);
      ctx.fillRect(x + 4 + sway, y + 2, 8, 5);
      ctx.fillStyle = "#3c7838";
      ctx.fillRect(x + 5 + sway, y - 1, 6, 4);
      ctx.fillRect(x + 3 + sway, y + 6, 6, 2);
    } else {
      ctx.fillStyle = "#2f6b2f";
      ctx.fillRect(x + 2 + sway, y + 2, 12, 8);
      ctx.fillStyle = "#448a3b";
      ctx.fillRect(x + 3 + sway, y, 10, 6);
      ctx.fillStyle = "#5aa84a";
      ctx.fillRect(x + 4 + sway, y + 1, 4, 3);
    }
  }

  function drawDecoration(d) {
    const x = d.c * TILE;
    const y = d.r * TILE;
    switch (d.kind) {
      case "bale":
        ctx.fillStyle = "#c99f3c";
        ctx.fillRect(x + 3, y + 5, 10, 8);
        ctx.fillStyle = "#e3c162";
        ctx.fillRect(x + 4, y + 6, 8, 3);
        ctx.fillStyle = "#7a5b24";
        ctx.fillRect(x + 6, y + 5, 1, 8);
        ctx.fillRect(x + 9, y + 5, 1, 8);
        break;
      case "barrel":
        ctx.fillStyle = "#6b472a";
        ctx.fillRect(x + 5, y + 5, 6, 8);
        ctx.fillStyle = "#3b3a3a";
        ctx.fillRect(x + 5, y + 7, 6, 1);
        ctx.fillRect(x + 5, y + 10, 6, 1);
        break;
      case "signpost":
        ctx.fillStyle = "#5c3d26";
        ctx.fillRect(x + 7, y + 4, 2, 10);
        ctx.fillStyle = "#9c7046";
        ctx.fillRect(x + 3, y + 5, 10, 4);
        break;
      case "rock":
        ctx.fillStyle = "#6f747a";
        ctx.fillRect(x + 3, y + 7, 10, 6);
        ctx.fillStyle = "#90969e";
        ctx.fillRect(x + 4, y + 6, 6, 3);
        break;
      case "fence":
        ctx.fillStyle = "#704d30";
        ctx.fillRect(x + 2, y + 7, 2, 7);
        ctx.fillRect(x + 12, y + 7, 2, 7);
        ctx.fillRect(x, y + 9, TILE, 2);
        ctx.fillRect(x, y + 12, TILE, 1);
        break;
      case "enemyBanner": {
        const wave = Math.sin(state.time * 6 + d.r) > 0 ? 1 : 0;
        ctx.fillStyle = "#38251a";
        ctx.fillRect(x + 7, y + 1, 2, 14);
        ctx.fillStyle = "#8f2424";
        ctx.fillRect(x + 9, y + 2, 6, 6);
        ctx.fillStyle = "#e06c58";
        ctx.fillRect(x + 11, y + 4, 2, 2);
        ctx.fillStyle = "#6e1b1b";
        ctx.fillRect(x + 14, y + 2 + wave, 1, 5);
        break;
      }
      case "stake":
        ctx.fillStyle = "#5e4028";
        ctx.fillRect(x + 5, y + 5, 2, 9);
        ctx.fillRect(x + 9, y + 7, 2, 7);
        ctx.fillStyle = "#875f3e";
        ctx.fillRect(x + 5, y + 4, 2, 2);
        break;
    }
  }

  function drawTower(t) {
    const x = t.c * TILE;
    const y = t.r * TILE;
    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(x + 2, y + 13, 12, 3);
    // Wooden & stone archer tower
    ctx.fillStyle = "#6b7078";
    ctx.fillRect(x + 3, y + 5, 10, 9);
    ctx.fillStyle = "#9aa0a8";
    ctx.fillRect(x + 4, y + 6, 8, 7);
    ctx.fillStyle = "#7a4e2d";
    ctx.fillRect(x + 2, y + 2, 12, 4);
    ctx.fillStyle = "#3b5e8f";
    ctx.fillRect(x + 6, y - 1, 4, 3);
  }

  function drawEnemy(e) {
    const bob = Math.round(Math.sin(state.time * 10 + e.bobOffset));
    const x = Math.round(e.x);
    const y = Math.round(e.y) + bob;
    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(x - 4, y + 4 - bob, 8, 2);
    // Goblin footman sprite
    ctx.fillStyle = "#4d7c34";
    ctx.fillRect(x - 3, y - 5, 6, 4); // head
    ctx.fillStyle = "#8a2b2b";
    ctx.fillRect(x - 4, y - 1, 8, 5); // tunic
    ctx.fillStyle = "#2b241d";
    ctx.fillRect(x - 3, y + 4, 2, 2);
    ctx.fillRect(x + 1, y + 4, 2, 2);
    // Tiny HP bar
    const ratio = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = "#1c1916";
    ctx.fillRect(x - 5, y - 9, 10, 2);
    ctx.fillStyle = ratio > 0.45 ? "#6be053" : "#e05343";
    ctx.fillRect(x - 5, y - 9, Math.ceil(10 * ratio), 2);
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawGrassAndRoads();
    drawCastle();
    DECORATIONS.forEach(drawDecoration);
    TREES.forEach(drawTree);

    // Placement highlight
    if (state.hoverTile && !state.gameOver) {
      const { c, r } = state.hoverTile;
      const valid = canBuildAt(c, r) && state.gold >= TOWER_COST;
      ctx.fillStyle = valid ? "rgba(122, 230, 102, 0.35)" : "rgba(220, 70, 60, 0.35)";
      ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
      ctx.strokeStyle = valid ? "#b9ffad" : "#ff9b94";
      ctx.lineWidth = 1;
      ctx.strokeRect(c * TILE + 0.5, r * TILE + 0.5, TILE - 1, TILE - 1);
      if (valid) {
        ctx.beginPath();
        ctx.arc(c * TILE + 8, r * TILE + 8, 64, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.18)";
        ctx.stroke();
      }
    }

    state.towers.forEach(drawTower);
    state.enemies.forEach(drawEnemy);

    // Arrows
    ctx.fillStyle = "#f7eed6";
    for (const p of state.projectiles) {
      ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 2);
    }

    // Particles
    for (const pt of state.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 2, 2);
    }
  }

  // ===== MAIN GAME LOOP =====
  let lastTime = performance.now();
  let fpsTimer = 0;
  let frames = 0;

  function gameLoop(now) {
    const rawDt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (!state.paused && !state.gameOver) {
      update(rawDt * state.speed);
    }
    render();

    // Update FPS display twice per second
    frames += 1;
    fpsTimer += rawDt;
    if (fpsTimer >= 0.5) {
      fpsEl.textContent = Math.round(frames / fpsTimer);
      frames = 0;
      fpsTimer = 0;
    }

    requestAnimationFrame(gameLoop);
  }

  updateHUD();
  requestAnimationFrame(gameLoop);
})();
