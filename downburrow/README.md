# Downburrow

Playable game shell for Downburrow, with levels 1–20 on the Burrowby map.

- `index.html` is the shell: intro, login, settings, legal, story, tutorial, Burrowby map, and pre-level shop.
- `play.html` plays levels 1–11 and 13–20 from `levels/levels.js`.
- `level12.html` is the existing Level 12 match-3 demo.
- `docs/DESIGN.md` is the Act 1 design doc.
- `levels/simulate-levels.js` reports bot win rates for the data-driven levels.
- Account, cloud save, and Xaman testnet checkout live in `../downburrow-worker/` and are not deployed.

Guest play works with no extra accounts. Apple, Google, cloud save, and XRP checkout need the Worker plus the accounts listed in `../downburrow-worker/README.md`.

The Legal screen is a plain-language draft. Have a lawyer review it before launch.
