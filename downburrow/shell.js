(function () {
  const SAVE_KEY = "downburrow.save.v1";
  const CONFIG = window.DOWNBURROW_CONFIG || {};
  const MAX_LIVES = 5;
  const LIFE_MS = 20 * 60 * 1000;
  const STORY = [
    { img: "assets/story/01-letter.webp", caption: "A rainy night. Grandpa left Pip a letter, a brass key, and a cracked lantern." },
    { img: "assets/story/02-burrowby.webp", caption: "Pip reaches Burrowby. The town is boarded up and covered in soot." },
    { img: "assets/story/03-warning.webp", caption: "Grandpa wrote: the mine is yours now. Never sell to Baron Grubbin." },
    { img: "assets/story/04-offer.webp", caption: "Baron Grubbin arrives with a contract and a smile that does not reach his monocle." },
    { img: "assets/story/05-soot-imps.webp", caption: "Pip refuses. The Baron snaps his fingers, and Soot Imps smother the mine." },
    { img: "assets/story/06-pickaxe.webp", caption: "Pip picks up Grandpa's pickaxe and starts digging." },
    { img: "assets/story/07-reveal.webp", caption: "A raw opal, held to the lantern, throws a glowing map. It points down to Opalvale." },
    { img: "assets/story/08-title.webp", caption: "Downburrow. Dig deeper. Find Opalvale." }
  ];
  const GEMS = {
    ruby: "assets/gem-ruby.png",
    sapphire: "assets/gem-teal.png",
    emerald: "assets/gem-emerald.png",
    amber: "assets/gem-amber.png",
    amethyst: "assets/gem-amethyst.png",
    crystal: "assets/gem-crystal.png"
  };
  const TUTORIAL = [
    {
      title: "Swap two neighboring gems to make a line of 3.",
      goal: "Match 3",
      moves: 8,
      board: [
        ["ruby", "sapphire", "ruby", "amber", "crystal"],
        ["emerald", "ruby", "amber", "crystal", "sapphire"],
        ["amber", "emerald", "crystal", "sapphire", "ruby"],
        ["crystal", "amber", "sapphire", "ruby", "emerald"],
        ["sapphire", "crystal", "emerald", "amethyst", "amber"]
      ],
      hint: [[1, 0], [1, 1]],
      need: "match3"
    },
    {
      title: "A match of 4 in a row creates a Pickaxe. It clears a whole row.",
      goal: "Make a Pickaxe",
      moves: 6,
      board: [
        ["ruby", "ruby", "sapphire", "ruby", "emerald"],
        ["sapphire", "emerald", "amber", "crystal", "amethyst"],
        ["emerald", "amber", "crystal", "amethyst", "sapphire"],
        ["amber", "crystal", "amethyst", "sapphire", "emerald"],
        ["crystal", "amethyst", "sapphire", "emerald", "amber"]
      ],
      hint: [[0, 2], [0, 3]],
      need: "pickaxe"
    },
    {
      title: "An L or T match creates a Drill. It bores down a column.",
      goal: "Make a Drill",
      moves: 6,
      board: [
        ["ruby", "sapphire", "emerald", "amber", "crystal"],
        ["ruby", "emerald", "amber", "crystal", "sapphire"],
        ["sapphire", "ruby", "ruby", "emerald", "amber"],
        ["emerald", "amber", "crystal", "sapphire", "ruby"],
        ["amber", "crystal", "sapphire", "ruby", "emerald"]
      ],
      hint: [[0, 2], [1, 2]],
      need: "drill"
    },
    {
      title: "A match of 5 creates Dynamite. It blasts a 3 by 3 area.",
      goal: "Make Dynamite",
      moves: 6,
      board: [
        ["ruby", "ruby", "sapphire", "ruby", "ruby"],
        ["sapphire", "emerald", "ruby", "crystal", "amethyst"],
        ["emerald", "amber", "crystal", "amethyst", "sapphire"],
        ["amber", "crystal", "amethyst", "sapphire", "emerald"],
        ["crystal", "amethyst", "sapphire", "emerald", "amber"]
      ],
      hint: [[0, 2], [1, 2]],
      need: "dynamite"
    },
    {
      title: "Every swap costs a move. Plan matches so you still have moves left.",
      goal: "Moves",
      moves: 5,
      board: [
        ["ruby", "sapphire", "ruby", "amber", "crystal"],
        ["emerald", "ruby", "amber", "crystal", "sapphire"],
        ["amber", "emerald", "crystal", "sapphire", "ruby"],
        ["crystal", "amber", "sapphire", "ruby", "emerald"],
        ["sapphire", "crystal", "emerald", "amethyst", "amber"]
      ],
      hint: [[1, 0], [1, 1]],
      need: "moves"
    },
    {
      title: "Each stage has a goal. Level 12 asks you to break stone, gather amber, clear roots and soot, free the imps, and dig out the opal.",
      goal: "Goals",
      moves: 18,
      board: [
        ["ruby", "sapphire", "emerald", "amber", "crystal"],
        ["sapphire", "emerald", "amber", "crystal", "amethyst"],
        ["emerald", "amber", "crystal", "amethyst", "sapphire"],
        ["amber", "crystal", "amethyst", "sapphire", "emerald"],
        ["crystal", "amethyst", "sapphire", "emerald", "amber"]
      ],
      hint: null,
      need: "goals"
    }
  ];

  const $ = (id) => document.getElementById(id);
  const screens = [
    "intro", "login", "play", "story", "tutorial", "map", "prelevel", "settings", "legal", "account"
  ];

  let save = loadSave();
  let previousScreen = "login";
  let introTimer = 0;
  let introCanSkip = false;
  let storyIndex = 0;
  let storyTimer = 0;
  let storyDone = false;
  let tutorialIndex = 0;
  let tutBoard = [];
  let tutSelected = null;
  let tutMoves = 0;
  let tutSolved = false;
  let audioCtx = null;
  let storyAudio = $("story-music");
  let lifeTimerId = 0;
  let payPollId = 0;

  function defaultSave() {
    return {
      guestId: "guest-" + Math.random().toString(36).slice(2) + Date.now().toString(36),
      userId: null,
      provider: "guest",
      sessionToken: null,
      introSeen: false,
      loggedIn: false,
      storySeen: false,
      tutorialCompleted: false,
      checkpoint: "login",
      lives: MAX_LIVES,
      lastHeartRegen: Date.now(),
      coins: 1250,
      boosters: { pickaxe: 2, dynamite: 1, drill: 1 },
      unlockedLevels: [1],
      unlockedThrough: 1,
      stars: {},
      currentLevel: 1,
      clearedLevels: [],
      musicVolume: 0.7,
      sfxVolume: 0.85,
      updatedAt: Date.now()
    };
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      return Object.assign(defaultSave(), JSON.parse(raw));
    } catch (err) {
      return defaultSave();
    }
  }

  function persist() {
    save.updatedAt = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    cloudSave();
  }

  function workerUrl() {
    return (CONFIG.workerUrl || "").replace(/\/$/, "");
  }

  async function cloudSave() {
    if (!workerUrl() || !save.sessionToken) return;
    try {
      await fetch(workerUrl() + "/api/save", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + save.sessionToken
        },
        body: JSON.stringify(save)
      });
    } catch (err) {
      /* Cloud save is best-effort until the Worker is deployed. */
    }
  }

  function showScreen(name) {
    $("toast").classList.add("hidden");
    screens.forEach((id) => {
      const el = $("screen-" + id);
      if (el) el.classList.toggle("active", id === name);
    });
    if (name !== "story" && name !== "tutorial") stopStoryMusic();
    if (name === "map") renderMap();
    if (name === "prelevel") renderPrelevel();
    if (name === "account") renderAccount();
    if (name === "settings") syncSliders();
  }

  function toast(message) {
    const el = $("toast");
    el.textContent = message;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 4200);
  }

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function playShellSfx(src, scale) {
    const vol = typeof save.sfxVolume === "number" ? save.sfxVolume : 0.85;
    if (vol <= 0.01) return;
    const audio = new Audio(src);
    audio.volume = Math.max(0, Math.min(1, vol * scale));
    audio.play().catch(() => {});
  }

  function playGlitchSound() {
    const ctx = ensureAudio();
    if (!ctx || save.sfxVolume <= 0.01) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, save.sfxVolume * 0.22), now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    gain.connect(ctx.destination);

    const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.55, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (i % 17 === 0 ? 1 : 0.35);
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1800;
    noise.connect(filter);
    filter.connect(gain);
    noise.start(now);
    noise.stop(now + 0.55);

    [220, 440, 880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i % 2 ? "square" : "sawtooth";
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.5, now + 0.28 + i * 0.04);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, save.sfxVolume * 0.08), now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + i * 0.03);
      osc.stop(now + 0.4);
    });
  }

  function applyStoryVolume() {
    if (!storyAudio) return;
    storyAudio.volume = Math.max(0, Math.min(1, save.musicVolume));
  }

  function startStoryMusic() {
    applyStoryVolume();
    if (!storyAudio || save.musicVolume <= 0.01) return;
    storyAudio.play().catch(() => {});
  }

  function stopStoryMusic() {
    if (!storyAudio) return;
    storyAudio.pause();
  }

  function drawIntro(progress, logoHold) {
    const canvas = $("intro-canvas");
    const ctx = canvas.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);

    const glitch = progress < 0.62;
    if (glitch) {
      const imgData = ctx.createImageData(Math.max(1, Math.floor(w)), Math.max(1, Math.floor(h)));
      for (let i = 0; i < imgData.data.length; i += 4) {
        const v = Math.random() * 255;
        imgData.data[i] = v;
        imgData.data[i + 1] = v * 0.4;
        imgData.data[i + 2] = 255 - v;
        imgData.data[i + 3] = Math.random() > 0.82 ? 90 : 0;
      }
      const off = document.createElement("canvas");
      off.width = imgData.width;
      off.height = imgData.height;
      off.getContext("2d").putImageData(imgData, 0, 0);
      ctx.globalAlpha = 0.55;
      ctx.drawImage(off, 0, 0, w, h);
      ctx.globalAlpha = 1;

      ctx.fillStyle = "rgba(255,40,80,0.18)";
      ctx.fillRect(8 + Math.random() * 10, 0, w, h);
      ctx.fillStyle = "rgba(40,220,255,0.16)";
      ctx.fillRect(-8 - Math.random() * 10, 0, w, h);

      for (let y = 0; y < h; y += 4) {
        ctx.fillStyle = "rgba(0,0,0,0.28)";
        ctx.fillRect(0, y, w, 1);
      }
      if (Math.random() > 0.6) {
        const bandY = Math.random() * h;
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(0, bandY, w, 8 + Math.random() * 18);
      }
    }

    if (logoHold > 0) {
      ctx.fillStyle = "rgba(0,0,0," + Math.max(0, 1 - logoHold) + ")";
      ctx.fillRect(0, 0, w, h);
    }
  }

  function finishIntro() {
    clearTimeout(introTimer);
    save.introSeen = true;
    persist();
    $("intro-logo").classList.remove("show");
    showScreen(save.loggedIn ? resumeTarget() : "login");
  }

  function runIntro() {
    showScreen("intro");
    $("intro-logo").classList.remove("show");
    $("intro-skip-hint").classList.toggle("hidden", !save.introSeen);
    introCanSkip = !!save.introSeen;
    const start = performance.now();
    let logoShownAt = 0;
    let sounded = false;

    function frame(now) {
      if (!$("screen-intro").classList.contains("active")) return;
      const t = (now - start) / 1000;
      if (t < 0.35) {
        drawIntro(0, 0);
      } else if (t < 1.7) {
        if (!sounded) { playGlitchSound(); sounded = true; }
        drawIntro((t - 0.35) / 1.35, 0);
      } else {
        if (!logoShownAt) {
          logoShownAt = now;
          $("intro-logo").classList.add("show");
        }
        const hold = (now - logoShownAt) / 1000;
        drawIntro(1, Math.min(1, hold / 0.2));
        if (hold >= 4) {
          $("intro-logo").style.opacity = String(Math.max(0, 1 - (hold - 4) / 0.45));
          if (hold >= 4.45) {
            $("intro-logo").style.opacity = "";
            finishIntro();
            return;
          }
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function resumeTarget() {
    if (!save.storySeen) return "play";
    if (!save.tutorialCompleted) return save.checkpoint === "tutorial" ? "tutorial" : "play";
    if (save.checkpoint === "prelevel") return "prelevel";
    if (String(save.checkpoint || "").indexOf("level") === 0) return "map";
    return "map";
  }

  function regenLives() {
    if (save.lives >= MAX_LIVES) {
      save.lastHeartRegen = Date.now();
      return;
    }
    const elapsed = Date.now() - (save.lastHeartRegen || Date.now());
    const gained = Math.floor(elapsed / LIFE_MS);
    if (gained > 0) {
      save.lives = Math.min(MAX_LIVES, save.lives + gained);
      save.lastHeartRegen += gained * LIFE_MS;
      persist();
    }
  }

  function lifeLabel() {
    regenLives();
    if (save.lives >= MAX_LIVES) return "Full";
    const remain = LIFE_MS - ((Date.now() - save.lastHeartRegen) % LIFE_MS);
    const m = Math.floor(remain / 60000);
    const s = Math.floor((remain % 60000) / 1000);
    return m + ":" + String(s).padStart(2, "0");
  }

  function startLifeTicker() {
    clearInterval(lifeTimerId);
    lifeTimerId = setInterval(() => {
      if ($("screen-map").classList.contains("active")) {
        $("map-lives").textContent = "Lives " + save.lives;
        $("map-life-timer").textContent = lifeLabel();
      }
    }, 1000);
  }

  async function authStatus() {
    if (!workerUrl()) return { apple: false, google: false, xumm: false };
    try {
      const res = await fetch(workerUrl() + "/api/auth/status");
      if (!res.ok) return { apple: false, google: false, xumm: false };
      return await res.json();
    } catch (err) {
      return { apple: false, google: false, xumm: false };
    }
  }

  async function beginOAuth(provider) {
    const status = await authStatus();
    if (!workerUrl() || !status[provider]) {
      toast(provider === "apple"
        ? "Sign in with Apple is not set up yet. Play as Guest to keep going. Your guest progress stays on this device."
        : "Sign in with Google is not set up yet. Play as Guest to keep going. Your guest progress stays on this device.");
      return;
    }
    const redirect = encodeURIComponent(location.href.split("#")[0]);
    location.href = workerUrl() + "/api/auth/" + provider + "/start?redirect=" + redirect + "&guestId=" + encodeURIComponent(save.guestId);
  }

  function loginGuest() {
    save.loggedIn = true;
    save.provider = save.provider || "guest";
    save.checkpoint = save.storySeen ? (save.tutorialCompleted ? "map" : "tutorial") : "play";
    persist();
    if (!save.storySeen) showScreen("play");
    else if (!save.tutorialCompleted) showScreen("tutorial"), startTutorial();
    else showScreen("map");
  }

  function startStory() {
    storyIndex = 0;
    storyDone = false;
    save.checkpoint = "story";
    persist();
    showScreen("story");
    $("story-next").classList.add("hidden");
    startStoryMusic();
    showStoryFrame();
  }

  function showStoryFrame() {
    clearTimeout(storyTimer);
    const frame = STORY[storyIndex];
    const img = $("story-image");
    img.classList.remove("ken-a", "ken-b");
    img.src = frame.img;
    img.alt = frame.caption;
    void img.offsetWidth;
    img.classList.add(storyIndex % 2 ? "ken-b" : "ken-a");
    $("story-caption").textContent = frame.caption;
    if (storyIndex >= STORY.length - 1) {
      storyDone = true;
      save.storySeen = true;
      persist();
      $("story-next").classList.remove("hidden");
      return;
    }
    storyTimer = setTimeout(() => {
      storyIndex += 1;
      showStoryFrame();
    }, 7500);
  }

  function finishStoryToTutorial() {
    clearTimeout(storyTimer);
    save.storySeen = true;
    save.checkpoint = "tutorial";
    persist();
    stopStoryMusic();
    showScreen("tutorial");
    startTutorial();
  }

  function skipStoryOrTutorial() {
    if ($("screen-story").classList.contains("active")) {
      clearTimeout(storyTimer);
      save.storySeen = true;
      save.tutorialCompleted = true;
      save.checkpoint = "map";
      persist();
      stopStoryMusic();
      showScreen("map");
      return;
    }
    if ($("screen-tutorial").classList.contains("active")) {
      save.tutorialCompleted = true;
      save.checkpoint = "map";
      persist();
      showScreen("map");
    }
  }

  function cloneBoard(src) {
    return src.map((row) => row.slice());
  }

  function startTutorial() {
    tutorialIndex = 0;
    loadTutorialStep();
  }

  function loadTutorialStep() {
    const step = TUTORIAL[tutorialIndex];
    tutBoard = cloneBoard(step.board);
    tutSelected = null;
    tutMoves = step.moves;
    tutSolved = step.need === "goals";
    $("tutorial-copy").textContent = step.title;
    $("tutorial-step").textContent = "Step " + (tutorialIndex + 1) + " of " + TUTORIAL.length;
    $("tutorial-goal").textContent = step.goal + " · Moves " + tutMoves;
    $("tutorial-next").classList.toggle("hidden", !tutSolved);
    renderTutorial();
  }

  function renderTutorial() {
    const board = $("tutorial-board");
    board.innerHTML = "";
    const step = TUTORIAL[tutorialIndex];
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tut-cell";
        btn.dataset.x = String(x);
        btn.dataset.y = String(y);
        if (tutSelected && tutSelected[0] === x && tutSelected[1] === y) btn.classList.add("selected");
        if (step.hint && step.hint.some((p) => p[0] === x && p[1] === y)) btn.classList.add("hint");
        const gem = tutBoard[y][x];
        if (gem) {
          const img = document.createElement("img");
          img.src = GEMS[gem] || GEMS.ruby;
          img.alt = gem;
          btn.appendChild(img);
        }
        btn.addEventListener("click", () => onTutTap(x, y));
        board.appendChild(btn);
      }
    }
  }

  function neighbors(a, b) {
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
  }

  function onTutTap(x, y) {
    if (tutSolved) return;
    if (!tutSelected) {
      tutSelected = [x, y];
      renderTutorial();
      return;
    }
    if (tutSelected[0] === x && tutSelected[1] === y) {
      tutSelected = null;
      renderTutorial();
      return;
    }
    if (!neighbors(tutSelected, [x, y])) {
      tutSelected = [x, y];
      renderTutorial();
      return;
    }
    swapTut(tutSelected[0], tutSelected[1], x, y);
  }

  function swapTut(x1, y1, x2, y2) {
    const tmp = tutBoard[y1][x1];
    tutBoard[y1][x1] = tutBoard[y2][x2];
    tutBoard[y2][x2] = tmp;
    tutSelected = null;
    tutMoves -= 1;
    const result = analyzeBoard(tutBoard);
    const need = TUTORIAL[tutorialIndex].need;
    if (need === "match3" && result.maxRun >= 3) tutSolved = true;
    if (need === "pickaxe" && result.maxRun >= 4 && !result.hasLT) tutSolved = true;
    if (need === "drill" && result.hasLT) tutSolved = true;
    if (need === "dynamite" && result.maxRun >= 5) tutSolved = true;
    if (need === "moves" && result.maxRun >= 3) tutSolved = true;
    if (!tutSolved && tutMoves <= 0) {
      toast("Try the highlighted swap.");
      loadTutorialStep();
      return;
    }
    if (tutSolved) {
      $("tutorial-copy").textContent = successCopy(need);
      $("tutorial-next").classList.remove("hidden");
    }
    $("tutorial-goal").textContent = TUTORIAL[tutorialIndex].goal + " · Moves " + Math.max(0, tutMoves);
    renderTutorial();
  }

  function successCopy(need) {
    if (need === "match3") return "Nice. Three matching gems clear and new gems fall in.";
    if (need === "pickaxe") return "That match of 4 made a Pickaxe. Tap it later to clear a row.";
    if (need === "drill") return "That L or T made a Drill. It bores a column.";
    if (need === "dynamite") return "That match of 5 made Dynamite. It blasts a 3 by 3 area.";
    if (need === "moves") return "Good. Watch the move count. When moves run out, the stage ends.";
    return "Goals sit above the board. Clear them before you run out of moves.";
  }

  function analyzeBoard(board) {
    let maxRun = 0;
    let hasLT = false;
    const runs = [];
    for (let y = 0; y < 5; y++) {
      let x = 0;
      while (x < 5) {
        let n = 1;
        while (x + n < 5 && board[y][x] && board[y][x] === board[y][x + n]) n++;
        if (n >= 3) {
          maxRun = Math.max(maxRun, n);
          runs.push({ dir: "h", x, y, n, gem: board[y][x] });
        }
        x += n;
      }
    }
    for (let x = 0; x < 5; x++) {
      let y = 0;
      while (y < 5) {
        let n = 1;
        while (y + n < 5 && board[y][x] && board[y][x] === board[y + n][x]) n++;
        if (n >= 3) {
          maxRun = Math.max(maxRun, n);
          runs.push({ dir: "v", x, y, n, gem: board[y][x] });
        }
        y += n;
      }
    }
    for (const h of runs.filter((r) => r.dir === "h")) {
      for (const v of runs.filter((r) => r.dir === "v" && r.gem === h.gem)) {
        const hx1 = h.x, hx2 = h.x + h.n - 1;
        const vy1 = v.y, vy2 = v.y + v.n - 1;
        if (v.x >= hx1 && v.x <= hx2 && h.y >= vy1 && h.y <= vy2) hasLT = true;
      }
    }
    return { maxRun, hasLT };
  }

  function nextTutorial() {
    if (tutorialIndex >= TUTORIAL.length - 1) {
      save.tutorialCompleted = true;
      save.checkpoint = "map";
      persist();
      showScreen("map");
      return;
    }
    tutorialIndex += 1;
    loadTutorialStep();
  }

  function nodePositions() {
    const pts = [];
    for (let i = 0; i < 20; i++) {
      const t = i / 19;
      const x = 50 + Math.sin(t * Math.PI * 2.2) * 22;
      const y = 16 + t * 116;
      pts.push({ level: i + 1, x, y });
    }
    return pts;
  }

  function isUnlocked(level) {
    if (level <= 1) return true;
    return (save.clearedLevels || []).includes(level - 1);
  }

  function unlockedThrough() {
    let n = 1;
    while (n < 20 && isUnlocked(n + 1)) n++;
    return n;
  }

  function renderMap() {
    regenLives();
    $("map-lives").textContent = "Lives " + save.lives;
    $("map-life-timer").textContent = lifeLabel();
    const cleared = new Set(save.clearedLevels || []);
    const finales = [4, 8, 12, 16, 20].filter((id) => cleared.has(id)).length;
    const soot = $("map-soot");
    const boost = $("map-soot-boost");
    let sootStep = 0;
    if (cleared.has(20)) {
      sootStep = 3;
      soot.style.opacity = "0";
      boost.hidden = true;
      boost.style.opacity = "0";
    } else if (finales >= 3) {
      sootStep = 2;
      soot.src = "assets/map-soot/map-soot-light.webp";
      soot.style.opacity = "1";
      boost.hidden = false;
      boost.style.opacity = "0.72";
    } else if (finales >= 1) {
      sootStep = 1;
      soot.src = "assets/map-soot/map-soot-medium.webp";
      soot.style.opacity = "1";
      boost.hidden = true;
      boost.style.opacity = "0";
    } else {
      soot.src = "assets/map-soot/map-soot-heavy.webp";
      soot.style.opacity = "1";
      boost.hidden = true;
      boost.style.opacity = "0";
    }
    const baron = $("map-baron");
    const showBaron = cleared.has(12) && !cleared.has(16);
    baron.hidden = !showBaron;
    if (showBaron) {
      baron.style.left = "78%";
      baron.style.top = "70%";
    }
    if (typeof save.seenSootStep === "number" && sootStep > save.seenSootStep) {
      playShellSfx("assets/sfx-soot-lift.mp3", 0.32);
    }
    if (save.seenSootStep !== sootStep) {
      save.seenSootStep = sootStep;
      persist();
    }
    const openThrough = unlockedThrough();
    const current = Math.min(20, Math.max(save.currentLevel || 1, Math.min(openThrough, 20)));
    const stage = $("map-stage");
    const nodes = $("map-nodes");
    nodes.innerHTML = "";
    const pts = nodePositions();
    const svg = $("map-path");
    svg.innerHTML = "";
    const poly = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    poly.setAttribute("fill", "none");
    poly.setAttribute("stroke", "rgba(232,176,74,0.7)");
    poly.setAttribute("stroke-width", "1.2");
    poly.setAttribute("points", pts.map((p) => p.x + "," + p.y).join(" "));
    svg.appendChild(poly);
    pts.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "level-node";
      btn.style.left = p.x + "%";
      btn.style.top = (p.y / 140 * 100) + "%";
      btn.textContent = String(p.level);
      const playable = isUnlocked(p.level);
      const isCleared = cleared.has(p.level);
      if (isCleared) btn.classList.add("cleared");
      else if (playable) btn.classList.add("playable");
      else btn.classList.add("locked");
      btn.setAttribute("aria-label", playable ? "Level " + p.level : "Level " + p.level + " locked");
      btn.addEventListener("click", () => {
        if (!playable) {
          toast("Level " + p.level + " is still locked. Clear the path to open more of Burrowby.");
          return;
        }
        save.currentLevel = p.level;
        save.checkpoint = "prelevel";
        persist();
        showScreen("prelevel");
      });
      nodes.appendChild(btn);
      if (p.level === current) {
        const pip = $("map-pip");
        pip.style.left = p.x + "%";
        pip.style.top = (p.y / 140 * 100) + "%";
      }
    });
    stage.style.minHeight = "160%";
    const marker = nodes.children[current - 1];
    if (marker) {
      const top = marker.offsetTop - $("map-scroll").clientHeight * 0.55;
      $("map-scroll").scrollTop = Math.max(0, top);
    }
  }

  function dropsToXrp(drops) {
    return (Number(drops) / 1000000).toFixed(2).replace(/\.00$/, "") + " test XRP";
  }

  function currentLevelDef() {
    const id = save.currentLevel || 1;
    const levels = window.DOWNBURROW_LEVELS || [];
    return levels.find((item) => item.id === id) || { id: id, name: "Level " + id, goals: {}, moves: 18 };
  }

  function goalSummary(level) {
    if (level.id === 12) return "Three stages: break hard-stone, gather amber, clear roots, free the Soot Imps, and dig out the opal.";
    const g = level.goals || {};
    const parts = [];
    if (g.collect) g.collect.forEach((item) => {
      parts.push(["teal", "amethyst", "ruby", "amber", "emerald"][item.gem] + " " + item.count);
    });
    if (g.stones) parts.push("break " + g.stones + " hard-stone");
    if (g.roots) parts.push("clear " + g.roots + " roots");
    if (g.soot) parts.push("clear " + g.soot + " soot");
    if (g.imps) parts.push("free " + g.imps + " Soot Imps");
    if (g.opal) parts.push("dig out the opal");
    return "Moves " + level.moves + ". Goal: " + parts.join(", ") + ".";
  }

  function renderPrelevel() {
    regenLives();
    const level = currentLevelDef();
    const title = document.querySelector("#screen-prelevel .goal-card h1");
    const lines = document.querySelectorAll("#screen-prelevel .goal-card p");
    if (title) title.textContent = "Level " + level.id + " · " + level.name;
    if (lines[0]) lines[0].textContent = level.id === 12 ? "Three stages: Topsoil, Bedrock, then the Cavern." : "Area " + level.area + " of Burrowby.";
    if (lines[1]) lines[1].textContent = goalSummary(level);
    $("btn-start-level").textContent = "Start Level " + level.id;
    const prices = (CONFIG.shop && CONFIG.shop.pricesDrops) || {};
    $("price-pick").textContent = dropsToXrp(prices.pickaxe || "1000000");
    $("price-drill").textContent = dropsToXrp(prices.drill || "1500000");
    $("price-dyn").textContent = dropsToXrp(prices.dynamite || "2000000");
    $("price-life").textContent = dropsToXrp(prices.life || "500000");
    $("own-pick").textContent = "· owned " + save.boosters.pickaxe;
    $("own-drill").textContent = "· owned " + save.boosters.drill;
    $("own-dyn").textContent = "· owned " + save.boosters.dynamite;
    $("own-lives").textContent = "· " + save.lives + "/" + MAX_LIVES;
    $("pre-lives-note").textContent = save.lives > 0
      ? "Lives: " + save.lives + " of " + MAX_LIVES + ". Next life: " + lifeLabel() + "."
      : "You are out of lives. Wait for a life to refill, or buy one with test XRP.";
    $("btn-start-level").disabled = save.lives <= 0;
    $("shop-status").textContent = workerUrl()
      ? "Checkout uses XRPL Testnet through the Downburrow Worker."
      : "Xaman checkout needs the Cloudflare Worker and Xumm keys. Guest play of Level 12 still works.";
    $("pay-box").classList.add("hidden");
  }

  async function buyItem(item) {
    if (!workerUrl()) {
      toast("Xaman testnet checkout is not connected yet. Level 12 can still be played with the boosters you already have.");
      return;
    }
    $("shop-status").textContent = "Creating a testnet sign request...";
    try {
      const res = await fetch(workerUrl() + "/api/xumm/create-payload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: save.sessionToken ? "Bearer " + save.sessionToken : ""
        },
        body: JSON.stringify({ item, guestId: save.guestId })
      });
      const data = await res.json();
      if (!res.ok) {
        toast(data.error || "Could not start Xaman checkout.");
        $("shop-status").textContent = data.error || "Checkout failed.";
        return;
      }
      $("pay-box").classList.remove("hidden");
      $("pay-deeplink").href = data.next || "#";
      $("pay-qr").innerHTML = "";
      if (data.qr) {
        const img = document.createElement("img");
        img.src = data.qr;
        img.alt = "Xaman payment QR";
        $("pay-qr").appendChild(img);
      }
      $("shop-status").textContent = "Waiting for the Xaman signature...";
      pollPayment(data.uuid, item);
    } catch (err) {
      toast("Could not reach the shop server.");
      $("shop-status").textContent = "Shop server unavailable.";
    }
  }

  function pollPayment(uuid, item) {
    clearInterval(payPollId);
    payPollId = setInterval(async () => {
      try {
        const res = await fetch(workerUrl() + "/api/xumm/check-payload?uuid=" + encodeURIComponent(uuid));
        const data = await res.json();
        if (data.status === "pending") return;
        clearInterval(payPollId);
        if (data.status === "paid" && data.granted) {
          if (item === "life") save.lives = Math.min(MAX_LIVES, save.lives + 1);
          else save.boosters[item] = (save.boosters[item] || 0) + 1;
          persist();
          renderPrelevel();
          toast("Payment verified on XRPL Testnet. Item added.");
        } else {
          $("shop-status").textContent = data.error || "Payment was not verified. No item was granted.";
        }
      } catch (err) {
        clearInterval(payPollId);
        $("shop-status").textContent = "Could not check the payment.";
      }
    }, 2500);
  }

  function startLevel() {
    regenLives();
    if (save.lives <= 0) {
      toast("You need a life to start this level.");
      return;
    }
    save.lives -= 1;
    if (save.lives < MAX_LIVES && !save.lastHeartRegen) save.lastHeartRegen = Date.now();
    if (save.lives === MAX_LIVES - 1) save.lastHeartRegen = Date.now();
    const levelId = save.currentLevel || 1;
    save.checkpoint = "level" + levelId;
    persist();
    location.href = levelId === 12 ? "level12.html?shell=1" : "play.html?level=" + levelId + "&shell=1";
  }

  function syncSliders() {
    $("music-volume").value = String(Math.round(save.musicVolume * 100));
    $("sfx-volume").value = String(Math.round(save.sfxVolume * 100));
    $("music-volume-val").textContent = Math.round(save.musicVolume * 100) + "%";
    $("sfx-volume-val").textContent = Math.round(save.sfxVolume * 100) + "%";
  }

  function renderAccount() {
    if (save.provider === "apple" || save.provider === "google") {
      $("account-status").textContent = "Signed in with " + (save.provider === "apple" ? "Apple" : "Google") + ". Progress saves to the cloud.";
    } else {
      $("account-status").textContent = "Playing as Guest. Progress is saved on this device and can be upgraded later without losing it.";
    }
  }

  function openSettings(from) {
    previousScreen = from;
    showScreen("settings");
  }

  function bind() {
    $("screen-intro").addEventListener("click", () => {
      if (introCanSkip) finishIntro();
    });
    $("btn-guest").addEventListener("click", loginGuest);
    $("btn-apple").addEventListener("click", () => beginOAuth("apple"));
    $("btn-google").addEventListener("click", () => beginOAuth("google"));
    $("login-settings").addEventListener("click", () => openSettings("login"));
    $("play-settings").addEventListener("click", () => openSettings("play"));
    $("map-settings").addEventListener("click", () => openSettings("map"));
    $("pre-settings").addEventListener("click", () => openSettings("prelevel"));
    $("play-account").addEventListener("click", () => { previousScreen = "play"; showScreen("account"); });
    $("btn-play").addEventListener("click", () => {
      if (!save.storySeen) startStory();
      else if (!save.tutorialCompleted) { showScreen("tutorial"); startTutorial(); }
      else showScreen("map");
    });
    $("skip-btn").addEventListener("click", skipStoryOrTutorial);
    $("tutorial-skip").addEventListener("click", skipStoryOrTutorial);
    $("story-next").addEventListener("click", finishStoryToTutorial);
    $("tutorial-next").addEventListener("click", nextTutorial);
    $("pre-back").addEventListener("click", () => { save.checkpoint = "map"; persist(); showScreen("map"); });
    $("btn-start-level").addEventListener("click", startLevel);
    document.querySelectorAll(".buy-btn").forEach((btn) => {
      btn.addEventListener("click", () => buyItem(btn.dataset.item));
    });
    $("settings-back").addEventListener("click", () => {
      if (previousScreen === "login" && save.loggedIn) showScreen(resumeTarget() === "play" ? "play" : resumeTarget());
      else showScreen(previousScreen || "login");
    });
    $("open-legal").addEventListener("click", () => showScreen("legal"));
    $("legal-back").addEventListener("click", () => showScreen("settings"));
    $("open-account").addEventListener("click", () => { previousScreen = "settings"; showScreen("account"); });
    $("account-back").addEventListener("click", () => showScreen(previousScreen === "settings" ? "settings" : "play"));
    $("account-apple").addEventListener("click", () => beginOAuth("apple"));
    $("account-google").addEventListener("click", () => beginOAuth("google"));
    $("music-volume").addEventListener("input", () => {
      save.musicVolume = Number($("music-volume").value) / 100;
      $("music-volume-val").textContent = $("music-volume").value + "%";
      applyStoryVolume();
      persist();
    });
    $("sfx-volume").addEventListener("input", () => {
      save.sfxVolume = Number($("sfx-volume").value) / 100;
      $("sfx-volume-val").textContent = $("sfx-volume").value + "%";
      persist();
      playGlitchSound();
    });
    window.addEventListener("resize", () => {
      if ($("screen-intro").classList.contains("active")) drawIntro(0, 0);
    });
  }

  function consumeAuthReturn() {
    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    const token = hash.get("session");
    const provider = hash.get("provider");
    if (token && (provider === "apple" || provider === "google")) {
      save.sessionToken = token;
      save.provider = provider;
      save.loggedIn = true;
      save.userId = hash.get("user") || save.userId;
      persist();
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function boot() {
    consumeAuthReturn();
    bind();
    startLifeTicker();
    regenLives();
    const params = new URLSearchParams(location.search);
    const forced = params.get("screen");
    if (forced && screens.includes(forced)) {
      if (forced === "story") startStory();
      else if (forced === "tutorial") { showScreen("tutorial"); startTutorial(); }
      else showScreen(forced);
      return;
    }
    if (save.loggedIn && save.introSeen) {
      showScreen(resumeTarget());
      if (resumeTarget() === "tutorial") startTutorial();
      return;
    }
    runIntro();
  }

  boot();
})();
