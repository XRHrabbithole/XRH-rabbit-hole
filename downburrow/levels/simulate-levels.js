const LEVELS = require("./levels.js");
const Rules = require("./rules.js");
// Win rates use the same swap, match, and goal rules as play.html and the tutorial.

const TRIALS = Number(process.argv[2] || 40);
const only = process.argv[3] ? Number(process.argv[3]) : null;

function summarize(level) {
  let wins = 0;
  let unbeaten = 0;
  for (let i = 0; i < TRIALS; i++) {
    const result = Rules.playOnce(level, level.id * 1000 + i * 17 + 3);
    if (result.won) wins++;
    else unbeaten++;
  }
  return {
    id: level.id,
    name: level.name,
    moves: level.moves,
    goals: level.goals,
    place: level.place,
    wins,
    trials: TRIALS,
    winRate: Math.round((wins / TRIALS) * 1000) / 10
  };
}

const rows = [];
for (const level of LEVELS) {
  if (level.demo) continue;
  if (only && level.id !== only) continue;
  const row = summarize(level);
  rows.push(row);
  console.log(
    String(row.id).padStart(2, " ") + "  " +
    row.name.padEnd(16, " ") + "  moves " + String(row.moves).padStart(2, " ") +
    "  win " + String(row.winRate).padStart(5, " ") + "%  (" + row.wins + "/" + row.trials + ")"
  );
}

const failed = rows.filter((r) => r.wins === 0);
if (failed.length) {
  console.error("Unbeaten levels: " + failed.map((r) => r.id).join(", "));
  process.exitCode = 1;
}
