(function () {
  const REVIEW = new URLSearchParams(location.search).get("review") === "1";
  const SAVE_KEY = REVIEW ? "downburrow.review.v1" : "downburrow.save.v1";
  const CONFIG = window.DOWNBURROW_CONFIG || {};
  const MAX_LIVES = 5;
  const LIFE_MS = 20 * 60 * 1000;
  const MUSIC = (CONFIG.music || {});
  const INTRO = MUSIC.intro || {};
  const GEMS = {
    ruby: "assets/gem-ruby.png",
    sapphire: "assets/gem-teal.png",
    emerald: "assets/gem-emerald.png",
    amber: "assets/gem-amber.png",
    amethyst: "assets/gem-amethyst.png",
    crystal: "assets/gem-crystal.png"
  };
  const GEM_INDEX = { sapphire: 0, amethyst: 1, ruby: 2, amber: 3, emerald: 4, crystal: 5 };
  const GEM_SRC = ["assets/gem-teal.png", "assets/gem-amethyst.png", "assets/gem-ruby.png", "assets/gem-amber.png", "assets/gem-emerald.png", "assets/gem-crystal.png"];
  const TUT_MASK = ["#####", "#####", "#####", "#####", "#####"];
  const TUTORIAL = [
    {
      title: "Drag the glowing gem down to make a line of 3.",
      goal: "Match 3",
      moves: 8,
      guided: true,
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
      title: "Drag the amber down. A match of 4 makes a Pickaxe.",
      goal: "Make a Pickaxe",
      moves: 6,
      guided: true,
      board: [
        ["ruby", "ruby", "amber", "ruby", "emerald"],
        ["sapphire", "emerald", "ruby", "crystal", "amethyst"],
        ["emerald", "amber", "crystal", "amethyst", "sapphire"],
        ["amber", "crystal", "amethyst", "sapphire", "emerald"],
        ["crystal", "amethyst", "sapphire", "emerald", "amber"]
      ],
      hint: [[2, 0], [2, 1]],
      need: "pickaxe"
    },
    {
      title: "Drag the sapphire down. An L or T makes a Drill.",
      goal: "Make a Drill",
      moves: 6,
      guided: true,
      board: [
        ["amber", "ruby", "emerald", "crystal", "sapphire"],
        ["crystal", "ruby", "amber", "sapphire", "emerald"],
        ["ruby", "sapphire", "ruby", "emerald", "amber"],
        ["emerald", "ruby", "crystal", "sapphire", "crystal"],
        ["crystal", "emerald", "sapphire", "amber", "emerald"]
      ],
      hint: [[1, 2], [1, 3]],
      need: "drill"
    },
    {
      title: "Drag the amber down. A match of 5 makes Dynamite.",
      goal: "Make Dynamite",
      moves: 6,
      guided: true,
      board: [
        ["ruby", "ruby", "amber", "ruby", "ruby"],
        ["sapphire", "emerald", "ruby", "crystal", "amethyst"],
        ["emerald", "amber", "crystal", "amethyst", "sapphire"],
        ["amber", "crystal", "amethyst", "sapphire", "emerald"],
        ["crystal", "amethyst", "sapphire", "emerald", "amber"]
      ],
      hint: [[2, 0], [2, 1]],
      need: "dynamite"
    },
    {
      title: "Each match costs a move. Collect 6 rubies before moves run out.",
      goal: "Moves and goals",
      moves: 8,
      guided: false,
      goals: { collect: [{ gem: 2, count: 6 }] },
      board: [
        ["ruby", "sapphire", "ruby", "amber", "crystal"],
        ["emerald", "ruby", "amber", "crystal", "sapphire"],
        ["amber", "emerald", "crystal", "sapphire", "ruby"],
        ["crystal", "amber", "sapphire", "ruby", "emerald"],
        ["sapphire", "crystal", "emerald", "amethyst", "amber"]
      ],
      hint: null,
      need: "goals"
    },
    {
      title: "Tap Pickaxe, then tap a gem. Held boosters clear a tile.",
      goal: "Held booster",
      moves: 6,
      guided: false,
      board: [
        ["ruby", "sapphire", "emerald", "amber", "crystal"],
        ["sapphire", "emerald", "amber", "crystal", "amethyst"],
        ["emerald", "amber", "crystal", "amethyst", "sapphire"],
        ["amber", "crystal", "amethyst", "sapphire", "emerald"],
        ["crystal", "amethyst", "sapphire", "emerald", "amber"]
      ],
      hint: null,
      need: "booster"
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
  let storyDone = false;
  let storySyncId = 0;
  let storyFailed = false;
  let userGestured = false;
  let loginMusicWanted = false;
  let tutorialIndex = 0;
  let tutBoard = [];
  let tutSelected = null;
  let tutMoves = 0;
  let tutSolved = false;
  let audioCtx = null;
  let storyVideo = $("story-video");
  let storyAudio = $("story-audio");
  let loginMusic = $("login-music");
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
      unlockAllLevels: false,
      pipAdvanceFrom: 0,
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
    if (name !== "story") stopStoryPlayback();
    if (name === "login") startLoginMusic();
    else stopLoginMusic();
    if (name === "map") renderMap();
    if (name === "prelevel") renderPrelevel();
    if (name === "account") renderAccount();
    if (name === "settings") {
      syncSliders();
      syncReviewChrome();
    }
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

  function musicLevel() {
    return Math.max(0, Math.min(1, typeof save.musicVolume === "number" ? save.musicVolume : 0.7));
  }

  function applyStoryVolume() {
    const vol = musicLevel();
    if (storyAudio) storyAudio.volume = vol;
    if (storyVideo) storyVideo.volume = vol;
  }

  function applyLoginVolume() {
    if (!loginMusic) return;
    const gain = typeof MUSIC.loginGain === "number" ? MUSIC.loginGain : 0.42;
    loginMusic.volume = Math.max(0, Math.min(1, musicLevel() * gain));
  }

  function canPlayType(el, type) {
    try { return !!(el && el.canPlayType && el.canPlayType(type)); } catch (err) { return false; }
  }

  function pickStorySources() {
    const video = $("story-video");
    const webmOk = canPlayType(video, 'video/webm; codecs="vp9"') || canPlayType(video, "video/webm");
    if (webmOk) {
      const oggOk = canPlayType(storyAudio, 'audio/ogg; codecs="opus"') || canPlayType(storyAudio, "audio/ogg");
      return {
        video: INTRO.videoWebm || "assets/intro/downburrow-intro-final-silent.webm",
        audio: oggOk ? (INTRO.audioOgg || "assets/intro/downburrow-intro-audio.ogg") : (INTRO.audioM4a || "assets/intro/downburrow-intro-audio.m4a"),
        muxed: false
      };
    }
    return {
      video: INTRO.videoMp4 || "assets/intro/downburrow-intro-final.mp4",
      audio: null,
      muxed: true
    };
  }

  function stopStorySync() {
    if (storySyncId) cancelAnimationFrame(storySyncId);
    storySyncId = 0;
  }

  function syncStoryAudio() {
    stopStorySync();
    function tick() {
      if (!$("screen-story").classList.contains("active") || !storyVideo || !storyAudio || storyAudio.paused) return;
      if (Math.abs((storyAudio.currentTime || 0) - (storyVideo.currentTime || 0)) > 0.12) {
        try { storyAudio.currentTime = storyVideo.currentTime; } catch (err) {}
      }
      storySyncId = requestAnimationFrame(tick);
    }
    storySyncId = requestAnimationFrame(tick);
  }

  function showStoryFallback() {
    storyFailed = true;
    storyDone = true;
    save.storySeen = true;
    persist();
    const stage = $("story-stage");
    if (stage) stage.classList.remove("playing");
    if (storyVideo) {
      storyVideo.pause();
      storyVideo.removeAttribute("src");
    }
    if (storyAudio) storyAudio.pause();
    $("story-next").classList.remove("hidden");
  }

  function finishStoryPlayback() {
    storyDone = true;
    save.storySeen = true;
    persist();
    stopStorySync();
    if (storyAudio) storyAudio.pause();
    $("story-next").classList.remove("hidden");
  }

  function stopStoryPlayback() {
    stopStorySync();
    if (storyVideo) {
      storyVideo.pause();
    }
    if (storyAudio) storyAudio.pause();
  }

  function startLoginMusic() {
    loginMusicWanted = true;
    if (!loginMusic) return;
    if (!loginMusic.src) loginMusic.src = MUSIC.login || "assets/login-music-magical-storytime.mp3";
    applyLoginVolume();
    if (musicLevel() <= 0.01) {
      loginMusic.pause();
      return;
    }
    const play = loginMusic.play();
    if (play && play.catch) {
      play.catch(() => {
        /* Autoplay is blocked until the first tap. */
      });
    }
  }

  function stopLoginMusic() {
    loginMusicWanted = false;
    if (loginMusic) loginMusic.pause();
  }

  function unlockAudioFromGesture() {
    userGestured = true;
    ensureAudio();
    if (loginMusicWanted && $("screen-login") && $("screen-login").classList.contains("active")) startLoginMusic();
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
      if ($("screen-prelevel").classList.contains("active")) {
        $("pre-lives-count").textContent = String(save.lives);
        $("pre-life-timer").textContent = lifeLabel();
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
    storyDone = false;
    storyFailed = false;
    save.checkpoint = "story";
    persist();
    showScreen("story");
    $("story-next").classList.add("hidden");
    const stage = $("story-stage");
    stage.classList.remove("playing");
    const poster = $("story-poster");
    poster.src = INTRO.poster || "assets/intro/downburrow-intro-poster-1280x720.jpg";
    storyVideo = $("story-video");
    storyAudio = $("story-audio");
    const sources = pickStorySources();
    storyVideo.poster = poster.src;
    storyVideo.src = sources.video;
    storyVideo.muted = !!sources.audio;
    applyStoryVolume();
    if (sources.audio) {
      storyAudio.src = sources.audio;
      storyAudio.currentTime = 0;
    } else {
      storyAudio.removeAttribute("src");
    }

    const failTimer = setTimeout(() => {
      if (!storyDone && storyVideo.readyState < 2) showStoryFallback();
    }, 8000);

    storyVideo.onerror = showStoryFallback;
    storyVideo.onended = finishStoryPlayback;
    storyVideo.ontimeupdate = () => {
      if (!storyDone && storyVideo.duration && storyVideo.currentTime >= storyVideo.duration - 0.12) finishStoryPlayback();
    };
    if (storyAudio) {
      storyAudio.onended = () => {
        if (!storyDone && storyVideo && storyVideo.duration && storyVideo.currentTime >= storyVideo.duration - 0.4) finishStoryPlayback();
      };
    }
    storyVideo.onplaying = () => {
      clearTimeout(failTimer);
      stage.classList.add("playing");
    };

    const videoPlay = storyVideo.play();
    if (videoPlay && videoPlay.catch) {
      videoPlay.catch((err) => {
        if (err && err.name === "AbortError") return;
        showStoryFallback();
      });
    }
    if (sources.audio) {
      const audioPlay = storyAudio.play();
      if (audioPlay && audioPlay.catch) audioPlay.catch(() => {});
      syncStoryAudio();
    }
  }

  function finishStoryToTutorial() {
    save.storySeen = true;
    save.checkpoint = "tutorial";
    persist();
    stopStoryPlayback();
    showScreen("tutorial");
    startTutorial();
  }

  function skipStoryOrTutorial() {
    if ($("screen-story").classList.contains("active")) {
      save.storySeen = true;
      save.tutorialCompleted = true;
      save.checkpoint = "map";
      persist();
      stopStoryPlayback();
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

  let tutState = null;
  let tutBusy = false;
  let tutArmed = false;
  let tutPointer = null;
  let tutReady = false;
  let handTimer = 0;

  function makeTutState(step) {
    const level = { id: 90 + tutorialIndex, moves: step.moves, colors: 6, mask: TUT_MASK, goals: step.goals || {}, place: {} };
    const state = DownburrowRules.createState(level, 40 + tutorialIndex);
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        state.board[y][x].gem = GEM_INDEX[step.board[y][x]];
        state.board[y][x].special = null;
        state.board[y][x].obstacle = null;
      }
    }
    state.moves = step.moves;
    state.collected = {};
    return state;
  }

  function sayTutorial(text) {
    if (!window.DownburrowDialogue) return;
    DownburrowDialogue.say({
      host: $("tutorial-dialogue"),
      speaker: "pip",
      name: "Pip",
      text: text,
      inline: true
    });
  }

  function startTutorial() {
    tutorialIndex = 0;
    tutReady = false;
    loadTutorialStep();
  }

  function loadTutorialStep() {
    const step = TUTORIAL[tutorialIndex];
    tutState = makeTutState(step);
    tutSelected = null;
    tutMoves = step.moves;
    tutSolved = false;
    tutArmed = false;
    tutBusy = false;
    sayTutorial(step.title);
    $("tutorial-step").textContent = "Step " + (tutorialIndex + 1) + " of " + TUTORIAL.length;
    $("tutorial-goal").textContent = goalLabel(step);
    $("tutorial-next").classList.add("hidden");
    $("tutorial-next").textContent = "Next";
    $("tut-boosters").classList.toggle("hidden", step.need !== "booster");
    $("tut-boosters").querySelector(".tut-boost").classList.remove("armed");
    renderTutorial();
    startHand();
  }

  function goalLabel(step) {
    if (step.need === "goals") {
      const have = Math.min(6, (tutState && tutState.collected[2]) || 0);
      return "Ruby " + have + "/6 · Moves " + Math.max(0, tutState ? tutState.moves : step.moves);
    }
    return step.goal + " · Moves " + Math.max(0, tutState ? tutState.moves : step.moves);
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
        const cell = tutState.board[y][x];
        if (cell.gem != null) {
          const img = document.createElement("img");
          img.src = GEM_SRC[cell.gem] || GEM_SRC[2];
          img.alt = "gem";
          btn.appendChild(img);
        }
        if (cell.special) {
          const badge = document.createElement("img");
          badge.src = cell.special === "pickaxe" ? "assets/booster-pickaxe.png" : cell.special === "drill" ? "assets/booster-drill.png" : "assets/booster-dynamite.png";
          badge.alt = cell.special;
          badge.style.position = "absolute";
          badge.style.width = "42%";
          btn.style.position = "relative";
          btn.appendChild(badge);
        }
        board.appendChild(btn);
      }
    }
  }

  function cellFromPoint(x, y) {
    const el = document.elementFromPoint(x, y);
    const cell = el && el.closest ? el.closest(".tut-cell") : null;
    if (!cell) return null;
    return [Number(cell.dataset.x), Number(cell.dataset.y)];
  }

  function neighbors(a, b) {
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
  }

  function sameHint(a, b, hint) {
    if (!hint) return false;
    const one = hint[0], two = hint[1];
    return (a[0] === one[0] && a[1] === one[1] && b[0] === two[0] && b[1] === two[1])
      || (a[0] === two[0] && a[1] === two[1] && b[0] === one[0] && b[1] === one[1]);
  }

  function shakeBoard() {
    const board = $("tutorial-board");
    board.classList.remove("shake");
    void board.offsetWidth;
    board.classList.add("shake");
  }

  function hasSpecial(kind) {
    for (let y = 0; y < tutState.rows; y++) {
      for (let x = 0; x < tutState.cols; x++) if (tutState.board[y][x].special === kind) return true;
    }
    return false;
  }

  function markSolved(copy) {
    tutSolved = true;
    stopHand();
    sayTutorial(copy);
    $("tutorial-next").classList.remove("hidden");
  }

  function checkStepSolved() {
    const need = TUTORIAL[tutorialIndex].need;
    if (need === "match3") markSolved("Nice. Three matching gems clear.");
    if (need === "pickaxe" && hasSpecial("pickaxe")) markSolved("That match of 4 made a Pickaxe.");
    if (need === "drill" && hasSpecial("drill")) markSolved("That L or T made a Drill.");
    if (need === "dynamite" && hasSpecial("dynamite")) markSolved("That match of 5 made Dynamite.");
    if (need === "goals" && (tutState.collected[2] || 0) >= 6) markSolved("Goal done, and you still had moves.");
    if (need === "pickaxe" && !hasSpecial("pickaxe")) shakeBoard();
    if (need === "drill" && !hasSpecial("drill")) shakeBoard();
    if (need === "dynamite" && !hasSpecial("dynamite")) shakeBoard();
  }

  function bounceSwap(x1, y1, x2, y2) {
    tutBusy = true;
    const a = $("tutorial-board").querySelector('.tut-cell[data-x="' + x1 + '"][data-y="' + y1 + '"]');
    const b = $("tutorial-board").querySelector('.tut-cell[data-x="' + x2 + '"][data-y="' + y2 + '"]');
    if (a && b) {
      const horizontal = y1 === y2;
      a.style.transform = horizontal ? "translateX(70%)" : "translateY(70%)";
      b.style.transform = horizontal ? "translateX(-70%)" : "translateY(-70%)";
    }
    setTimeout(() => {
      if (a) a.style.transform = "";
      if (b) b.style.transform = "";
      tutBusy = false;
      renderTutorial();
    }, 180);
  }

  function tryTutSwap(x1, y1, x2, y2) {
    if (tutSolved || tutBusy || !tutState) return;
    const step = TUTORIAL[tutorialIndex];
    if (!neighbors([x1, y1], [x2, y2])) {
      shakeBoard();
      return;
    }
    if (step.guided && !sameHint([x1, y1], [x2, y2], step.hint)) {
      shakeBoard();
      tutSelected = null;
      renderTutorial();
      return;
    }
    if (!DownburrowRules.canSwap(tutState, x1, y1, x2, y2)) {
      bounceSwap(x1, y1, x2, y2);
      tutSelected = null;
      return;
    }
    DownburrowRules.applyMove(tutState, [x1, y1, x2, y2]);
    tutSelected = null;
    tutMoves = tutState.moves;
    $("tutorial-goal").textContent = goalLabel(step);
    renderTutorial();
    if (step.guided) checkStepSolved();
    else if (step.need === "goals") {
      if ((tutState.collected[2] || 0) >= 6) markSolved("Goal done, and you still had moves.");
      else if (tutState.moves <= 0) {
        toast("Moves ran out. Try the goal again.");
        loadTutorialStep();
      }
    }
  }

  function useTutBooster(x, y) {
    if (!tutArmed || tutSolved) return;
    const cell = tutState.board[y][x];
    cell.gem = null;
    cell.special = null;
    tutState.moves -= 1;
    DownburrowRules.settle(tutState);
    tutArmed = false;
    $("tut-boosters").querySelector(".tut-boost").classList.remove("armed");
    $("tutorial-goal").textContent = goalLabel(TUTORIAL[tutorialIndex]);
    renderTutorial();
    markSolved("You're ready!");
    $("tutorial-next").textContent = "To the map";
    tutReady = true;
  }

  function onTutPointerDown(ev) {
    if (tutBusy || tutSolved) return;
    const cell = cellFromPoint(ev.clientX, ev.clientY);
    if (!cell) return;
    tutPointer = { x: ev.clientX, y: ev.clientY, cell: cell };
  }

  function onTutPointerUp(ev) {
    if (!tutPointer || tutBusy) return;
    const start = tutPointer;
    tutPointer = null;
    const end = cellFromPoint(ev.clientX, ev.clientY) || start.cell;
    const step = TUTORIAL[tutorialIndex];
    if (step.need === "booster" && tutArmed) {
      useTutBooster(end[0], end[1]);
      return;
    }
    const dx = ev.clientX - start.x;
    const dy = ev.clientY - start.y;
    if (Math.hypot(dx, dy) > 18) {
      const target = Math.abs(dx) > Math.abs(dy)
        ? [start.cell[0] + (dx > 0 ? 1 : -1), start.cell[1]]
        : [start.cell[0], start.cell[1] + (dy > 0 ? 1 : -1)];
      if (target[0] < 0 || target[1] < 0 || target[0] > 4 || target[1] > 4) { shakeBoard(); return; }
      tryTutSwap(start.cell[0], start.cell[1], target[0], target[1]);
      return;
    }
    if (!tutSelected) {
      tutSelected = start.cell;
      renderTutorial();
      return;
    }
    if (tutSelected[0] === start.cell[0] && tutSelected[1] === start.cell[1]) {
      tutSelected = null;
      renderTutorial();
      return;
    }
    if (!neighbors(tutSelected, start.cell)) {
      tutSelected = start.cell;
      renderTutorial();
      return;
    }
    tryTutSwap(tutSelected[0], tutSelected[1], start.cell[0], start.cell[1]);
  }

  function startHand() {
    stopHand();
    const step = TUTORIAL[tutorialIndex];
    const hand = $("tut-hand");
    if (!step.guided || !step.hint) {
      hand.hidden = true;
      return;
    }
    hand.hidden = false;
    const place = (p) => {
      const cell = $("tutorial-board").querySelector('.tut-cell[data-x="' + p[0] + '"][data-y="' + p[1] + '"]');
      const wrap = $("tutorial-board-wrap").getBoundingClientRect();
      const r = cell.getBoundingClientRect();
      hand.style.left = (r.left - wrap.left + r.width / 2 - 21) + "px";
      hand.style.top = (r.top - wrap.top + r.height / 2 - 28) + "px";
    };
    let atEnd = false;
    place(step.hint[0]);
    handTimer = setInterval(() => {
      atEnd = !atEnd;
      hand.style.transition = "left 0.7s ease, top 0.7s ease";
      place(atEnd ? step.hint[1] : step.hint[0]);
    }, 900);
  }

  function stopHand() {
    clearInterval(handTimer);
    const hand = $("tut-hand");
    if (hand) hand.hidden = true;
  }

  function nextTutorial() {
    if (tutReady || tutorialIndex >= TUTORIAL.length - 1 && tutSolved) {
      save.tutorialCompleted = true;
      save.checkpoint = "map";
      persist();
      stopHand();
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
    if (REVIEW && save.unlockAllLevels) return level >= 1 && level <= 20;
    if (level <= 1) return true;
    return (save.clearedLevels || []).includes(level - 1);
  }

  function unlockedThrough() {
    let n = 1;
    while (n < 20 && isUnlocked(n + 1)) n++;
    return n;
  }

  function currentMapLevel() {
    const cleared = new Set(save.clearedLevels || []);
    for (let level = 1; level <= 20; level++) {
      if (!cleared.has(level)) return level;
    }
    return 20;
  }

  function syncReviewChrome() {
    const pill = $("review-pill");
    if (pill) pill.classList.toggle("hidden", !REVIEW);
    const reset = $("reset-review");
    if (reset) reset.classList.toggle("hidden", !REVIEW);
    const unlockRow = $("unlock-all-row");
    if (unlockRow) unlockRow.classList.toggle("hidden", !REVIEW);
    const unlock = $("unlock-all-levels");
    if (unlock) unlock.checked = !!(REVIEW && save.unlockAllLevels);
  }

  function setUnlockAllLevels(on) {
    if (!REVIEW) return;
    save.unlockAllLevels = !!on;
    persist();
    syncReviewChrome();
  }

  function resetReviewSave() {
    if (!REVIEW) return;
    localStorage.removeItem(SAVE_KEY);
    location.href = "index.html?review=1";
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
      if (!save.baronCameoSeen && window.DownburrowDialogue) {
        DownburrowDialogue.say({
          host: $("map-dialogue"),
          speaker: "baron",
          name: "Baron Grubbin",
          text: "You dug out one opal. The rest of Burrowby still belongs to me.",
          onContinue: function () {
            save.baronCameoSeen = true;
            persist();
            DownburrowDialogue.clear($("map-dialogue"));
          }
        });
      }
    } else if (window.DownburrowDialogue) {
      DownburrowDialogue.clear($("map-dialogue"));
    }
    if (typeof save.seenSootStep === "number" && sootStep > save.seenSootStep) {
      playShellSfx("assets/sfx-soot-lift.mp3", 0.32);
    }
    if (save.seenSootStep !== sootStep) {
      save.seenSootStep = sootStep;
      persist();
    }
    const current = currentMapLevel();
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
      else {
        btn.classList.add("locked");
        const lock = document.createElement("span");
        lock.className = "node-lock";
        lock.setAttribute("aria-hidden", "true");
        btn.appendChild(lock);
      }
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
    });
    placeMapPip(pts, current);
    stage.style.minHeight = "160%";
    const marker = nodes.children[current - 1];
    if (marker) {
      const top = marker.offsetTop - $("map-scroll").clientHeight * 0.55;
      $("map-scroll").scrollTop = Math.max(0, top);
    }
  }

  function placeMapPip(pts, current) {
    const pip = $("map-pip");
    const dest = pts[current - 1];
    if (!pip || !dest) return;
    pip.dataset.level = String(current);
    const fromLevel = Number(save.pipAdvanceFrom) || 0;
    const from = fromLevel >= 1 && fromLevel <= 20 && fromLevel !== current ? pts[fromLevel - 1] : null;
    pip.classList.remove("walking");
    if (from) {
      pip.style.left = from.x + "%";
      pip.style.top = (from.y / 140 * 100) + "%";
      save.pipAdvanceFrom = 0;
      persist();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          pip.classList.add("walking");
          pip.style.left = dest.x + "%";
          pip.style.top = (dest.y / 140 * 100) + "%";
        });
      });
      return;
    }
    pip.style.left = dest.x + "%";
    pip.style.top = (dest.y / 140 * 100) + "%";
  }

  function dropsToXrp(drops) {
    return (Number(drops) / 1000000).toFixed(2).replace(/\.00$/, "") + " test XRP";
  }

  function shopPrices() {
    return (CONFIG.shop && CONFIG.shop.pricesDrops) || {};
  }

  function bundleSumDrops() {
    const prices = shopPrices();
    return Number(prices.pickaxe || 1000000) + Number(prices.drill || 1500000) + Number(prices.dynamite || 2000000) + 2 * Number(prices.life || 500000);
  }

  function bundlePriceDrops() {
    const shop = CONFIG.shop || {};
    const rate = Number(shop.xrpUsdRate || 2.5);
    const discountUsd = Number(shop.bundleDiscountUsd || 1);
    const discountDrops = rate > 0 ? Math.round((discountUsd / rate) * 1000000) : 0;
    const raw = Math.max(0, bundleSumDrops() - discountDrops);
    return Math.round(raw / 10000) * 10000;
  }

  function goalChips(level) {
    const g = level.goals || {};
    const chips = [];
    const gems = [
      ["assets/gem-teal.png", "Teal"],
      ["assets/gem-amethyst.png", "Amethyst"],
      ["assets/gem-ruby.png", "Ruby"],
      ["assets/gem-amber.png", "Amber"],
      ["assets/gem-emerald.png", "Emerald"]
    ];
    if (g.collect) g.collect.forEach((item) => chips.push({ icon: gems[item.gem][0], label: String(item.count), name: gems[item.gem][1] }));
    if (g.amber) chips.push({ icon: "assets/gem-amber.png", label: String(g.amber), name: "Amber" });
    if (g.stones) chips.push({ icon: "assets/blockers/blocker-hard-stone.webp", label: String(g.stones), name: "Hard stone" });
    if (g.roots) chips.push({ icon: "assets/blockers/blocker-roots.webp", label: String(g.roots), name: "Roots" });
    if (g.soot) chips.push({ icon: "assets/blockers/blocker-soot.webp", label: String(g.soot), name: "Soot" });
    if (g.imps) chips.push({ icon: "assets/soot-imp.png", label: String(g.imps), name: "Soot Imps" });
    if (g.opal) chips.push({ icon: "assets/blockers/blocker-opal.webp", label: "1", name: "Opal" });
    return chips;
  }

  let purchasedItem = "";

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
    if (!isUnlocked(save.currentLevel || 1)) {
      showScreen("map");
      return;
    }
    const level = currentLevelDef();
    const areaBg = {
      1: "bg-01-mine-mouth",
      2: "bg-02-market-row",
      3: "bg-03-headframe",
      4: "bg-04-lantern-lane",
      5: "bg-05-burrowby-gate"
    };
    const cleared = (save.clearedLevels || []).includes(level.id);
    const bg = "assets/backgrounds/" + (areaBg[level.area] || areaBg[1]) + (cleared ? "-clean" : "-sooty") + ".webp";
    $("screen-prelevel").style.backgroundImage = 'linear-gradient(180deg, rgba(8,16,28,0.28), rgba(8,16,28,0.78)), url("' + bg + '")';
    $("pre-level-num").textContent = "Level " + level.id;
    $("pre-level-name").textContent = level.name || ("Level " + level.id);
    const goals = $("pre-goals");
    goals.innerHTML = "";
    goalChips(level).forEach((chip) => {
      const el = document.createElement("span");
      el.className = "pre-goal";
      el.title = chip.name;
      const img = document.createElement("img");
      img.src = chip.icon;
      img.alt = chip.name;
      const count = document.createElement("b");
      count.textContent = chip.label;
      el.appendChild(img);
      el.appendChild(count);
      goals.appendChild(el);
    });
    $("pre-moves").textContent = level.moves + (level.stages === 3 ? " moves · 3 stages" : " moves");
    const stars = level.stars || [3, 6];
    $("pre-stars").textContent = "★ clear · ★★ " + stars[0] + " left · ★★★ " + stars[1] + " left";
    $("btn-start-level").textContent = "PLAY";
    const prices = shopPrices();
    $("price-pick").textContent = dropsToXrp(prices.pickaxe || "1000000");
    $("price-drill").textContent = dropsToXrp(prices.drill || "1500000");
    $("price-dyn").textContent = dropsToXrp(prices.dynamite || "2000000");
    $("price-life").textContent = dropsToXrp(prices.life || "500000");
    $("bundle-was").textContent = dropsToXrp(bundleSumDrops());
    $("bundle-price").textContent = dropsToXrp(bundlePriceDrops());
    $("own-pick").textContent = "Owned " + save.boosters.pickaxe;
    $("own-drill").textContent = "Owned " + save.boosters.drill;
    $("own-dyn").textContent = "Owned " + save.boosters.dynamite;
    $("own-lives").textContent = "Lives " + save.lives + "/" + MAX_LIVES;
    $("pre-lives-count").textContent = String(save.lives);
    $("pre-life-timer").textContent = lifeLabel();
    $("pre-lives-note").textContent = save.lives > 0
      ? "Next life: " + lifeLabel() + "."
      : "You are out of lives. Wait for a life to refill, or buy one with test XRP.";
    $("btn-start-level").disabled = save.lives <= 0;
    document.querySelectorAll(".shop-item").forEach((card) => {
      const bought = card.dataset.item === purchasedItem;
      card.classList.toggle("purchased-state", bought);
      const mark = card.querySelector(".purchased");
      if (mark) mark.classList.toggle("hidden", !bought);
    });
    $("bundle-cta").textContent = purchasedItem === "bundle" ? "Purchased!" : "Buy bundle";
    $("shop-status").textContent = workerUrl()
      ? "Checkout uses XRPL Testnet through the Downburrow Worker. No real XRP is used."
      : "Xaman checkout needs the Cloudflare Worker and Xumm keys. You can still play with the boosters you already have.";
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
          else if (item === "bundle") {
            save.boosters.pickaxe = (save.boosters.pickaxe || 0) + 1;
            save.boosters.drill = (save.boosters.drill || 0) + 1;
            save.boosters.dynamite = (save.boosters.dynamite || 0) + 1;
            save.lives = Math.min(MAX_LIVES, save.lives + 2);
          } else save.boosters[item] = (save.boosters[item] || 0) + 1;
          purchasedItem = item;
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
    const levelId = save.currentLevel || 1;
    if (!isUnlocked(levelId)) {
      toast("Level " + levelId + " is still locked. Clear the path to open more of Burrowby.");
      showScreen("map");
      return;
    }
    if (save.lives <= 0) {
      toast("You need a life to start this level.");
      return;
    }
    save.lives -= 1;
    if (save.lives < MAX_LIVES && !save.lastHeartRegen) save.lastHeartRegen = Date.now();
    if (save.lives === MAX_LIVES - 1) save.lastHeartRegen = Date.now();
    save.checkpoint = "level" + levelId;
    persist();
    location.href = "play.html?level=" + levelId + "&shell=1" + (REVIEW ? "&review=1" : "");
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
    document.addEventListener("pointerdown", unlockAudioFromGesture, { passive: true });
    document.addEventListener("keydown", unlockAudioFromGesture);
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
      userGestured = true;
      if (!save.storySeen) startStory();
      else if (!save.tutorialCompleted) { showScreen("tutorial"); startTutorial(); }
      else showScreen("map");
    });
    $("skip-btn").addEventListener("click", skipStoryOrTutorial);
    $("tutorial-skip").addEventListener("click", skipStoryOrTutorial);
    $("story-next").addEventListener("click", finishStoryToTutorial);
    $("tutorial-next").addEventListener("click", nextTutorial);
    $("tutorial-board").addEventListener("pointerdown", onTutPointerDown);
    $("tutorial-board").addEventListener("pointerup", onTutPointerUp);
    $("tut-boosters").querySelector(".tut-boost").addEventListener("click", () => {
      if (TUTORIAL[tutorialIndex].need !== "booster" || tutSolved) return;
      tutArmed = !tutArmed;
      $("tut-boosters").querySelector(".tut-boost").classList.toggle("armed", tutArmed);
    });
    $("pre-back").addEventListener("click", () => { save.checkpoint = "map"; persist(); showScreen("map"); });
    $("btn-start-level").addEventListener("click", startLevel);
    document.querySelectorAll(".buy-btn").forEach((btn) => {
      btn.addEventListener("click", () => buyItem(btn.dataset.item));
    });
    $("settings-back").addEventListener("click", () => {
      if (previousScreen === "login" && save.loggedIn) showScreen(resumeTarget() === "play" ? "play" : resumeTarget());
      else showScreen(previousScreen || "login");
    });
    if ($("reset-review")) $("reset-review").addEventListener("click", resetReviewSave);
    if ($("unlock-all-levels")) {
      $("unlock-all-levels").addEventListener("change", () => {
        setUnlockAllLevels($("unlock-all-levels").checked);
      });
    }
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
      applyLoginVolume();
      if (loginMusicWanted) startLoginMusic();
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
    syncReviewChrome();
    bind();
    startLifeTicker();
    regenLives();
    const params = new URLSearchParams(location.search);
    const forced = params.get("screen");
    if (params.get("level")) save.currentLevel = Math.max(1, Math.min(20, Number(params.get("level")) || 1));
    if (params.get("purchased")) purchasedItem = params.get("purchased");
    if (forced && screens.includes(forced)) {
      if (forced === "story") startStory();
      else if (forced === "tutorial") { showScreen("tutorial"); startTutorial(); }
      else if (forced === "prelevel" && !isUnlocked(save.currentLevel || 1)) showScreen("map");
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
