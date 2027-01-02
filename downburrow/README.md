# Downburrow

Playable game shell for Downburrow, with levels 1–20 on the Burrowby map.

- `index.html` is the shell: intro, login, settings, legal, story, tutorial, Burrowby map, and pre-level shop.
- `index.html?review=1` is review mode: the normal flow on a separate save. Levels unlock one at a time, and Pip stands on the first unfinished level. Settings can unlock every level for checking, or reset the review save back to level 1. After a review win, Next level opens the next pre-level screen.
- The story intro is the approved 9:16 video. Chrome and Firefox play `assets/intro/downburrow-intro-final-silent.webm` with `downburrow-intro-audio.ogg` (`.m4a` on Safari). Safari/iOS can fall back to the muxed `downburrow-intro-final.mp4`. The poster shows while the video loads. Skip stays available, and Next appears at the end and opens the tutorial.
- Login loops `assets/login-music-magical-storytime.mp3`, scaled by the music volume setting. `config.js` `music.level` and `music.levels` choose level music; the current levels still use the cave ambience.
- Character lines use the shared dialogue box in `dialogue.js` / `dialogue.css`. Narration-only captions use the matching narration strip.
- `play.html` is the one match-3 engine and presentation for levels 1–20, including the three-stage Level 12 cavern. It loads each level from `levels/levels.js` and uses the same swap and match rules as the tutorial (`levels/rules.js`).
- `level12.html` redirects to `play.html?level=12`.
- `docs/DESIGN.md` is the Act 1 design doc.
- `levels/simulate-levels.js` reports bot win rates with those shared rules.
- Account, cloud save, and Xaman testnet checkout live in `../downburrow-worker/` and are not deployed.

Guest play works with no extra accounts. Apple, Google, cloud save, and XRP checkout need the Worker plus the accounts listed in `../downburrow-worker/README.md`.

The pre-level shop sells Pickaxe, Drill, Dynamite, Extra Life, and a Booster Bundle (1 Pickaxe, 1 Drill, 1 Dynamite, 2 Extra Lives). `config.js` sets `bundleDiscountUsd: 1` and a testnet placeholder `xrpUsdRate`. The bundle price is the item sum minus that $1 equivalent, rounded to 0.01 test XRP. Production must fetch a live XRP/USD rate server-side in the Worker and re-verify the bundle amount when the Xaman payment is created. The placeholder rate must not be used for a real sale.

The Legal screen is a plain-language draft. Have a lawyer review it before launch.
