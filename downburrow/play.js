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
  const blockerSrc = {
    stone: "assets/blockers/blocker-hard-stone.webp",
    stoneHit: "assets/blockers/blocker-hard-stone-cracked.webp",
    root: "assets/blockers/blocker-roots.webp",
    rootHit: "assets/blockers/blocker-roots-damaged.webp",
    soot: "assets/blockers/blocker-soot.webp",
    opal: "assets/blockers/blocker-opal.webp",
    imp: "assets/soot-imp.png"
  };
  const areaBg = {
    1: "bg-01-mine-mouth",
    2: "bg-02-market-row",
    3: "bg-03-headframe",
    4: "bg-04-lantern-lane",
    5: "bg-05-burrowby-gate"
  };
  const areaFinale = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20 };
  const images = {};
  gemSrc.concat(Object.values(blockerSrc), ["assets/booster-pickaxe.png", "assets/booster-drill.png", "assets/booster-dynamite.png"]).forEach((src) => {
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
      dynamite: "assets/sfx-dynamite.mp3", bonk: "assets/sfx-bonk.mp3",
      sting: "assets/sfx-clean-town-sting.mp3"
    }[name];
    if (!file) return;
    const audio = new Audio(file);
    const scale = name === "sting" ? 0.36 : name === "fanfare" ? 0.7 : 1;
    audio.volume = Math.max(0, Math.min(1, vol * scale));
    audio.play().catch(() => {});
  }

  function goalChips() {
    const g = level.goals;
    const chips = [];
    if (g.collect) g.collect.forEach((item) => {
      const have = Math.min(item.count, state.collected[item.gem] || 0);
      chips.push({ icon: gemSrc[item.gem], label: have + "/" + item.count, done: have >= item.count, name: ["Teal", "Amethyst", "Ruby", "Amber", "Emerald"][item.gem] });
    });
    if (g.stones) {
      const left = DownburrowRules.countObstacle(state, "stone");
      chips.push({ icon: blockerSrc.stone, label: String(left), done: left <= 0, name: "Hard stone" });
    }
    if (g.roots) {
      const left = DownburrowRules.countObstacle(state, "root");
      chips.push({ icon: blockerSrc.root, label: String(left), done: left <= 0, name: "Roots" });
    }
    if (g.soot) {
      const left = DownburrowRules.countObstacle(state, "soot");
      chips.push({ icon: blockerSrc.soot, label: String(left), done: left <= 0, name: "Soot" });
    }
    if (g.imps) {
      const left = DownburrowRules.countObstacle(state, "imp");
      chips.push({ icon: blockerSrc.imp, label: String(left), done: left <= 0, name: "Soot Imps" });
    }
    if (g.opal) chips.push({ icon: blockerSrc.opal, label: state.opalCollected ? "✓" : "1", done: !!state.opalCollected, name: "Opal" });
    return chips;
  }

  function renderGoals() {
    const bar = document.getElementById("goal-bar");
    bar.innerHTML = "";
    goalChips().forEach((chip) => {
      const el = document.createElement("span");
      el.className = "goal-chip" + (chip.done ? " done" : "");
      el.title = chip.name;
      const img = document.createElement("img");
      img.src = chip.icon;
      img.alt = chip.name;
      const count = document.createElement("b");
      count.textContent = chip.label;
      el.appendChild(img);
      el.appendChild(count);
      bar.appendChild(el);
    });
  }

  function refreshHud() {
    document.getElementById("moves").textContent = String(Math.max(0, state.moves));
    renderGoals();
    if (state) resize();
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
    const hud = document.querySelector(".hud-top");
    const top = Math.max(108, Math.ceil(hud.getBoundingClientRect().bottom) + 8);
    const bottom = 168;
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
          drawSprite(c.hits ? blockerSrc.stoneHit : blockerSrc.stone, px, py);
        } else if (c.obstacle === "root") {
          drawSprite(c.hits ? blockerSrc.rootHit : blockerSrc.root, px, py);
          if (c.hits) {
            ctx.strokeStyle = "rgba(255, 236, 196, 0.95)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(px + tile * 0.22, py + tile * 0.28);
            ctx.lineTo(px + tile * 0.48, py + tile * 0.52);
            ctx.lineTo(px + tile * 0.34, py + tile * 0.74);
            ctx.stroke();
            ctx.fillStyle = "#F6EBD9";
            ctx.beginPath();
            ctx.arc(px + tile - 9, py + 9, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#5A3A22";
            ctx.font = "bold 10px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("1", px + tile - 9, py + 9.5);
          }
        } else if (c.obstacle === "imp") {
          drawSprite(blockerSrc.imp, px, py);
        } else if (c.obstacle === "opal") {
          drawSprite(blockerSrc.opal, px, py);
        }
        if (c.gem != null) {
          const img = images[gemSrc[c.gem]];
          if (img && img.complete) ctx.drawImage(img, px + 5, py + 5, tile - 10, tile - 10);
        }
        if (c.obstacle === "soot") {
          drawSprite(blockerSrc.soot, px, py);
        }
        if (c.special) {
          const src = c.special === "pickaxe" ? "assets/booster-pickaxe.png" : c.special === "drill" ? "assets/booster-drill.png" : "assets/booster-dynamite.png";
          const img = images[src];
          if (img && img.complete) ctx.drawImage(img, px + tile * 0.28, py + tile * 0.28, tile * 0.44, tile * 0.44);
        }
      }
    }
  }

  function drawSprite(src, px, py) {
    const img = images[src];
    if (img && img.complete && img.naturalWidth) ctx.drawImage(img, px + 2, py + 2, tile - 4, tile - 4);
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
        boosters: save.boosters,
        currentLevel: Math.min(20, level.id + 1)
      });
      const finale = areaFinale[level.area] === level.id;
      document.getElementById("stars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
      document.getElementById("win-sub").textContent = finale
        ? "A piece of the Opalvale map is yours."
        : "Burrowby is a little cleaner.";
      document.getElementById("win-map-piece").classList.toggle("hidden", !finale);
      document.getElementById("win-screen").classList.remove("hidden");
      sfx("fanfare");
      if (finale) sfx("sting");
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

  function applyAreaBackground() {
    const finale = areaFinale[level.area];
    const clean = (save.clearedLevels || []).includes(finale);
    const file = "assets/backgrounds/" + areaBg[level.area] + (clean ? "-clean.webp" : "-sooty.webp");
    document.getElementById("game-wrap").style.backgroundImage = 'url("' + file + '")';
  }

  function startLevel() {
    applyAreaBackground();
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

  window.__downburrowPlay = {
    state: () => state,
    refresh: refreshHud,
    finish: finishIfNeeded
  };

  if (!save.boosters) save.boosters = { pickaxe: 2, dynamite: 1, drill: 1 };
  startLevel();
  Object.values(images).forEach((img) => img.addEventListener("load", draw));
})();
