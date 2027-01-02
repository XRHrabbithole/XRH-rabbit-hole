/* Shared match-3 rules for play and simulation. */
(function (root) {
  const SOLID = { stone: true, root: true, imp: true, opal: true };

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clone(state) {
    const copy = JSON.parse(JSON.stringify({
      cols: state.cols, rows: state.rows, colors: state.colors, seed: state.seed,
      moves: state.moves, goals: state.goals, sootSpread: state.sootSpread,
      collected: state.collected, opalCollected: state.opalCollected, sootCleared: state.sootCleared,
      board: state.board
    }));
    copy.rng = mulberry32((state.seed || 1) + state.moves * 31);
    return copy;
  }

  function cell(hole) {
    return { hole: !!hole, gem: null, special: null, obstacle: null, hits: 0 };
  }

  function inBounds(state, x, y) {
    return x >= 0 && y >= 0 && x < state.cols && y < state.rows;
  }

  function at(state, x, y) {
    return state.board[y][x];
  }

  function playable(state, x, y) {
    return inBounds(state, x, y) && !at(state, x, y).hole;
  }

  function randomGem(state) {
    return Math.floor(state.rng() * state.colors);
  }

  function wouldMatch(state, x, y) {
    const g = at(state, x, y).gem;
    if (g == null) return false;
    let h = 1, v = 1;
    for (let i = x - 1; i >= 0 && playable(state, i, y) && at(state, i, y).gem === g; i--) h++;
    for (let i = x + 1; i < state.cols && playable(state, i, y) && at(state, i, y).gem === g; i++) h++;
    for (let i = y - 1; i >= 0 && playable(state, x, i) && at(state, x, i).gem === g; i--) v++;
    for (let i = y + 1; i < state.rows && playable(state, x, i) && at(state, x, i).gem === g; i++) v++;
    return h >= 3 || v >= 3;
  }

  function findMatches(state) {
    const runs = [];
    for (let y = 0; y < state.rows; y++) {
      let x = 0;
      while (x < state.cols) {
        if (!playable(state, x, y) || at(state, x, y).gem == null) { x++; continue; }
        const g = at(state, x, y).gem;
        let len = 1;
        while (x + len < state.cols && playable(state, x + len, y) && at(state, x + len, y).gem === g) len++;
        if (len >= 3) {
          const group = [];
          for (let i = 0; i < len; i++) group.push([x + i, y]);
          runs.push(group);
        }
        x += len;
      }
    }
    for (let x = 0; x < state.cols; x++) {
      let y = 0;
      while (y < state.rows) {
        if (!playable(state, x, y) || at(state, x, y).gem == null) { y++; continue; }
        const g = at(state, x, y).gem;
        let len = 1;
        while (y + len < state.rows && playable(state, x, y + len) && at(state, x, y + len).gem === g) len++;
        if (len >= 3) {
          const group = [];
          for (let i = 0; i < len; i++) group.push([x, y + i]);
          runs.push(group);
        }
        y += len;
      }
    }
    const matches = [];
    const key = (p) => p[1] * state.cols + p[0];
    for (const run of runs) {
      const hit = matches.filter((m) => m.some((p) => run.some((q) => key(p) === key(q))));
      if (!hit.length) { matches.push(run.slice()); continue; }
      const merged = hit[0];
      for (const p of run) if (!merged.some((q) => key(q) === key(p))) merged.push(p);
      for (const other of hit.slice(1)) {
        for (const p of other) if (!merged.some((q) => key(q) === key(p))) merged.push(p);
        matches.splice(matches.indexOf(other), 1);
      }
    }
    return matches;
  }

  function isLT(group) {
    if (group.length < 5) return false;
    const xs = new Set(group.map((p) => p[0]));
    const ys = new Set(group.map((p) => p[1]));
    return xs.size >= 3 && ys.size >= 3;
  }

  function hitObstacle(state, x, y) {
    if (!playable(state, x, y)) return;
    const c = at(state, x, y);
    if (!c.obstacle) return;
    if (c.obstacle === "stone" || c.obstacle === "root") {
      c.hits += 1;
      if (c.hits >= 2) { c.obstacle = null; c.hits = 0; }
    } else if (c.obstacle === "soot" || c.obstacle === "imp") {
      state.sootCleared = true;
      c.obstacle = null;
    } else if (c.obstacle === "opal") {
      c.obstacle = null;
      state.opalCollected = true;
    }
  }

  function hitAdjacent(state, x, y) {
    hitObstacle(state, x + 1, y);
    hitObstacle(state, x - 1, y);
    hitObstacle(state, x, y + 1);
    hitObstacle(state, x, y - 1);
  }

  function clearCell(state, x, y, visited) {
    if (!playable(state, x, y)) return;
    const key = y * state.cols + x;
    if (visited.has(key)) return;
    visited.add(key);
    const c = at(state, x, y);
    const nested = c.special;
    c.special = null;
    if (c.obstacle) hitObstacle(state, x, y);
    if (c.gem != null) {
      state.collected[c.gem] = (state.collected[c.gem] || 0) + 1;
      c.gem = null;
    }
    hitAdjacent(state, x, y);
    if (nested) fireSpecial(state, x, y, nested, visited);
  }

  function fireSpecial(state, x, y, type, visited) {
    if (type === "pickaxe") {
      for (let i = 0; i < state.cols; i++) clearCell(state, i, y, visited);
    } else if (type === "drill") {
      for (let i = 0; i < state.rows; i++) clearCell(state, x, i, visited);
    } else if (type === "dynamite") {
      for (let yy = y - 1; yy <= y + 1; yy++) {
        for (let xx = x - 1; xx <= x + 1; xx++) clearCell(state, xx, yy, visited);
      }
    }
  }

  function fallAndFill(state) {
    for (let x = 0; x < state.cols; x++) {
      const gems = [];
      for (let y = state.rows - 1; y >= 0; y--) {
        const c = at(state, x, y);
        if (c.hole || SOLID[c.obstacle]) continue;
        if (c.gem != null) {
          gems.push({ gem: c.gem, special: c.special });
          c.gem = null;
          c.special = null;
        }
      }
      let idx = 0;
      for (let y = state.rows - 1; y >= 0; y--) {
        const c = at(state, x, y);
        if (c.hole || SOLID[c.obstacle]) continue;
        if (idx < gems.length) {
          c.gem = gems[idx].gem;
          c.special = gems[idx].special;
          idx++;
        } else {
          c.gem = randomGem(state);
          c.special = null;
        }
      }
    }
  }

  function resolve(state, pivot) {
    let guard = 0;
    let matches = findMatches(state);
    while (matches.length && guard++ < 30) {
      const specials = [];
      const cleared = new Set();
      matches.forEach((group) => {
        let special = null;
        if (isLT(group)) special = "drill";
        else if (group.length >= 5) special = "dynamite";
        else if (group.length === 4) special = "pickaxe";
        let spawn = group[0];
        if (pivot) {
          const hit = group.find((p) => p[0] === pivot[0] && p[1] === pivot[1]);
          if (hit) spawn = hit;
        }
        const gemColor = at(state, spawn[0], spawn[1]).gem;
        group.forEach(([x, y]) => {
          cleared.add(y * state.cols + x);
          const c = at(state, x, y);
          if (c.obstacle === "soot") hitObstacle(state, x, y);
          if (c.gem != null) {
            state.collected[c.gem] = (state.collected[c.gem] || 0) + 1;
          }
          hitAdjacent(state, x, y);
          c.gem = null;
          if (c.special) specials.push({ x, y, type: c.special });
          c.special = null;
        });
        if (special) {
          const c = at(state, spawn[0], spawn[1]);
          if (!c.obstacle) {
            c.special = special;
            c.gem = gemColor != null ? gemColor : randomGem(state);
          }
        }
      });
      pivot = null;
      const visited = new Set(cleared);
      specials.forEach((sp) => fireSpecial(state, sp.x, sp.y, sp.type, visited));
      fallAndFill(state);
      matches = findMatches(state);
    }
  }

  function countObstacle(state, kind) {
    let n = 0;
    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols; x++) if (at(state, x, y).obstacle === kind) n++;
    }
    return n;
  }

  function goalsMet(state) {
    const g = state.goals;
    if (g.stones && countObstacle(state, "stone") > 0) return false;
    if (g.roots && countObstacle(state, "root") > 0) return false;
    if (g.soot && countObstacle(state, "soot") > 0) return false;
    if (g.imps && countObstacle(state, "imp") > 0) return false;
    if (g.opal && !state.opalCollected) return false;
    if (g.amber && (state.collected[3] || 0) < g.amber) return false;
    if (g.collect) {
      for (const item of g.collect) {
        if ((state.collected[item.gem] || 0) < item.count) return false;
      }
    }
    return true;
  }

  function canSwap(state, x1, y1, x2, y2) {
    if (!playable(state, x1, y1) || !playable(state, x2, y2)) return false;
    if (Math.abs(x1 - x2) + Math.abs(y1 - y2) !== 1) return false;
    const a = at(state, x1, y1), b = at(state, x2, y2);
    if (a.gem == null || b.gem == null) return false;
    if (a.special || b.special) return true;
    const gem = a.gem; a.gem = b.gem; b.gem = gem;
    const ok = findMatches(state).length > 0;
    b.gem = a.gem; a.gem = gem;
    return ok;
  }

  function listMoves(state) {
    const moves = [];
    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols; x++) {
        if (canSwap(state, x, y, x + 1, y)) moves.push([x, y, x + 1, y]);
        if (canSwap(state, x, y, x, y + 1)) moves.push([x, y, x, y + 1]);
      }
    }
    return moves;
  }

  function forceMove(state) {
    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols - 3; x++) {
        const cells = [0, 1, 2, 3].map((i) => at(state, x + i, y));
        if (cells.every((c) => !c.hole && c.gem != null)) {
          const g = (cells[0].gem + 1) % state.colors;
          cells[0].gem = g; cells[1].gem = g; cells[2].gem = (g + 1) % state.colors; cells[3].gem = g;
          if (!findMatches(state).length && listMoves(state).length) return;
        }
      }
    }
  }

  function placeBlockers(state, place) {
    const spots = [];
    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols; x++) if (playable(state, x, y)) spots.push([x, y]);
    }
    function take() {
      if (!spots.length) return null;
      const i = Math.floor(state.rng() * spots.length);
      return spots.splice(i, 1)[0];
    }
    const order = [
      ["opal", place.opal ? 1 : 0, true],
      ["imp", place.imp || 0, true],
      ["stone", place.stone || 0, true],
      ["root", place.root || 0, true],
      ["soot", place.soot || 0, false]
    ];
    order.forEach(([kind, count, clearGem]) => {
      let n = 0;
      let guard = 0;
      while (n < count && guard++ < 200) {
        const spot = take();
        if (!spot) break;
        const c = at(state, spot[0], spot[1]);
        if (c.obstacle) continue;
        c.obstacle = kind;
        if (clearGem) c.gem = null;
        n++;
      }
    });
  }

  function createState(level, seed) {
    const mask = level.mask;
    const rows = mask.length;
    const cols = mask[0].length;
    const rng = mulberry32(seed || (level.id * 997 + 13));
    const state = {
      cols, rows, colors: level.colors || 5, rng, seed,
      moves: level.moves, goals: level.goals || {}, sootSpread: !!level.sootSpread,
      collected: {}, opalCollected: false, sootCleared: false,
      board: []
    };
    for (let y = 0; y < rows; y++) {
      state.board[y] = [];
      for (let x = 0; x < cols; x++) {
        const hole = mask[y][x] !== "#";
        state.board[y][x] = cell(hole);
        if (!hole) state.board[y][x].gem = randomGem(state);
      }
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!playable(state, x, y)) continue;
        let guard = 0;
        while (wouldMatch(state, x, y) && guard++ < 20) state.board[y][x].gem = randomGem(state);
      }
    }
    placeBlockers(state, level.place || {});
    if (!listMoves(state).length) forceMove(state);
    return state;
  }

  function spreadSoot(state) {
    const cands = [];
    for (let y = 0; y < state.rows; y++) {
      for (let x = 0; x < state.cols; x++) {
        if (at(state, x, y).obstacle !== "soot") continue;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
          const nx = x + dx, ny = y + dy;
          if (!playable(state, nx, ny)) return;
          const nc = at(state, nx, ny);
          if (nc.gem != null && !nc.obstacle) cands.push([nx, ny]);
        });
      }
    }
    if (!cands.length) return;
    const [sx, sy] = cands[Math.floor(state.rng() * cands.length)];
    at(state, sx, sy).obstacle = "soot";
  }

  function applyMove(state, move) {
    const [x1, y1, x2, y2] = move;
    if (!canSwap(state, x1, y1, x2, y2)) return false;
    const a = at(state, x1, y1), b = at(state, x2, y2);
    const gem = a.gem, special = a.special;
    a.gem = b.gem; a.special = b.special;
    b.gem = gem; b.special = special;
    state.moves -= 1;
    state.sootCleared = false;
    if (a.special || b.special) {
      const visited = new Set();
      if (a.special) fireSpecial(state, x1, y1, a.special, visited);
      if (b.special) fireSpecial(state, x2, y2, b.special, visited);
      a.special = null; b.special = null;
      if (!a.obstacle) a.gem = null;
      if (!b.obstacle) b.gem = null;
      fallAndFill(state);
    }
    resolve(state, [x2, y2]);
    if (state.sootSpread && !state.sootCleared && countObstacle(state, "soot") > 0) spreadSoot(state);
    if (!listMoves(state).length) forceMove(state);
    return true;
  }

  function settle(state) {
    fallAndFill(state);
    resolve(state);
    if (state.sootSpread && countObstacle(state, "soot") > 0) spreadSoot(state);
    if (!listMoves(state).length) forceMove(state);
  }

  function scoreMove(state, move) {
    const next = clone(state);
    next.rng = mulberry32((state.seed || 1) + state.moves * 17 + move[0] * 3 + move[1]);
    applyMove(next, move);
    let score = 0;
    const g = state.goals;
    if (g.stones) score += (countObstacle(state, "stone") - countObstacle(next, "stone")) * 8;
    if (g.roots) score += (countObstacle(state, "root") - countObstacle(next, "root")) * 7;
    if (g.soot) score += (countObstacle(state, "soot") - countObstacle(next, "soot")) * 7;
    if (g.imps) score += (countObstacle(state, "imp") - countObstacle(next, "imp")) * 10;
    if (g.opal) score += (state.opalCollected ? 0 : 1) * (next.opalCollected ? 12 : 0);
    if (g.collect) {
      g.collect.forEach((item) => {
        const before = state.collected[item.gem] || 0;
        const after = next.collected[item.gem] || 0;
        score += Math.max(0, Math.min(item.count, after) - Math.min(item.count, before)) * 3;
      });
    }
    let specials = 0;
    for (let y = 0; y < next.rows; y++) for (let x = 0; x < next.cols; x++) if (next.board[y][x].special) specials++;
    score += specials * 1.5;
    score += ((move[0] * 17 + move[1] * 11 + move[2] * 5 + move[3] + (state.seed || 1)) % 7) * 0.01;
    return score;
  }

  function chooseMove(state) {
    const moves = listMoves(state);
    if (!moves.length) return null;
    let best = moves[0], bestScore = -1;
    moves.forEach((move) => {
      const s = scoreMove(state, move);
      if (s > bestScore) { bestScore = s; best = move; }
    });
    return best;
  }

  function playOnce(level, seed) {
    const state = createState(level, seed);
    let guard = 0;
    while (state.moves > 0 && !goalsMet(state) && guard++ < 80) {
      const move = chooseMove(state);
      if (!move) break;
      applyMove(state, move);
    }
    return { won: goalsMet(state), movesLeft: state.moves };
  }

  root.DownburrowRules = {
    createState, listMoves, applyMove, settle, goalsMet, playOnce, countObstacle, clone, mulberry32, canSwap, findMatches
  };
  if (typeof module !== "undefined" && module.exports) module.exports = root.DownburrowRules;
})(typeof window !== "undefined" ? window : globalThis);
