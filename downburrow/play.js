(function () {
  const SAVE_KEY = "downburrow.save.v1";
  const params = new URLSearchParams(location.search);
  const levelId = Math.max(1, Math.min(20, Number(params.get("level") || 1)));
  const level = (window.DOWNBURROW_LEVELS || []).find((item) => item.id === levelId);
  if (!level || level.demo) {
    location.replace(levelId === 12 ? "level12.html?shell=1" : "./");
    return;
  }

  const canvas = document.getElementById("c");
  const ctx = canvas.getContext("2d");
  const gemSrc = ["assets/gem-teal.png", "assets/gem-amethyst.png", "assets/gem-ruby.png", "assets/gem-amber.png", "assets/gem-emerald.png"];
  const images = {};
  gemSrc.concat(["assets/soot-imp.png", "assets/booster-pickaxe.png", "assets/booster-drill.png", "assets/booster-dynamite.png"]).forEach((src) => {
    const img = new Image();
    img.src = src;
    images[src] = img;
  });

  let save = loadSave();
  let state = null;
  let selected = null;
  let armed = null;
  let busy = false;
  let tile = 36, boardX = 0, boardY = 0;
  let audioCtx = null;
  const buffers = {};

  function loadSave() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY) || "{}"); } catch (err) { return {}; }
  }
  function persist(patch) {
    save = Object.assign(loadSave(), patch, { updatedAt: Date.now() });
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    const cfg = window.DOWNBURROW_CONFIG || {};
    const url = String(cfg.workerUrl || "").replace(/\/$/, "");
    if (!url || !save.sessionToken) return;
    fetch(url + "/api/save", {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + save.sessionToken },
      body: JSON.stringify(save)
    }).catch(() => {});
  }

  function sfx(name) {
    const vol = typeof save.sfxVolume === "number" ? save.sfxVolume : 0.85;
    if (vol <= 0.01) return;
    const file = {
      swap: "assets/sfx-swap.mp3", match: "assets/sfx-match.mp3", crack: "assets/sfx-crack.mp3",
      snip: "assets/sfx-snip.mp3", poof: "assets/sfx-poof.mp3", imp: "assets/sfx-imp.mp3",
      fanfare: "assets/sfx-fanfare.mp3", pickaxe: "assets/sfx-pickaxe.mp3", drill: "assets/sfx-drill.mp3",
      dynamite: "assets/sfx-dynamite.mp3", bonk: "assets/sfx-bonk.mp3"
    }[name];
    if (!file) return;
    const audio = new Audio(file);
    audio.volume = Math.max(0, Math.min(1, vol));
    audio.play().catch(() => {});
  }

  function goalText() {
    const g = level.goals;
    const parts = [];
    if (g.collect) g.collect.forEach((item) => {
      const names = ["teal", "amethyst", "ruby", "amber", "emerald"];
      parts.push(names[item.gem] + " " + Math.min(item.count, state.collected[item.gem] || 0) + "/" + item.count);
    });
    if (g.stones) parts.push("Stone " + DownburrowRules.countObstacle(state, "stone"));
    if (g.roots) parts.push("Roots " + DownburrowRules.countObstacle(state, "root"));
    if (g.soot) parts.push("Soot " + DownburrowRules.countObstacle(state, "soot"));
    if (g.imps) parts.push("Imps " + DownburrowRules.countObstacle(state, "imp"));
    if (g.opal) parts.push(state.opalCollected ? "Opal ✓" : "Opal");
    return parts.join(" · ");
  }

  function refreshHud() {
    document.getElementById("moves").textContent = String(Math.max(0, state.moves));
    document.getElementById("goal-text").textContent = goalText();
    document.getElementById("level-label").textContent = "Level " + level.id + " · " + level.name;
    const boosters = save.boosters || { pickaxe: 2, dynamite: 1, drill: 1 };
    document.getElementById("b-pick").textContent = boosters.pickaxe;
    document.getElementById("b-dyn").textContent = boosters.dynamite;
    document.getElementById("b-drill").textContent = boosters.drill;
  }

  function resize() {
    const wrap = document.getElementById("game-wrap");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = wrap.clientWidth, H = wrap.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const top = 108, bottom = 168;
    tile = Math.floor(Math.min((W - 28) / state.cols, (H - top - bottom) / state.rows));
    boardX = Math.floor((W - tile * state.cols) / 2);
    boardY = top + Math.floor(Math.max(0, (H - top - bottom - tile * state.rows) * 0.15));
    draw();
  }

  function draw() {
    const W = canvas.clientWidth, H = canvas.clientHeight;
    ctx.clearRect(0, 0, W, H);
    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols; x++) {
        const c = state.board[y][x];
        if (c.hole) continue;
        const px = boardX + x * tile, py = boardY + y * tile;
        ctx.fillStyle = "#6B472B";
        roundRect(px + 2, py + 2, tile - 4, tile - 4, 8);
        ctx.fill();
        if (selected && selected[0] === x && selected[1] === y) {
          ctx.strokeStyle = "#2EC4C4";
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        if (c.obstacle === "stone") {
          ctx.fillStyle = c.hits ? "#A3988C" : "#8A8076";
          roundRect(px + 5, py + 5, tile - 10, tile - 10, 6);
          ctx.fill();
          ctx.strokeStyle = "#E8DCC8";
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.strokeStyle = c.hits ? "#4A433C" : "#5E564E";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(px + tile * 0.28, py + tile * 0.32);
          ctx.lineTo(px + tile * 0.46, py + tile * 0.52);
          ctx.lineTo(px + tile * 0.38, py + tile * 0.7);
          if (c.hits) {
            ctx.moveTo(px + tile * 0.52, py + tile * 0.3);
            ctx.lineTo(px + tile * 0.68, py + tile * 0.62);
          }
          ctx.stroke();
        } else if (c.obstacle === "root") {
          ctx.strokeStyle = "#6B4226";
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(px + 7, py + tile - 8);
          ctx.quadraticCurveTo(px + tile * 0.42, py + tile * 0.42, px + tile - 8, py + 10);
          ctx.stroke();
          ctx.strokeStyle = "#C4A574";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(px + 10, py + tile - 12);
          ctx.quadraticCurveTo(px + tile * 0.58, py + tile * 0.5, px + tile - 10, py + 14);
          ctx.stroke();
        } else if (c.obstacle === "imp") {
          const img = images["assets/soot-imp.png"];
          if (img.complete) ctx.drawImage(img, px + 4, py + 4, tile - 8, tile - 8);
        } else if (c.obstacle === "opal") {
          ctx.fillStyle = "#F2A7C3";
          ctx.beginPath();
          ctx.moveTo(px + tile / 2, py + 6);
          ctx.lineTo(px + tile - 8, py + tile / 2);
          ctx.lineTo(px + tile / 2, py + tile - 6);
          ctx.lineTo(px + 8, py + tile / 2);
          ctx.closePath();
          ctx.fill();
        }
        if (c.gem != null) {
          const img = images[gemSrc[c.gem]];
          if (img && img.complete) ctx.drawImage(img, px + 5, py + 5, tile - 10, tile - 10);
        }
        if (c.obstacle === "soot") {
          ctx.fillStyle = "rgba(28,24,22,0.62)";
          roundRect(px + 3, py + 3, tile - 6, tile - 6, 8);
          ctx.fill();
        }
        if (c.special) {
          const src = c.special === "pickaxe" ? "assets/booster-pickaxe.png" : c.special === "drill" ? "assets/booster-drill.png" : "assets/booster-dynamite.png";
          const img = images[src];
          if (img && img.complete) ctx.drawImage(img, px + tile * 0.28, py + tile * 0.28, tile * 0.44, tile * 0.44);
        }
      }
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function cellFromEvent(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((ev.clientX - rect.left - boardX) / tile);
    const y = Math.floor((ev.clientY - rect.top - boardY) / tile);
    if (x < 0 || y < 0 || x >= state.cols || y >= state.rows) return null;
    return [x, y];
  }

  function starsFor(movesLeft) {
    if (movesLeft >= level.stars[1]) return 3;
    if (movesLeft >= level.stars[0]) return 2;
    return 1;
  }

  function finishIfNeeded() {
    refreshHud();
    draw();
    if (DownburrowRules.goalsMet(state)) {
      const stars = starsFor(state.moves);
      const cleared = new Set(save.clearedLevels || []);
      cleared.add(level.id);
      const starMap = Object.assign({}, save.stars || {});
      starMap[level.id] = Math.max(starMap[level.id] || 0, stars);
      const unlocked = Math.max(save.unlockedThrough || 1, Math.min(20, level.id + 1));
      persist({
        clearedLevels: Array.from(cleared),
        stars: starMap,
        unlockedThrough: unlocked,
        checkpoint: "map",
        lives: Math.min(5, (save.lives || 0) + 1),
        boosters: save.boosters
      });
      document.getElementById("stars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
      document.getElementById("win-sub").textContent = level.id === 20
        ? "The gate is open. Burrowby has its first map piece."
        : "Burrowby is a little cleaner.";
      document.getElementById("win-screen").classList.remove("hidden");
      sfx("fanfare");
      return true;
    }
    if (state.moves <= 0) {
      document.getElementById("fail-screen").classList.remove("hidden");
      return true;
    }
    return false;
  }

  function useBooster(x, y) {
    const boosters = save.boosters || { pickaxe: 2, dynamite: 1, drill: 1 };
    if (!armed || (boosters[armed] || 0) <= 0) return false;
    const c = state.board[y][x];
    if (c.hole) return false;
    boosters[armed] -= 1;
    save.boosters = boosters;
    persist({ boosters });
    const kind = armed;
    armed = null;
    document.querySelectorAll(".boost-btn").forEach((btn) => btn.classList.remove("armed"));
    sfx(kind);
    if (kind === "pickaxe") {
      if (c.obstacle) {
        c.hits = 2;
        if (c.obstacle === "stone") { c.obstacle = null; c.hits = 0; }
        else if (c.obstacle === "opal") { c.obstacle = null; state.opalCollected = true; }
        else c.obstacle = null;
      } else if (c.gem != null) {
        state.collected[c.gem] = (state.collected[c.gem] || 0) + 1;
        c.gem = null;
      }
    } else if (kind === "drill") {
      for (let yy = 0; yy < state.rows; yy++) smash(x, yy);
    } else if (kind === "dynamite") {
      for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) smash(xx, yy);
    }
    state.moves -= 1;
    DownburrowRules.settle(state);
    finishIfNeeded();
    return true;
  }

  function smash(x, y) {
    if (x < 0 || y < 0 || x >= state.cols || y >= state.rows) return;
    const c = state.board[y][x];
    if (c.hole) return;
    if (c.obstacle === "opal") state.opalCollected = true;
    c.obstacle = null;
    c.hits = 0;
    if (c.gem != null) {
      state.collected[c.gem] = (state.collected[c.gem] || 0) + 1;
      c.gem = null;
      c.special = null;
    }
  }

  function onPointer(ev) {
    if (busy || !document.getElementById("intro-card").classList.contains("hidden")) return;
    if (!document.getElementById("win-screen").classList.contains("hidden")) return;
    if (!document.getElementById("fail-screen").classList.contains("hidden")) return;
    const cell = cellFromEvent(ev);
    if (!cell) return;
    if (armed) { useBooster(cell[0], cell[1]); return; }
    if (!selected) { selected = cell; draw(); return; }
    if (selected[0] === cell[0] && selected[1] === cell[1]) { selected = null; draw(); return; }
    const move = [selected[0], selected[1], cell[0], cell[1]];
    selected = null;
    if (!DownburrowRules.applyMove(state, move)) { sfx("bonk"); draw(); return; }
    sfx("swap");
    sfx("match");
    persist({ boosters: save.boosters, checkpoint: "level" + level.id });
    finishIfNeeded();
  }

  function startLevel() {
    state = DownburrowRules.createState(level, Date.now() % 100000);
    selected = null;
    armed = null;
    document.getElementById("win-screen").classList.add("hidden");
    document.getElementById("fail-screen").classList.add("hidden");
    refreshHud();
    resize();
    if (level.intro) {
      document.getElementById("intro-title").textContent = level.intro.title;
      document.getElementById("intro-lines").innerHTML = level.intro.lines.map((line) => "<li>" + line + "</li>").join("");
      document.getElementById("intro-card").classList.remove("hidden");
    }
  }

  document.getElementById("intro-card").addEventListener("click", () => {
    document.getElementById("intro-card").classList.add("hidden");
  });
  canvas.addEventListener("pointerdown", onPointer);
  window.addEventListener("resize", resize);
  document.querySelectorAll(".boost-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      armed = armed === btn.dataset.type ? null : btn.dataset.type;
      document.querySelectorAll(".boost-btn").forEach((b) => b.classList.toggle("armed", b.dataset.type === armed));
    });
  });
  function goMap() { location.href = "./?screen=map"; }
  document.getElementById("map-btn").addEventListener("click", goMap);
  document.getElementById("win-map").addEventListener("click", goMap);
  document.getElementById("fail-map").addEventListener("click", goMap);
  document.getElementById("settings-btn").addEventListener("click", () => { location.href = "./?screen=settings"; });
  document.getElementById("win-retry").addEventListener("click", startLevel);
  document.getElementById("fail-retry").addEventListener("click", startLevel);

  if (!save.boosters) save.boosters = { pickaxe: 2, dynamite: 1, drill: 1 };
  startLevel();
  Object.values(images).forEach((img) => img.addEventListener("load", draw));
})();
