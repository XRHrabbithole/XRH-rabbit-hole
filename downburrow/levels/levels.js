/* Data for Downburrow levels 1-20. Level 12 is played by the existing demo. */
(function (root) {
  const FULL = [
    "########",
    "########",
    "########",
    "########",
    "########",
    "########",
    "########",
    "########"
  ];
  const DIAMOND = [
    "..####..",
    ".######.",
    "########",
    "########",
    "########",
    "########",
    ".######.",
    "..####.."
  ];
  const CROSS = [
    "..####..",
    "..####..",
    "########",
    "########",
    "########",
    "########",
    "..####..",
    "..####.."
  ];
  const CORNERS = [
    ".######.",
    "########",
    "########",
    "########",
    "########",
    "########",
    "########",
    ".######."
  ];
  const SHAFT = [
    ".######.",
    ".######.",
    ".######.",
    ".######.",
    ".######.",
    ".######.",
    ".######.",
    ".######."
  ];
  const GALLERY = [
    "########",
    "########",
    ".######.",
    ".######.",
    ".######.",
    ".######.",
    "########",
    "########"
  ];
  const GATE = [
    "########",
    ".######.",
    "..####..",
    ".######.",
    "########",
    ".######.",
    "..####..",
    ".######."
  ];

  const LEVELS = [
    { id: 1, area: 1, name: "First Swing", moves: 22, colors: 4, mask: FULL, stars: [6, 12],
      goals: { collect: [{ gem: 0, count: 16 }] }, place: {},
      intro: { title: "First Swing", lines: ["Swap two neighboring gems.", "Match 3 of the same color.", "Collect 16 teal gems."] } },
    { id: 2, area: 1, name: "Ruby Vein", moves: 22, colors: 4, mask: CORNERS, stars: [6, 12],
      goals: { collect: [{ gem: 2, count: 16 }] }, place: {} },
    { id: 3, area: 1, name: "Two Baskets", moves: 24, colors: 5, mask: FULL, stars: [6, 12],
      goals: { collect: [{ gem: 2, count: 12 }, { gem: 4, count: 12 }] }, place: {} },
    { id: 4, area: 1, name: "Hard Stone", moves: 22, colors: 5, mask: FULL, stars: [5, 10],
      goals: { stones: 8 }, place: { stone: 8 },
      intro: { title: "Hard Stone", lines: ["Hard stone takes two hits.", "Match gems right beside a stone.", "Break every stone to win."] } },
    { id: 5, area: 2, name: "Cut Corners", moves: 22, colors: 5, mask: DIAMOND, stars: [5, 10],
      goals: { stones: 10 }, place: { stone: 10 } },
    { id: 6, area: 2, name: "Amber Baskets", moves: 22, colors: 5, mask: FULL, stars: [5, 10],
      goals: { collect: [{ gem: 3, count: 16 }] }, place: {},
      intro: { title: "Amber", lines: ["Amber is the gold gem.", "Match amber to fill the basket.", "Collect 16 amber."] } },
    { id: 7, area: 2, name: "Stone and Amber", moves: 24, colors: 5, mask: GALLERY, stars: [5, 10],
      goals: { stones: 6, collect: [{ gem: 3, count: 14 }] }, place: { stone: 6 } },
    { id: 8, area: 2, name: "Rootbound", moves: 22, colors: 5, mask: FULL, stars: [5, 10],
      goals: { roots: 6 }, place: { root: 6 },
      intro: { title: "Roots", lines: ["Roots hold the cell in place.", "Match beside a root to cut it.", "Clear every root."] } },
    { id: 9, area: 3, name: "Narrow Cut", moves: 22, colors: 5, mask: SHAFT, stars: [4, 9],
      goals: { roots: 7, collect: [{ gem: 3, count: 12 }] }, place: { root: 7 } },
    { id: 10, area: 3, name: "Sootfall", moves: 22, colors: 5, mask: FULL, stars: [4, 9],
      goals: { soot: 8 }, place: { soot: 8 }, sootSpread: true,
      intro: { title: "Soot", lines: ["Soot covers a gem.", "Match that gem, or match beside it.", "If soot is left alone, it can spread."] } },
    { id: 11, area: 3, name: "Imp Tracks", moves: 22, colors: 5, mask: CORNERS, stars: [4, 9],
      goals: { imps: 2, soot: 6 }, place: { imp: 2, soot: 6 }, sootSpread: true,
      intro: { title: "Soot Imps", lines: ["Soot Imps are stuck in the Baron's soot.", "Match right beside an imp to free it.", "Nobody gets hurt. Clear the soot too."] } },
    { id: 12, area: 3, name: "The Cavern Opal", moves: 18, colors: 5, mask: FULL, stars: [3, 8],
      goals: { stones: 12, amber: 20, roots: 7, soot: 9, imps: 2, opal: 1 }, place: {},
      demo: true, stages: 3 },
    { id: 13, area: 4, name: "Crosscut", moves: 20, colors: 5, mask: CROSS, stars: [4, 8],
      goals: { stones: 8 }, place: { stone: 8 } },
    { id: 14, area: 4, name: "Lantern Amber", moves: 22, colors: 5, mask: GALLERY, stars: [4, 8],
      goals: { roots: 6, collect: [{ gem: 3, count: 16 }] }, place: { root: 6 } },
    { id: 15, area: 4, name: "Soot and Imps", moves: 22, colors: 5, mask: DIAMOND, stars: [4, 8],
      goals: { soot: 8, imps: 2 }, place: { soot: 8, imp: 2 }, sootSpread: true },
    { id: 16, area: 4, name: "Three Locks", moves: 22, colors: 5, mask: FULL, stars: [4, 8],
      goals: { stones: 6, roots: 5, collect: [{ gem: 2, count: 12 }] }, place: { stone: 6, root: 5 } },
    { id: 17, area: 5, name: "Spreading Dark", moves: 20, colors: 5, mask: SHAFT, stars: [3, 7],
      goals: { soot: 10 }, place: { soot: 10 }, sootSpread: true },
    { id: 18, area: 5, name: "Free the Imps", moves: 22, colors: 5, mask: CORNERS, stars: [4, 8],
      goals: { imps: 3, opal: 1 }, place: { imp: 3, opal: 1 } },
    { id: 19, area: 5, name: "Gateworks", moves: 26, colors: 5, mask: GATE, stars: [4, 8],
      goals: { stones: 8, roots: 5, soot: 6 }, place: { stone: 8, root: 5, soot: 6 }, sootSpread: true },
    { id: 20, area: 5, name: "Burrowby Gate", moves: 24, colors: 5, mask: FULL, stars: [4, 9],
      goals: { stones: 6, collect: [{ gem: 3, count: 12 }], roots: 4, soot: 6, imps: 2, opal: 1 },
      place: { stone: 6, root: 4, soot: 6, imp: 2, opal: 1 }, sootSpread: true,
      intro: { title: "Burrowby Gate", lines: ["The gate wants every lesson at once.", "Break stone, cut roots, clear soot.", "Free the imps and dig out the opal."] } }
  ];

  root.DOWNBURROW_LEVELS = LEVELS;
  if (typeof module !== "undefined" && module.exports) module.exports = LEVELS;
})(typeof window !== "undefined" ? window : globalThis);
