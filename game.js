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
  const mainMenu = document.getElementById("mainMenu");
  const gameScreen = document.getElementById("gameScreen");
  const menuBg = document.getElementById("menuBg");
  const menuCtx = menuBg.getContext("2d");
  menuCtx.imageSmoothingEnabled = false;

  const playBtn = document.getElementById("playBtn");
  const levelsBtn = document.getElementById("levelsBtn");
  const instructionsBtn = document.getElementById("instructionsBtn");
  const soundBtn = document.getElementById("soundBtn");
  const exitBtn = document.getElementById("exitBtn");
  const menuReturnBtn = document.getElementById("menuReturnBtn");
  const selectedLevelLabel = document.getElementById("selectedLevelLabel");
  const levelCards = document.querySelectorAll(".level-card");

  const sfxToggle = document.getElementById("sfxToggle");
  const sfxVolume = document.getElementById("sfxVolume");
  const sfxVolText = document.getElementById("sfxVolText");
  const musicToggle = document.getElementById("musicToggle");
  const musicVolume = document.getElementById("musicVolume");
  const musicVolText = document.getElementById("musicVolText");
  const testSoundBtn = document.getElementById("testSoundBtn");

  const levelEl = document.getElementById("levelValue");
  const hpEl = document.getElementById("hpValue");
  const goldEl = document.getElementById("goldValue");
  const scoreEl = document.getElementById("scoreValue");
  const waveEl = document.getElementById("waveValue");
  const enemyCountEl = document.getElementById("enemyCountValue");
  const timerEl = document.getElementById("timerValue");
  const fpsEl = document.getElementById("fpsValue");
  const statusBadge = document.getElementById("statusBadge");
  const hintText = document.getElementById("hintText");
  const waveBtn = document.getElementById("waveBtn");
  const routesBtn = document.getElementById("routesBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  let showRoutes = true;
  const speedBtn = document.getElementById("speedBtn");
  const resetBtn = document.getElementById("resetBtn");
  const defeatOverlay = document.getElementById("defeatOverlay");
  const defeatStats = document.getElementById("defeatStats");
  const retryBtn = document.getElementById("retryBtn");
  const defeatMenuBtn = document.getElementById("defeatMenuBtn");
  const victoryOverlay = document.getElementById("victoryOverlay");
  const victoryStars = document.getElementById("victoryStars");
  const victoryStats = document.getElementById("victoryStats");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const victoryReplayBtn = document.getElementById("victoryReplayBtn");
  const victoryMenuBtn = document.getElementById("victoryMenuBtn");
  const pauseOverlay = document.getElementById("pauseOverlay");
  const resumeBtn = document.getElementById("resumeBtn");
  const pauseRestartBtn = document.getElementById("pauseRestartBtn");
  const pauseMenuBtn = document.getElementById("pauseMenuBtn");
  const tutorialBanner = document.getElementById("tutorialBanner");
  const tutorialText = document.getElementById("tutorialText");
  const tutorialSkipBtn = document.getElementById("tutorialSkipBtn");
  const buildBtns = document.querySelectorAll(".build-btn");

  let tutorialStep = 0; // 0=routes, 1=tower, 2=road defense, 3=send wave, 4=done
  let tutorialDismissed = false;

  function clearTutorialHighlights() {
    document.querySelectorAll(".tutorial-highlight").forEach((el) => {
      el.classList.remove("tutorial-highlight");
    });
  }

  function updateTutorialUI() {
    clearTutorialHighlights();
    if (selectedLevel !== 1 || tutorialDismissed || state.gameOver) {
      tutorialBanner.classList.add("hidden");
      return;
    }
    tutorialBanner.classList.remove("hidden");

    if (tutorialStep === 0) {
      tutorialText.textContent = "Step 1/4: Study the glowing dotted enemy routes leading to your castle. Click 'Arrow Tower' to begin!";
      document.querySelector('[data-structure="tower"]')?.classList.add("tutorial-highlight");
    } else if (tutorialStep === 1) {
      tutorialText.textContent = "Step 2/4: Click any open green meadow plot near a bridge or road to place an Arrow Tower (40g).";
      document.querySelector('[data-structure="tower"]')?.classList.add("tutorial-highlight");
    } else if (tutorialStep === 2) {
      tutorialText.textContent = "Step 3/4: Check your Gold in the top HUD, then select Spike Trap (20g) or Stone Barrier (25g) and place it on a dirt road.";
      document.querySelector('[data-structure="trap"]')?.classList.add("tutorial-highlight");
    } else if (tutorialStep === 3) {
      tutorialText.textContent = "Step 4/4: Great defense! Click 'Send Wave' to unleash basic enemies and protect the central castle.";
      waveBtn.classList.add("tutorial-highlight");
    } else if (tutorialStep === 4) {
      tutorialText.textContent = "Defend the castle! Beat Wave 2 with your towers, traps & gold management. Press 'Send Wave' anytime.";
    } else {
      tutorialText.textContent = "Tutorial Complete! You mastered Castle Planner. Try harder waves or switch to Level 2 from the Menu!";
    }
  }

  tutorialSkipBtn.addEventListener("click", () => {
    tutorialDismissed = true;
    clearTutorialHighlights();
    tutorialBanner.classList.add("hidden");
  });

  // Defensive structure definitions (base Level 1 costs)
  const STRUCTURES = {
    tower: { name: "Arrow Tower", cost: 40, placeOn: "grass" },
    wall: { name: "Defensive Wall", cost: 15, placeOn: "grass" },
    barrier: { name: "Stone Barrier", cost: 25, placeOn: "road" },
    trap: { name: "Spike Trap", cost: 20, placeOn: "road" },
  };
  let selectedStructure = "tower";

  // Level-based structure cost multiplier (Level 2+ is strictly more expensive)
  function getStructureCost(type) {
    const base = STRUCTURES[type]?.cost || 0;
    if (selectedLevel === 2) return Math.round(base * 1.35);
    if (selectedLevel === 3) return Math.round(base * 1.45);
    return base;
  }

  buildBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      buildBtns.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedStructure = btn.dataset.structure;
      const def = STRUCTURES[selectedStructure];
      const cost = getStructureCost(selectedStructure);
      playTone(480, 0.05, "triangle", 0.08);
      hintText.textContent = `Selected ${def.name} (${cost}g) — place on valid ${def.placeOn} tiles.`;
      if (selectedLevel === 1 && tutorialStep === 0 && selectedStructure === "tower") {
        tutorialStep = 1;
        updateTutorialUI();
      }
    });
  });

  // Level presets (balanced for fair medium difficulty)
  const LEVELS = {
    1: { name: "Green Meadow", gold: 160, hp: 20, speedBonus: 0, hpScale: 1.0, maxWaves: 3, timeLimit: 180 },
    2: { name: "Whispering Woods", gold: 140, hp: 18, speedBonus: 6, hpScale: 1.15, maxWaves: 4, timeLimit: 240 },
    3: { name: "Iron Citadel", gold: 120, hp: 16, speedBonus: 10, hpScale: 1.35, maxWaves: 5, timeLimit: 300 },
  };
  let selectedLevel = 1;
  let inMenu = true;

  // Lightweight Web Audio API sound effects
  let audioCtx = null;
  function playTone(freq, duration, type = "square", gainScale = 0.12) {
    if (!sfxToggle.checked) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const vol = (Number(sfxVolume.value) / 100) * gainScale;
      gain.gain.setValueAtTime(vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {
      // Audio unavailable
    }
  }

  // Modal helpers
  function openModal(id) {
    playTone(520, 0.06, "triangle", 0.1);
    document.getElementById(id).classList.remove("hidden");
  }
  function closeModal(id) {
    playTone(360, 0.05, "triangle", 0.08);
    document.getElementById(id).classList.add("hidden");
  }

  document.querySelectorAll(".modal-close").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });

  levelsBtn.addEventListener("click", () => openModal("levelsModal"));
  instructionsBtn.addEventListener("click", () => openModal("instructionsModal"));
  soundBtn.addEventListener("click", () => openModal("soundModal"));
  exitBtn.addEventListener("click", () => openModal("exitModal"));
  testSoundBtn.addEventListener("click", () => playTone(660, 0.14, "square", 0.12));

  sfxVolume.addEventListener("input", () => {
    sfxVolText.textContent = `${sfxVolume.value}%`;
  });
  musicVolume.addEventListener("input", () => {
    musicVolText.textContent = `${musicVolume.value}%`;
  });

  levelCards.forEach((card) => {
    card.addEventListener("click", () => {
      levelCards.forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      selectedLevel = Number(card.dataset.level);
      const lvl = LEVELS[selectedLevel];
      selectedLevelLabel.textContent = `Selected: Level ${selectedLevel} — ${lvl.name}`;
      playTone(440 + selectedLevel * 80, 0.08, "triangle", 0.1);
    });
  });

  playBtn.addEventListener("click", () => {
    playTone(580, 0.12, "square", 0.12);
    inMenu = false;
    mainMenu.classList.add("hidden");
    gameScreen.classList.remove("hidden");
    resetGame();
  });

  menuReturnBtn.addEventListener("click", () => {
    playTone(380, 0.08, "triangle", 0.1);
    inMenu = true;
    gameScreen.classList.add("hidden");
    mainMenu.classList.remove("hidden");
  });

  // Animated Menu Background (clouds, medieval castle silhouette, waving flags)
  const menuClouds = [
    { x: 40, y: 34, w: 66, h: 16, spd: 8 },
    { x: 210, y: 22, w: 84, h: 18, spd: 6 },
    { x: 390, y: 48, w: 58, h: 14, spd: 10 },
    { x: 120, y: 74, w: 52, h: 12, spd: 7 },
    { x: 310, y: 80, w: 72, h: 15, spd: 5 },
  ];

  function drawMenuFlag(x, y, color, time, phase) {
    const wave = Math.sin(time * 5 + phase) > 0 ? 1 : 0;
    menuCtx.fillStyle = "#2b1d14";
    menuCtx.fillRect(x, y, 2, 22);
    menuCtx.fillStyle = color;
    menuCtx.fillRect(x + 2, y + 1, 14, 7);
    menuCtx.fillRect(x + 15, y + 1 + wave, 4, 6);
    menuCtx.fillStyle = "#f2c14e";
    menuCtx.fillRect(x + 6, y + 3, 4, 3);
  }

  function renderMenuBackground(dt) {
    const t = performance.now() / 1000;
    const W = menuBg.width;
    const H = menuBg.height;

    // Sky gradient bands (clean pixel sunset)
    menuCtx.fillStyle = "#1f2a44";
    menuCtx.fillRect(0, 0, W, 62);
    menuCtx.fillStyle = "#364466";
    menuCtx.fillRect(0, 62, W, 48);
    menuCtx.fillStyle = "#695c73";
    menuCtx.fillRect(0, 110, W, 38);
    menuCtx.fillStyle = "#b57452";
    menuCtx.fillRect(0, 148, W, 34);
    menuCtx.fillStyle = "#e0a458";
    menuCtx.fillRect(0, 182, W, 32);

    // Warm sun behind hills
    menuCtx.fillStyle = "#f7d581";
    menuCtx.fillRect(234, 152, 44, 44);
    menuCtx.fillStyle = "#fff0bf";
    menuCtx.fillRect(240, 158, 32, 32);

    // Animated drifting clouds
    for (const c of menuClouds) {
      c.x += c.spd * dt;
      if (c.x > W + 20) c.x = -c.w - 20;
      const cx = Math.round(c.x);
      menuCtx.fillStyle = "rgba(255, 244, 224, 0.72)";
      menuCtx.fillRect(cx, c.y + 4, c.w, c.h - 4);
      menuCtx.fillRect(cx + 10, c.y, c.w - 20, 6);
      menuCtx.fillStyle = "rgba(219, 195, 178, 0.45)";
      menuCtx.fillRect(cx + 4, c.y + c.h - 3, c.w - 8, 3);
    }

    // Distant hills
    menuCtx.fillStyle = "#3d4d3e";
    menuCtx.fillRect(0, 198, W, 90);
    menuCtx.fillRect(40, 186, 120, 18);
    menuCtx.fillRect(320, 182, 160, 22);

    // Ground meadow
    menuCtx.fillStyle = "#2d4029";
    menuCtx.fillRect(0, 226, W, 62);

    // Grand medieval castle silhouette (left & right towers + keep)
    const castleX = 76;
    const castleY = 122;
    // Curtain walls
    menuCtx.fillStyle = "#3e424a";
    menuCtx.fillRect(castleX, castleY + 56, 360, 56);
    menuCtx.fillStyle = "#525761";
    menuCtx.fillRect(castleX + 4, castleY + 60, 352, 48);
    // Battlements
    for (let bx = castleX; bx < castleX + 360; bx += 16) {
      menuCtx.fillStyle = "#3e424a";
      menuCtx.fillRect(bx, castleY + 48, 8, 8);
    }

    // Left outer tower
    menuCtx.fillStyle = "#373b42";
    menuCtx.fillRect(castleX - 18, castleY + 12, 46, 100);
    menuCtx.fillStyle = "#4d525c";
    menuCtx.fillRect(castleX - 14, castleY + 16, 38, 96);
    // Right outer tower
    menuCtx.fillStyle = "#373b42";
    menuCtx.fillRect(castleX + 332, castleY + 12, 46, 100);
    menuCtx.fillStyle = "#4d525c";
    menuCtx.fillRect(castleX + 336, castleY + 16, 38, 96);

    // Central keep
    menuCtx.fillStyle = "#32363d";
    menuCtx.fillRect(castleX + 132, castleY - 22, 96, 134);
    menuCtx.fillStyle = "#4a4f59";
    menuCtx.fillRect(castleX + 136, castleY - 18, 88, 128);
    // Keep arched gate
    menuCtx.fillStyle = "#1c1815";
    menuCtx.fillRect(castleX + 166, castleY + 76, 28, 36);
    // Warm lit castle windows
    const glow = Math.sin(t * 4) > 0 ? "#ffd966" : "#f2b844";
    menuCtx.fillStyle = glow;
    menuCtx.fillRect(castleX + 150, castleY + 8, 8, 14);
    menuCtx.fillRect(castleX + 202, castleY + 8, 8, 14);
    menuCtx.fillRect(castleX + 176, castleY + 28, 8, 14);
    menuCtx.fillRect(castleX + 2, castleY + 42, 6, 10);
    menuCtx.fillRect(castleX + 352, castleY + 42, 6, 10);

    // Animated flags on towers and keep
    drawMenuFlag(castleX + 4, castleY - 10, "#c93b2e", t, 0);
    drawMenuFlag(castleX + 179, castleY - 44, "#c93b2e", t, 1.5);
    drawMenuFlag(castleX + 354, castleY - 10, "#c93b2e", t, 3.0);
  }

  // Deterministic pseudo-random helper for stable pixel-art texture
  function hash(x, y) {
    let n = x * 374761393 + y * 668265263;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  }

  // Three distinct enemy entry routes converging at the central castle (Level 1)
  const LEVEL_1_ROUTES = [
    [
      { c: 0, r: 9 },
      { c: 4, r: 9 },
      { c: 6, r: 6 },
      { c: 11, r: 6 },
      { c: 11, r: 9 },
      { c: 14, r: 9 },
    ],
    [
      { c: 31, r: 3 },
      { c: 27, r: 3 },
      { c: 25, r: 6 },
      { c: 20, r: 6 },
      { c: 20, r: 8 },
      { c: 17, r: 8 },
    ],
    [
      { c: 31, r: 14 },
      { c: 26, r: 14 },
      { c: 24, r: 12 },
      { c: 20, r: 12 },
      { c: 20, r: 9 },
      { c: 17, r: 9 },
    ],
  ];

  // Four winding, less predictable enemy routes (Level 2: Whispering Woods)
  const LEVEL_2_ROUTES = [
    [
      { c: 0, r: 3 },
      { c: 5, r: 3 },
      { c: 5, r: 6 },
      { c: 11, r: 6 },
      { c: 11, r: 9 },
      { c: 14, r: 9 },
    ],
    [
      { c: 0, r: 14 },
      { c: 6, r: 14 },
      { c: 6, r: 11 },
      { c: 11, r: 11 },
      { c: 11, r: 9 },
      { c: 14, r: 9 },
    ],
    [
      { c: 31, r: 3 },
      { c: 26, r: 3 },
      { c: 26, r: 5 },
      { c: 20, r: 5 },
      { c: 20, r: 8 },
      { c: 17, r: 8 },
    ],
    [
      { c: 31, r: 14 },
      { c: 26, r: 14 },
      { c: 26, r: 12 },
      { c: 20, r: 12 },
      { c: 20, r: 9 },
      { c: 17, r: 9 },
    ],
  ];

  // Interactive environmental switches (Level 2: Whispering Woods)
  let switches = [];
  function resetSwitches() {
    if (selectedLevel === 2) {
      switches = [
        { id: "westBridge", c: 10, r: 8, active: false, label: "West Bridge Raised" },
        { id: "eastGate",   c: 21, r: 7, active: false, label: "East Iron Gate Closed" },
      ];
    } else {
      switches = [];
    }
  }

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

  function rebuildMapForLevel(lvlNum) {
    ROUTES = lvlNum >= 2 ? LEVEL_2_ROUTES : LEVEL_1_ROUTES;
    roadTiles.clear();
    ROUTES.forEach((route) => {
      for (let i = 0; i < route.length - 1; i++) {
        markRoadSegment(route[i], route[i + 1]);
      }
    });
  }
  let ROUTES = LEVEL_1_ROUTES;
  rebuildMapForLevel(1);

  // Winding rivers on the West and East flanks of the central castle
  const riverTiles = new Set();
  for (let r = 0; r < ROWS; r++) {
    const westCol = r < 5 ? 8 : r < 11 ? 9 : 8;
    const eastCol = r < 6 ? 22 : r < 12 ? 23 : 22;
    riverTiles.add(`${westCol},${r}`);
    riverTiles.add(`${eastCol},${r}`);
  }

  // Clearly marked strategic buildable tower plots (choke points & bridges)
  const BUILD_PLOTS = new Set([
    // West flank
    "4,7", "6,8", "7,4", "10,4", "12,7", "12,11", "7,10", "5,11",
    // Central castle approaches
    "14,5", "17,5", "14,12", "17,12",
    // East flank
    "19,4", "21,8", "21,10", "24,4", "24,9", "25,14", "27,5", "27,12",
  ]);

  // Static trees & medieval decorations (placed carefully off roads, rivers, castle, and plots)
  const TREES = [
    { c: 1, r: 2, type: "pine" }, { c: 3, r: 1, type: "oak" }, { c: 5, r: 2, type: "pine" },
    { c: 11, r: 1, type: "oak" }, { c: 13, r: 2, type: "pine" }, { c: 18, r: 1, type: "oak" },
    { c: 20, r: 1, type: "pine" }, { c: 25, r: 1, type: "oak" }, { c: 29, r: 1, type: "pine" },
    { c: 1, r: 15, type: "oak" }, { c: 3, r: 16, type: "pine" }, { c: 6, r: 15, type: "oak" },
    { c: 11, r: 16, type: "pine" }, { c: 15, r: 16, type: "oak" }, { c: 19, r: 16, type: "pine" },
    { c: 21, r: 15, type: "oak" }, { c: 27, r: 16, type: "pine" }, { c: 30, r: 16, type: "oak" },
    { c: 2, r: 5, type: "oak" }, { c: 2, r: 12, type: "pine" },
    { c: 29, r: 8, type: "oak" }, { c: 30, r: 10, type: "pine" },
  ];

  const DECORATIONS = [
    { c: 3, r: 6, kind: "rock" },
    { c: 12, r: 3, kind: "rock" },
    { c: 16, r: 3, kind: "bale" },
    { c: 16, r: 14, kind: "barrel" },
    { c: 26, r: 8, kind: "rock" },
    { c: 28, r: 10, kind: "rock" },
    { c: 13, r: 14, kind: "signpost" },
    { c: 18, r: 3, kind: "signpost" },
    { c: 4, r: 14, kind: "fence" },
    { c: 5, r: 14, kind: "fence" },
    // Enemy entry warning banners & stakes
    { c: 1, r: 8, kind: "enemyBanner" },
    { c: 30, r: 2, kind: "enemyBanner" },
    { c: 30, r: 15, kind: "enemyBanner" },
    { c: 1, r: 10, kind: "stake" },
    { c: 30, r: 4, kind: "stake" },
    { c: 30, r: 13, kind: "stake" },
  ];

  // Central castle footprint (cols 14-17, rows 7-10)
  const blockedTiles = new Set();
  for (let r = 7; r <= 10; r++) {
    for (let c = 14; c <= 17; c++) blockedTiles.add(`${c},${r}`);
  }
  riverTiles.forEach((k) => blockedTiles.add(k));
  roadTiles.forEach((k) => blockedTiles.add(k));
  TREES.forEach((t) => blockedTiles.add(`${t.c},${t.r}`));
  DECORATIONS.forEach((d) => blockedTiles.add(`${d.c},${d.r}`));

  // Game state
  let state = {
    hp: 20,
    maxHp: 20,
    gold: 120,
    score: 0,
    wave: 0,
    paused: false,
    speed: 1,
    gameOver: false,
    destructionTimer: 0,
    hitFlash: 0,
    shakeTimer: 0,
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
    rebuildMapForLevel(selectedLevel);
    resetSwitches();
    const lvl = LEVELS[selectedLevel];
    state = {
      hp: lvl.hp,
      maxHp: lvl.hp,
      gold: lvl.gold,
      score: 0,
      wave: 0,
      paused: false,
      speed: 1,
      gameOver: false,
      victory: false,
      destructionTimer: 0,
      hitFlash: 0,
      shakeTimer: 0,
      time: 0,
      hoverTile: null,
      towers: [],
      enemies: [],
      projectiles: [],
      particles: [],
      spawnQueue: [],
      spawnTimer: 0,
    };
    defeatOverlay.classList.add("hidden");
    victoryOverlay.classList.add("hidden");
    pauseOverlay.classList.add("hidden");
    tutorialStep = 0;
    tutorialDismissed = false;
    speedBtn.textContent = "1x Speed";
    pauseBtn.textContent = "Pause";
    updateHUD();
    updateTutorialUI();
  }

  function showVictoryScreen() {
    if (state.victory) return;
    state.victory = true;
    const hpRatio = state.hp / state.maxHp;
    let stars = 1;
    if (hpRatio >= 0.8 && state.gold >= 40) stars = 3;
    else if (hpRatio >= 0.6 || state.gold >= 40) stars = 2;

    victoryStars.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
    victoryStats.textContent = `Castle HP: ${state.hp}/${state.maxHp} • Unused Gold: ${state.gold}g`;
    nextLevelBtn.style.display = selectedLevel < 3 ? "" : "none";
    victoryOverlay.classList.remove("hidden");
    playTone(660, 0.14, "triangle", 0.12);
    setTimeout(() => playTone(880, 0.22, "triangle", 0.12), 140);
    hintText.textContent = `Level ${selectedLevel} complete! Earned ${stars}/3 stars.`;
  }

  function formatTime(secs) {
    const s = Math.max(0, Math.floor(secs));
    const m = Math.floor(s / 60);
    return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  function updateHUD() {
    const lvl = LEVELS[selectedLevel];
    levelEl.textContent = selectedLevel;
    hpEl.textContent = `${state.hp}/${state.maxHp}`;
    goldEl.textContent = selectedLevel === 2 ? `${state.gold}/140` : state.gold;
    scoreEl.textContent = state.score || 0;
    waveEl.textContent = `${state.wave}/${lvl.maxWaves}`;
    enemyCountEl.textContent = state.enemies.length + state.spawnQueue.length;
    timerEl.textContent = formatTime(Math.max(0, (lvl.timeLimit || 180) - state.time));
    // Update live level-scaled costs & highlight unaffordable structures
    buildBtns.forEach((btn) => {
      const type = btn.dataset.structure;
      const def = STRUCTURES[type];
      if (!def) return;
      const cost = getStructureCost(type);
      const costEl = btn.querySelector(".b-cost");
      if (costEl) {
        costEl.textContent = `${cost}g • ${def.placeOn === "road" ? "Road" : "Grass"}`;
      }
      btn.classList.toggle("unaffordable", state.gold < cost);
    });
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

  // Enemy type archetypes with distinct speed, HP, armor, damage & gold reward
  const ENEMY_TYPES = {
    scout:   { name: "Scout",   hpMul: 0.65, spdMul: 1.50, dmg: 1, armor: 0.0, reward: 10, color: "#4e8c9e", head: "#d4b483" },
    footman: { name: "Footman", hpMul: 1.0,  spdMul: 1.0,  dmg: 1, armor: 0.0, reward: 12, color: "#8a2b2b", head: "#4d7c34" },
    armored: { name: "Armored", hpMul: 1.9,  spdMul: 0.82, dmg: 2, armor: 0.3, reward: 18, color: "#4b5d78", head: "#b8c2cc" },
    siege:   { name: "Siege",   hpMul: 3.2,  spdMul: 0.55, dmg: 3, armor: 0.2, reward: 30, color: "#6b4423", head: "#3b3a3a" },
    brute:   { name: "Brute",   hpMul: 2.1,  spdMul: 0.68, dmg: 2, armor: 0.1, reward: 20, color: "#3d3b42", head: "#7c3030" },
  };

  function startWave() {
    if (state.gameOver || state.victory) return;
    const lvl = LEVELS[selectedLevel];
    if (state.wave >= lvl.maxWaves) return;
    state.wave += 1;
    playTone(220, 0.16, "sawtooth", 0.08);
    // Level 1 uses 3 tuned progressive tutorial waves
    const count = selectedLevel === 1 ? 2 + state.wave * 2 : 4 + state.wave * 2;
    for (let i = 0; i < count; i++) {
      // Enemy AI chooses a valid attack route toward the central castle
      const routeIdx = Math.floor(Math.random() * ROUTES.length);
      let kind = "footman";
      if (selectedLevel === 1) {
        if (state.wave === 2 && i % 3 === 1) kind = "scout";
        if (state.wave >= 3 && i % 4 === 1) kind = "scout";
        if (state.wave >= 3 && i % 4 === 3) kind = "brute";
      } else {
        // Level 2 & 3 feature Scouts, Armored Soldiers & powerful Siege Units
        if (i % 4 === 0) kind = "scout";
        else if (state.wave >= 2 && i % 4 === 2) kind = "armored";
        else if (state.wave >= 3 && i === count - 1) kind = "siege";
        else if (state.wave >= 2 && i % 5 === 4) kind = "brute";
      }
      const et = ENEMY_TYPES[kind];
      const baseHp = Math.round((24 + state.wave * 10) * lvl.hpScale * et.hpMul);
      state.spawnQueue.push({
        kind,
        routeIdx,
        hp: baseHp,
        maxHp: baseHp,
        speed: (24 + lvl.speedBonus + Math.min(state.wave * 2, 16)) * et.spdMul,
        damage: et.dmg,
        reward: et.reward + Math.floor(state.wave / 2),
      });
    }
    state.spawnTimer = 0.2;
    hintText.textContent = `Wave ${state.wave}/${lvl.maxWaves} marching toward the castle!`;
    if (selectedLevel === 1 && tutorialStep === 3) {
      tutorialStep = 4;
      updateTutorialUI();
    } else if (selectedLevel === 1 && state.wave >= 2) {
      tutorialStep = 5;
      updateTutorialUI();
    }
    updateHUD();
  }

  // Controls
  waveBtn.addEventListener("click", startWave);
  routesBtn.addEventListener("click", () => {
    showRoutes = !showRoutes;
    routesBtn.textContent = showRoutes ? "Routes: ON" : "Routes: OFF";
    playTone(showRoutes ? 520 : 360, 0.05, "triangle", 0.08);
  });
  pauseBtn.addEventListener("click", () => {
    if (state.gameOver || state.victory) return;
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? "Resume" : "Pause";
    pauseOverlay.classList.toggle("hidden", !state.paused);
    updateHUD();
  });
  resumeBtn.addEventListener("click", () => {
    state.paused = false;
    pauseBtn.textContent = "Pause";
    pauseOverlay.classList.add("hidden");
    updateHUD();
  });
  pauseRestartBtn.addEventListener("click", () => {
    playTone(520, 0.08, "triangle", 0.1);
    resetGame();
  });
  pauseMenuBtn.addEventListener("click", () => {
    playTone(380, 0.08, "triangle", 0.1);
    pauseOverlay.classList.add("hidden");
    inMenu = true;
    gameScreen.classList.add("hidden");
    mainMenu.classList.remove("hidden");
  });
  speedBtn.addEventListener("click", () => {
    state.speed = state.speed === 1 ? 2 : 1;
    speedBtn.textContent = `${state.speed}x Speed`;
  });
  resetBtn.addEventListener("click", () => {
    resetGame();
    hintText.textContent = "Click a green meadow plot to place an Archer Tower (40g)";
  });
  retryBtn.addEventListener("click", () => {
    playTone(520, 0.08, "triangle", 0.1);
    resetGame();
    hintText.textContent = "Level restarted. Protect the castle!";
  });
  defeatMenuBtn.addEventListener("click", () => {
    playTone(380, 0.08, "triangle", 0.1);
    defeatOverlay.classList.add("hidden");
    inMenu = true;
    gameScreen.classList.add("hidden");
    mainMenu.classList.remove("hidden");
  });
  nextLevelBtn.addEventListener("click", () => {
    if (selectedLevel < 3) selectedLevel += 1;
    playTone(580, 0.1, "triangle", 0.1);
    selectedLevelLabel.textContent = `Selected: Level ${selectedLevel} — ${LEVELS[selectedLevel].name}`;
    resetGame();
  });
  victoryReplayBtn.addEventListener("click", () => {
    playTone(520, 0.08, "triangle", 0.1);
    resetGame();
  });
  victoryMenuBtn.addEventListener("click", () => {
    playTone(380, 0.08, "triangle", 0.1);
    victoryOverlay.classList.add("hidden");
    inMenu = true;
    gameScreen.classList.add("hidden");
    mainMenu.classList.remove("hidden");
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

  function isCastleTile(c, r) {
    return c >= 14 && c <= 17 && r >= 7 && r <= 10;
  }

  function hasStructureAt(c, r) {
    return state.towers.some((t) => t.c === c && t.r === r);
  }

  function canBuildAt(c, r, type = selectedStructure) {
    const key = `${c},${r}`;
    if (hasStructureAt(c, r)) return false;
    if (isCastleTile(c, r)) return false;
    if (riverTiles.has(key)) return false;
    if (TREES.some((t) => t.c === c && t.r === r)) return false;
    if (DECORATIONS.some((d) => d.c === c && d.r === r)) return false;

    const def = STRUCTURES[type];
    if (!def) return false;
    if (def.placeOn === "road") {
      // Road structures only go on dirt pathways (not map edge spawn tiles)
      if (c === 0 || c === COLS - 1) return false;
      return roadTiles.has(key);
    }
    // Grass structures cannot be placed on roads
    return !roadTiles.has(key);
  }

  canvas.addEventListener("mousemove", (evt) => {
    state.hoverTile = screenToTile(evt);
  });
  canvas.addEventListener("mouseleave", () => {
    state.hoverTile = null;
  });

  // Smooth touch support for mobile & tablet placement / switch toggling
  canvas.addEventListener(
    "touchstart",
    (evt) => {
      if (!evt.touches || evt.touches.length === 0) return;
      evt.preventDefault();
      const touch = evt.touches[0];
      state.hoverTile = screenToTile(touch);
      canvas.dispatchEvent(
        new MouseEvent("click", {
          clientX: touch.clientX,
          clientY: touch.clientY,
          bubbles: false,
        })
      );
    },
    { passive: false }
  );
  canvas.addEventListener(
    "touchmove",
    (evt) => {
      if (!evt.touches || evt.touches.length === 0) return;
      evt.preventDefault();
      state.hoverTile = screenToTile(evt.touches[0]);
    },
    { passive: false }
  );
  canvas.addEventListener("click", (evt) => {
    if (state.gameOver || state.victory) return;
    const tile = screenToTile(evt);
    if (!tile) return;

    // Check if clicking an interactive environmental switch (Level 2)
    const sw = switches.find((s) => s.c === tile.c && s.r === tile.r);
    if (sw) {
      sw.active = !sw.active;
      playTone(sw.active ? 620 : 340, 0.1, "square", 0.1);
      spawnParticles(sw.c * TILE + 8, sw.r * TILE + 8, "#f2c14e", 8);
      hintText.textContent = sw.active
        ? `Switch activated: ${sw.label}! Enemies slowed in that choke point.`
        : `Switch deactivated: Path reopened.`;
      return;
    }

    const def = STRUCTURES[selectedStructure];
    if (!canBuildAt(tile.c, tile.r, selectedStructure)) {
      hintText.textContent = `Invalid tile! ${def.name} must be placed on an open ${def.placeOn} tile.`;
      playTone(180, 0.08, "sawtooth", 0.07);
      return;
    }
    const cost = getStructureCost(selectedStructure);
    if (state.gold < cost) {
      hintText.textContent = `Not enough gold! Need ${cost}g for ${def.name} (you have ${state.gold}g).`;
      goldEl.classList.add("gold-flash");
      setTimeout(() => goldEl.classList.remove("gold-flash"), 450);
      playTone(200, 0.08, "square", 0.07);
      return;
    }
    state.gold -= cost;
    state.towers.push({
      type: selectedStructure,
      c: tile.c,
      r: tile.r,
      x: tile.c * TILE + TILE / 2,
      y: tile.r * TILE + TILE / 2,
      range: selectedStructure === "tower" ? 68 : 0,
      cooldown: 0,
      fireRate: 0.7,
      charges: selectedStructure === "trap" ? 3 : 0,
      hp: selectedStructure === "barrier" ? 60 : selectedStructure === "wall" ? 80 : 0,
      maxHp: selectedStructure === "barrier" ? 60 : selectedStructure === "wall" ? 80 : 0,
    });
    playTone(540, 0.08, "triangle", 0.1);
    spawnParticles(tile.c * TILE + 8, tile.r * TILE + 8, "#d9c39b", 8);
    hintText.textContent = `${def.name} placed!`;
    if (selectedLevel === 1) {
      if (tutorialStep <= 1 && selectedStructure === "tower") {
        tutorialStep = 2;
        updateTutorialUI();
      } else if (tutorialStep === 2 && (selectedStructure === "trap" || selectedStructure === "barrier")) {
        tutorialStep = 3;
        updateTutorialUI();
      }
    }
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
    if (state.hitFlash > 0) state.hitFlash = Math.max(0, state.hitFlash - dt);
    if (state.shakeTimer > 0) state.shakeTimer = Math.max(0, state.shakeTimer - dt);

    // Handle castle destruction animation before showing defeat modal
    if (state.gameOver) {
      if (state.destructionTimer > 0) {
        state.destructionTimer -= dt;
        state.shakeTimer = 0.08;
        if (Math.random() < 0.45) {
          const rx = 14 * TILE + Math.random() * 4 * TILE;
          const ry = 7 * TILE + Math.random() * 4 * TILE;
          const colors = ["#ff9d2e", "#e05343", "#595e66", "#3d3b38"];
          spawnParticles(rx, ry, colors[Math.floor(Math.random() * colors.length)], 3);
        }
        if (state.destructionTimer <= 0) {
          defeatStats.textContent = `The castle fell on Wave ${state.wave}.`;
          defeatOverlay.classList.remove("hidden");
        }
      }
      // Keep particles animating during destruction
      for (let i = state.particles.length - 1; i >= 0; i--) {
        const pt = state.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 45 * dt;
        pt.life -= dt;
        if (pt.life <= 0) state.particles.splice(i, 1);
      }
      return;
    }

    // Check countdown timer expiry (lose condition)
    const activeLvl = LEVELS[selectedLevel];
    const remaining = (activeLvl.timeLimit || 180) - state.time;
    if (!state.gameOver && !state.victory && remaining <= 0) {
      state.gameOver = true;
      state.destructionTimer = 0.2;
      defeatStats.textContent = `Time expired on Wave ${state.wave}/${activeLvl.maxWaves}!`;
      playTone(110, 0.4, "sawtooth", 0.14);
      updateHUD();
      return;
    }

    // Spawn enemies from queue
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const next = state.spawnQueue.shift();
        const start = ROUTES[next.routeIdx][0];
        state.enemies.push({
          kind: next.kind || "footman",
          routeIdx: next.routeIdx,
          wpIdx: 1,
          x: start.c * TILE + TILE / 2,
          y: start.r * TILE + TILE / 2,
          hp: next.hp,
          maxHp: next.maxHp,
          speed: next.speed,
          damage: next.damage || 1,
          reward: next.reward,
          attackTimer: 0,
          bobOffset: Math.random() * Math.PI * 2,
        });
        state.spawnTimer = 0.75;
      }
    }

    // Move enemies along routes (applying slow/damage from barriers, walls & traps)
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      const e = state.enemies[i];
      const route = ROUTES[e.routeIdx];
      const target = route[e.wpIdx];
      const tx = target.c * TILE + TILE / 2;
      const ty = target.r * TILE + TILE / 2;
      const dx = tx - e.x;
      const dy = ty - e.y;
      const dist = Math.hypot(dx, dy);

      // Compute speed multiplier, trap triggers, and barrier-attack behavior
      let speedMult = 1;
      let blockedByBarrier = null;
      for (let j = state.towers.length - 1; j >= 0; j--) {
        const s = state.towers[j];
        const sd = Math.hypot(s.x - e.x, s.y - e.y);
        if (s.type === "barrier" && sd < 10) {
          blockedByBarrier = { structure: s, index: j };
          speedMult = 0;
        } else if (s.type === "wall" && sd < 22) {
          speedMult = Math.min(speedMult, 0.72);
        } else if (s.type === "trap" && sd < 9 && s.cooldown <= 0) {
          s.cooldown = 0.6;
          s.charges -= 1;
          e.hp -= 18;
          playTone(300, 0.08, "sawtooth", 0.09);
          spawnParticles(s.x, s.y, "#d9dde0", 6);
          if (s.charges <= 0) state.towers.splice(j, 1);
          if (e.hp <= 0) {
            state.gold += e.reward;
            state.score = (state.score || 0) + e.reward * 10;
            spawnParticles(e.x, e.y, "#6ec24f", 8);
            state.enemies.splice(i, 1);
            updateHUD();
            e.dead = true;
            break;
          }
        }
      }
      if (e.dead) continue;

      // Enemy attacks blocking barrier until it breaks
      if (blockedByBarrier) {
        e.attackTimer = (e.attackTimer || 0) - dt;
        if (e.attackTimer <= 0) {
          e.attackTimer = 0.75;
          const b = blockedByBarrier.structure;
          b.hp -= e.damage * 10;
          spawnParticles(b.x, b.y, "#aeb4bc", 5);
          playTone(170, 0.06, "square", 0.06);
          if (b.hp <= 0) {
            spawnParticles(b.x, b.y, "#6c727a", 12);
            state.towers.splice(blockedByBarrier.index, 1);
          }
        }
        continue;
      }

      // Apply Level 2 environmental switch slow zones (raised bridge / closed gate)
      for (const sw of switches) {
        if (!sw.active) continue;
        if (sw.id === "westBridge" && e.x > 7.5 * TILE && e.x < 10.5 * TILE) {
          speedMult = Math.min(speedMult, 0.38);
        }
        if (sw.id === "eastGate" && e.x > 21.5 * TILE && e.x < 24.5 * TILE) {
          speedMult = Math.min(speedMult, 0.35);
        }
      }

      const step = e.speed * speedMult * dt;
      if (dist <= step + 1) {
        e.x = tx;
        e.y = ty;
        e.wpIdx += 1;
        if (e.wpIdx >= route.length) {
          state.enemies.splice(i, 1);
          state.hp = Math.max(0, state.hp - (e.damage || 1));
          state.hitFlash = 0.22;
          state.shakeTimer = 0.16;
          playTone(130, 0.14, "sawtooth", 0.14);
          spawnParticles(e.x, e.y, "#c9473a", 10);
          if (state.hp === 0) {
            state.gameOver = true;
            state.destructionTimer = 1.6;
            playTone(85, 0.5, "sawtooth", 0.18);
            spawnParticles(16 * TILE, 9 * TILE, "#ff9d2e", 24);
            spawnParticles(16 * TILE, 9 * TILE, "#6c727a", 20);
            hintText.textContent = "The castle has fallen!";
          }
          updateHUD();
        }
      } else {
        e.x += (dx / dist) * step;
        e.y += (dy / dist) * step;
      }
    }

    // Tower targeting and trap cooldowns
    for (const t of state.towers) {
      if (t.cooldown > 0) t.cooldown -= dt;
      if (t.type !== "tower") continue;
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
        playTone(680, 0.04, "triangle", 0.05);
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
          const et = ENEMY_TYPES[e.kind] || ENEMY_TYPES.footman;
          const dealt = Math.max(1, Math.round(p.damage * (1 - (et.armor || 0))));
          e.hp -= dealt;
          spawnParticles(p.x, p.y, et.armor > 0 ? "#b8d0eb" : "#f3e8d2", 3);
          hit = true;
          if (e.hp <= 0) {
            state.gold += e.reward;
            state.score = (state.score || 0) + e.reward * 10;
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

    // Check Level Completion (all waves cleared & castle survived)
    const lvl = LEVELS[selectedLevel];
    if (
      !state.gameOver &&
      !state.victory &&
      state.hp > 0 &&
      state.wave >= lvl.maxWaves &&
      state.spawnQueue.length === 0 &&
      state.enemies.length === 0
    ) {
      showVictoryScreen();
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

        if (riverTiles.has(key) && roadTiles.has(key)) {
          // Wooden plank bridge crossing the river
          ctx.fillStyle = "#3b76a8";
          ctx.fillRect(x, y, TILE, TILE);
          ctx.fillStyle = "#8a5c33";
          ctx.fillRect(x, y + 1, TILE, TILE - 2);
          ctx.fillStyle = "#6e4624";
          for (let px = 2; px < TILE; px += 4) {
            ctx.fillRect(x + px, y + 1, 1, TILE - 2);
          }
          // Bridge railings
          ctx.fillStyle = "#523218";
          ctx.fillRect(x, y, TILE, 2);
          ctx.fillRect(x, y + TILE - 2, TILE, 2);
        } else if (riverTiles.has(key)) {
          // Animated shimmering pixel river
          const shimmer = Math.sin(state.time * 3 + r * 0.8 + c) > 0.35;
          ctx.fillStyle = (r + c) % 2 === 0 ? "#3b76a8" : "#346b99";
          ctx.fillRect(x, y, TILE, TILE);
          // River banks
          ctx.fillStyle = "#7a9454";
          if (!riverTiles.has(`${c - 1},${r}`)) ctx.fillRect(x, y, 2, TILE);
          if (!riverTiles.has(`${c + 1},${r}`)) ctx.fillRect(x + TILE - 2, y, 2, TILE);
          // Water ripples
          if (shimmer) {
            ctx.fillStyle = "#6db4e0";
            ctx.fillRect(x + 4, y + ((r * 3) % 10) + 2, 6, 1);
          }
        } else if (roadTiles.has(key)) {
          // Dirt road with subtle pebble texture
          ctx.fillStyle = (c + r) % 2 === 0 ? "#c2a06f" : "#b59363";
          ctx.fillRect(x, y, TILE, TILE);
          if (h > 0.65) {
            ctx.fillStyle = "#8f6f47";
            ctx.fillRect(x + 3, y + 5, 2, 2);
            ctx.fillRect(x + 11, y + 10, 2, 1);
          } else if (h < 0.25) {
            ctx.fillStyle = "#d9c096";
            ctx.fillRect(x + 6, y + 3, 2, 1);
          }
          // Subtle road border
          ctx.fillStyle = "#8c6d47";
          if (!roadTiles.has(`${c},${r - 1}`) && !riverTiles.has(`${c},${r - 1}`)) ctx.fillRect(x, y, TILE, 1);
          if (!roadTiles.has(`${c},${r + 1}`) && !riverTiles.has(`${c},${r + 1}`)) ctx.fillRect(x, y + TILE - 1, TILE, 1);
        } else {
          // Clean checkerboard pixel grass (darker mossy palette on Level 2)
          const isWoods = selectedLevel === 2;
          const isCitadel = selectedLevel === 3;
          ctx.fillStyle = isWoods
            ? ((c + r) % 2 === 0 ? "#467537" : "#3f6b31")
            : isCitadel
            ? ((c + r) % 2 === 0 ? "#5a6650" : "#515c48")
            : ((c + r) % 2 === 0 ? "#5f9642" : "#588c3d");
          ctx.fillRect(x, y, TILE, TILE);
          if (h > 0.78) {
            ctx.fillStyle = isWoods ? "#568a44" : "#73ad50";
            ctx.fillRect(x + 4, y + 6, 1, 2);
            ctx.fillRect(x + 10, y + 11, 1, 2);
          } else if (h < 0.08 && !BUILD_PLOTS.has(key)) {
            ctx.fillStyle = h < 0.04 ? "#f5e36e" : "#f2f0e6";
            ctx.fillRect(x + 7, y + 7, 2, 2);
          }
        }

        // Clearly highlight strategic buildable areas (tower plots)
        if (BUILD_PLOTS.has(key) && !state.towers.some((t) => t.c === c && t.r === r)) {
          ctx.fillStyle = "rgba(186, 232, 130, 0.26)";
          ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
          ctx.fillStyle = "#d8f0ad";
          ctx.fillRect(x + 1, y + 1, 3, 1);
          ctx.fillRect(x + 1, y + 1, 1, 3);
          ctx.fillRect(x + TILE - 4, y + 1, 3, 1);
          ctx.fillRect(x + TILE - 2, y + 1, 1, 3);
          ctx.fillRect(x + 1, y + TILE - 2, 3, 1);
          ctx.fillRect(x + 1, y + TILE - 4, 1, 3);
          ctx.fillRect(x + TILE - 4, y + TILE - 2, 3, 1);
          ctx.fillRect(x + TILE - 2, y + TILE - 4, 1, 3);
        }
      }
    }

    // Clear enemy entry route markers on West, North-East, and South-East edges
    const pulse = Math.sin(state.time * 5) > 0 ? "#ff6b57" : "#c93b2e";
    // West entry (0, 9) -> arrow pointing right
    ctx.fillStyle = "#4d2f1d";
    ctx.fillRect(0, 9 * TILE + 1, 8, TILE - 2);
    ctx.fillStyle = pulse;
    ctx.fillRect(9, 9 * TILE + 6, 4, 4);
    ctx.fillRect(13, 9 * TILE + 7, 2, 2);

    // North-East entry (31, 3) & South-East entry (31, 14) -> arrows pointing left
    [3, 14].forEach((r) => {
      const y = r * TILE;
      ctx.fillStyle = "#4d2f1d";
      ctx.fillRect(31 * TILE + 8, y + 1, 8, TILE - 2);
      ctx.fillStyle = pulse;
      ctx.fillRect(31 * TILE + 3, y + 6, 4, 4);
      ctx.fillRect(31 * TILE + 1, y + 7, 2, 2);
    });
  }

  function drawCastle() {
    // Central Fortress: cols 14-17, rows 7-10
    const x = 14 * TILE;
    const y = 7 * TILE;
    const w = 4 * TILE;
    const h = 4 * TILE;

    // Ground shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.25)";
    ctx.fillRect(x - 2, y + h - 2, w + 6, 6);

    // Outer stone walls
    ctx.fillStyle = "#6c727a";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#9da3ab";
    ctx.fillRect(x + 3, y + 3, w - 6, h - 6);

    // Inner courtyard flagstones
    ctx.fillStyle = "#7d828a";
    ctx.fillRect(x + 9, y + 9, w - 18, h - 18);

    // Battlements along top and bottom walls
    ctx.fillStyle = "#595e66";
    for (let bx = x + 6; bx < x + w - 6; bx += 10) {
      ctx.fillRect(bx, y - 2, 6, 4);
      ctx.fillRect(bx, y + h - 2, 6, 4);
    }

    // West & East arched gatehouses
    ctx.fillStyle = "#3b281c";
    ctx.fillRect(x, 9 * TILE + 2, 7, 12);
    ctx.fillRect(x + w - 7, 8 * TILE + 4, 7, 24);
    // Iron portcullis bars
    ctx.fillStyle = "#222326";
    ctx.fillRect(x + 2, 9 * TILE + 2, 2, 12);
    ctx.fillRect(x + w - 4, 8 * TILE + 4, 2, 24);

    // Central Keep tower
    ctx.fillStyle = "#5a5f66";
    ctx.fillRect(x + 18, y + 16, 28, 32);
    ctx.fillStyle = "#aeb4bc";
    ctx.fillRect(x + 20, y + 18, 24, 28);
    // Royal blue keep roof
    ctx.fillStyle = "#335482";
    ctx.fillRect(x + 22, y + 20, 20, 14);
    ctx.fillStyle = "#4872ab";
    ctx.fillRect(x + 24, y + 22, 12, 8);
    // Keep lit windows
    ctx.fillStyle = "#f2c14e";
    ctx.fillRect(x + 24, y + 36, 4, 6);
    ctx.fillRect(x + 36, y + 36, 4, 6);

    // Four Corner Towers
    drawCastleTower(x - 6, y - 6);
    drawCastleTower(x + w - 16, y - 6);
    drawCastleTower(x - 6, y + h - 16);
    drawCastleTower(x + w - 16, y + h - 16);

    // Flickering torches near gates (if still standing)
    const hpRatio = state.hp / state.maxHp;
    if (hpRatio > 0) {
      drawTorch(x - 2, 9 * TILE - 4);
      drawTorch(x + w + 1, 8 * TILE + 1);
      drawTorch(x + w + 1, 9 * TILE + 14);
    }

    // Progressive visual damage cracks & smoke
    if (hpRatio <= 0.6 && hpRatio > 0) {
      ctx.fillStyle = "#2b2622";
      ctx.fillRect(x + 10, y + 12, 2, 8);
      ctx.fillRect(x + 12, y + 16, 4, 2);
      ctx.fillRect(x + 44, y + 40, 2, 10);
      ctx.fillRect(x + 42, y + 46, 5, 2);
    }
    if (hpRatio <= 0.3 && hpRatio > 0) {
      ctx.fillStyle = "#241d19";
      ctx.fillRect(x + 22, y + 26, 8, 6);
      ctx.fillRect(x + 32, y + 10, 6, 4);
      // Rising smoke puff
      const smokeY = ((state.time * 18) % 14);
      ctx.fillStyle = "rgba(60, 58, 56, 0.65)";
      ctx.fillRect(x + 26, y + 12 - smokeY, 5, 4);
    }

    // Hit flash overlay when breached
    if (state.hitFlash > 0) {
      ctx.fillStyle = "rgba(255, 80, 60, 0.45)";
      ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
    }

    // Destroyed castle rubble state
    if (hpRatio <= 0) {
      ctx.fillStyle = "rgba(35, 30, 28, 0.72)";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#595552";
      ctx.fillRect(x + 8, y + 18, 12, 10);
      ctx.fillRect(x + 34, y + 12, 16, 12);
      ctx.fillRect(x + 18, y + 38, 22, 14);
      ctx.fillStyle = "#ff8533";
      const f = Math.sin(state.time * 14) > 0 ? 1 : 0;
      ctx.fillRect(x + 26, y + 28 - f, 6, 6 + f);
      ctx.fillRect(x + 12, y + 44 + f, 4, 4);
    }

    // On-canvas Castle Health Bar above the fortress
    const barW = 54;
    const barH = 6;
    const barX = x + Math.floor((w - barW) / 2);
    const barY = y - 16;
    ctx.fillStyle = "#1a1512";
    ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
    ctx.fillStyle = "#3b2320";
    ctx.fillRect(barX, barY, barW, barH);
    const fillW = Math.max(0, Math.round(barW * hpRatio));
    ctx.fillStyle = hpRatio > 0.55 ? "#5ed44e" : hpRatio > 0.25 ? "#f2c14e" : "#e05343";
    ctx.fillRect(barX, barY, fillW, barH);
    ctx.fillStyle = "#f5efe1";
    ctx.font = "bold 7px monospace";
    ctx.textAlign = "center";
    ctx.fillText(`${state.hp}/${state.maxHp}`, x + w / 2, barY - 3);
    ctx.textAlign = "left";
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
    if (t.type === "wall") {
      // Defensive wooden palisade wall
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(x + 1, y + 12, 14, 3);
      ctx.fillStyle = "#5c3b20";
      ctx.fillRect(x + 2, y + 5, 12, 9);
      ctx.fillStyle = "#8a5a34";
      ctx.fillRect(x + 3, y + 3, 3, 10);
      ctx.fillRect(x + 7, y + 2, 3, 11);
      ctx.fillRect(x + 11, y + 3, 3, 10);
      ctx.fillStyle = "#3f2816";
      ctx.fillRect(x + 2, y + 8, 12, 2);
      return;
    }
    if (t.type === "barrier") {
      // Heavy stone road barrier
      ctx.fillStyle = "rgba(0,0,0,0.26)";
      ctx.fillRect(x + 1, y + 11, 14, 4);
      ctx.fillStyle = "#5f646c";
      ctx.fillRect(x + 1, y + 5, 14, 8);
      ctx.fillStyle = "#9aa0a8";
      ctx.fillRect(x + 2, y + 6, 5, 4);
      ctx.fillRect(x + 8, y + 6, 6, 4);
      ctx.fillStyle = "#7c828a";
      ctx.fillRect(x + 3, y + 10, 10, 2);
      // Barrier HP bar when damaged
      if (t.maxHp > 0 && t.hp < t.maxHp) {
        const ratio = Math.max(0, t.hp / t.maxHp);
        ctx.fillStyle = "#1c1916";
        ctx.fillRect(x + 2, y + 1, 12, 2);
        ctx.fillStyle = ratio > 0.45 ? "#6be053" : "#e05343";
        ctx.fillRect(x + 2, y + 1, Math.ceil(12 * ratio), 2);
      }
      return;
    }
    if (t.type === "trap") {
      // Road spike trap
      ctx.fillStyle = "#4f4a44";
      ctx.fillRect(x + 2, y + 4, 12, 8);
      ctx.fillStyle = "#d9dee3";
      ctx.fillRect(x + 4, y + 6, 2, 3);
      ctx.fillRect(x + 7, y + 5, 2, 4);
      ctx.fillRect(x + 10, y + 6, 2, 3);
      // Tiny charge dots
      ctx.fillStyle = "#e5b84b";
      for (let i = 0; i < t.charges; i++) {
        ctx.fillRect(x + 4 + i * 3, y + 13, 2, 1);
      }
      return;
    }
    // Arrow tower
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.fillRect(x + 2, y + 13, 12, 3);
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
    const et = ENEMY_TYPES[e.kind] || ENEMY_TYPES.footman;
    const isBrute = e.kind === "brute" || e.kind === "armored";
    const isSiege = e.kind === "siege";
    const isScout = e.kind === "scout";
    const bob = isSiege ? 0 : Math.round(Math.sin(state.time * (isScout ? 14 : 10) + e.bobOffset));
    const x = Math.round(e.x);
    const y = Math.round(e.y) + bob;

    if (isSiege) {
      // Wheeled wooden battering ram sprite
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.fillRect(x - 7, y + 4, 14, 3);
      ctx.fillStyle = "#6b4423";
      ctx.fillRect(x - 6, y - 4, 12, 8);
      ctx.fillStyle = "#3b3a3a";
      ctx.fillRect(x - 8, y - 1, 16, 3); // iron ram beam
      ctx.fillStyle = "#2b2016";
      ctx.fillRect(x - 5, y + 3, 3, 3); // wheels
      ctx.fillRect(x + 2, y + 3, 3, 3);
    } else {
      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fillRect(x - (isBrute ? 5 : 4), y + 4 - bob, isBrute ? 10 : 8, 2);
      // Sprite by enemy type
      ctx.fillStyle = et.head;
      ctx.fillRect(x - (isBrute ? 4 : 3), y - (isBrute ? 6 : 5), isBrute ? 8 : 6, isBrute ? 5 : 4);
      ctx.fillStyle = et.color;
      ctx.fillRect(x - (isBrute ? 5 : 4), y - 1, isBrute ? 10 : 8, 5);
      // Shield glint for Armored Soldiers
      if (e.kind === "armored") {
        ctx.fillStyle = "#c8d6e5";
        ctx.fillRect(x + 3, y - 2, 2, 5);
      }
      ctx.fillStyle = "#2b241d";
      ctx.fillRect(x - 3, y + 4, 2, 2);
      ctx.fillRect(x + 1, y + 4, 2, 2);
    }

    // Tiny HP bar
    const ratio = Math.max(0, e.hp / e.maxHp);
    const bw = isSiege ? 16 : isBrute ? 12 : 10;
    ctx.fillStyle = "#1c1916";
    ctx.fillRect(x - bw / 2, y - 9, bw, 2);
    ctx.fillStyle = ratio > 0.45 ? "#6be053" : "#e05343";
    ctx.fillRect(x - bw / 2, y - 9, Math.ceil(bw * ratio), 2);
  }

  // Draw animated dotted route prediction lines & directional arrows
  const ROUTE_COLORS = [
    "rgba(255, 196, 86, 0.85)",  // West route (amber)
    "rgba(255, 112, 92, 0.85)",  // North-East route (coral)
    "rgba(255, 158, 74, 0.85)",  // South-East route (orange)
  ];

  function drawPredictedRoutes() {
    if (!showRoutes) return;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.lineDashOffset = -(state.time * 18);

    ROUTES.forEach((route, idx) => {
      const color = ROUTE_COLORS[idx % ROUTE_COLORS.length];
      ctx.strokeStyle = color;
      ctx.beginPath();
      route.forEach((wp, i) => {
        const px = wp.c * TILE + TILE / 2;
        const py = wp.r * TILE + TILE / 2;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      // Draw directional arrow markers along each segment
      ctx.fillStyle = color;
      for (let i = 0; i < route.length - 1; i++) {
        const a = route[i];
        const b = route[i + 1];
        const ax = a.c * TILE + TILE / 2;
        const ay = a.r * TILE + TILE / 2;
        const bx = b.c * TILE + TILE / 2;
        const by = b.r * TILE + TILE / 2;
        const mx = Math.round((ax + bx) / 2);
        const my = Math.round((ay + by) / 2);
        const ang = Math.atan2(by - ay, bx - ax);

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(ang);
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(-3, -3);
        ctx.lineTo(-3, 3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    });

    ctx.restore();
  }

  function drawSwitches() {
    for (const sw of switches) {
      const x = sw.c * TILE;
      const y = sw.r * TILE;
      // Glowing base plate
      ctx.fillStyle = sw.active ? "#f2c14e" : "#7a828c";
      ctx.fillRect(x + 2, y + 6, 12, 8);
      ctx.fillStyle = "#2b2620";
      ctx.fillRect(x + 4, y + 8, 8, 4);
      // Lever handle tilted left (off) or right (on)
      ctx.fillStyle = sw.active ? "#6be053" : "#e05343";
      if (sw.active) {
        ctx.fillRect(x + 9, y + 2, 2, 7);
        ctx.fillRect(x + 8, y + 1, 4, 2);
      } else {
        ctx.fillRect(x + 5, y + 2, 2, 7);
        ctx.fillRect(x + 4, y + 1, 4, 2);
      }

      // Draw active bridge/gate visual effect on the battlefield
      if (sw.active && sw.id === "westBridge") {
        ctx.fillStyle = "rgba(59, 118, 168, 0.72)";
        ctx.fillRect(8 * TILE, 5 * TILE, 2 * TILE, 7 * TILE);
        ctx.fillStyle = "#d8f0ff";
        ctx.fillRect(8 * TILE + 4, 6 * TILE + 2, 8, 2);
        ctx.fillRect(8 * TILE + 12, 11 * TILE + 2, 8, 2);
      }
      if (sw.active && sw.id === "eastGate") {
        ctx.fillStyle = "rgba(40, 38, 36, 0.78)";
        ctx.fillRect(22 * TILE, 4 * TILE, TILE, 9 * TILE);
        ctx.fillStyle = "#f2c14e";
        for (let gy = 5 * TILE; gy < 13 * TILE; gy += 16) {
          ctx.fillRect(22 * TILE + 6, gy, 4, 10);
        }
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    if (state.shakeTimer > 0) {
      const sx = Math.round((Math.random() - 0.5) * 4);
      const sy = Math.round((Math.random() - 0.5) * 4);
      ctx.translate(sx, sy);
    }

    drawGrassAndRoads();
    drawPredictedRoutes();
    drawSwitches();
    drawCastle();
    DECORATIONS.forEach(drawDecoration);
    TREES.forEach(drawTree);

    // Placement highlight
    if (state.hoverTile && !state.gameOver) {
      const { c, r } = state.hoverTile;
      const def = STRUCTURES[selectedStructure];
      const cost = getStructureCost(selectedStructure);
      const valid = canBuildAt(c, r, selectedStructure) && state.gold >= cost;
      ctx.fillStyle = valid ? "rgba(122, 230, 102, 0.35)" : "rgba(220, 70, 60, 0.35)";
      ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
      ctx.strokeStyle = valid ? "#b9ffad" : "#ff9b94";
      ctx.lineWidth = 1;
      ctx.strokeRect(c * TILE + 0.5, r * TILE + 0.5, TILE - 1, TILE - 1);
      if (valid && selectedStructure === "tower") {
        ctx.beginPath();
        ctx.arc(c * TILE + 8, r * TILE + 8, 64, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.18)";
        ctx.stroke();
      }
    }

    state.towers.forEach(drawTower);
    state.enemies.forEach(drawEnemy);

    // Angled arrows with fletching tail
    for (const p of state.projectiles) {
      const ang = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(Math.round(p.x), Math.round(p.y));
      ctx.rotate(ang);
      ctx.fillStyle = "#5c3b20";
      ctx.fillRect(-3, 0, 5, 1);
      ctx.fillStyle = "#f7eed6";
      ctx.fillRect(2, 0, 2, 1);
      ctx.fillStyle = "#d9dee3";
      ctx.fillRect(-4, -1, 1, 3);
      ctx.restore();
    }

    // Particles
    for (const pt of state.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x), Math.round(pt.y), 2, 2);
    }

    ctx.restore();
  }

  // ===== MAIN GAME LOOP =====
  let lastTime = performance.now();
  let fpsTimer = 0;
  let frames = 0;

  function gameLoop(now) {
    const rawDt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (inMenu) {
      renderMenuBackground(rawDt);
    } else {
      if (!state.paused) {
        update(rawDt * state.speed);
      }
      render();
    }

    // Update FPS display twice per second
    frames += 1;
    fpsTimer += rawDt;
    if (fpsTimer >= 0.5) {
      const activeLvl = LEVELS[selectedLevel];
      fpsEl.textContent = Math.round(frames / fpsTimer);
      timerEl.textContent = formatTime(Math.max(0, (activeLvl.timeLimit || 180) - state.time));
      enemyCountEl.textContent = state.enemies.length + state.spawnQueue.length;
      frames = 0;
      fpsTimer = 0;
    }

    requestAnimationFrame(gameLoop);
  }

  updateHUD();
  requestAnimationFrame(gameLoop);
})();
