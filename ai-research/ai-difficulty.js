/* Research only. Node: node ai-research/ai-difficulty.js [pilot|calibration|holdout|multiplayer|stress] */
"use strict";
const T = require("./ai-tournament.js"), AI = require("../ai-strategies.js"), LOC = require("../generator.js");
const {champion, rates} = require("../ai-player.js");
const initialRates = [.95, .8, .65, .5, .35, .23, .12, .05, 0];
const cfg = {...T.defaultConfig, maxYears: 40};
const find = n => {
  const p = AI.profiles.find(p => p.name === n);
  if (!p)throw Error("Unknown policy " + n);
  return p
};
function levels(rs = rates, weights = champion) {
  if (rs.length !== 9 || rs.some((r, i) => !Number.isFinite(r) || r<0 || r>1 || (i && r>rs[i - 1])))throw Error("Invalid rates");
  return rs.map((randomRate, i) => ({...AI.profile("Level " + (i + 1), weights), randomRate}))
}
const benchmarks = ["Random", "Defensive", "Baseline", "City Builder"].map(find);
const multiplayerBenchmarks = ["Baseline", "City Builder", "Aggressive"].map(find);
const configurations = {
  default: cfg,
  short: {...cfg, cities: 3, startingTerritories: "selected"},
  naval: {...cfg, water: "large", islands: "lots"},
  conquest: {...cfg, cities: "all"},
  low: {...cfg, chance: "low"}
};
function run({prefix = "difficulty-pilot", start = 0, maps = 2, rs = rates, config = cfg, mode = "duel"} = {}) {
  const ls = levels(rs), games = [];
  const record = (seats, map, kind) => {
    let g = T.simulate(seats, map, config);
    games.push({seed: g.seed, seats: g.seats, winner: g.winner, year: g.year, kind})
  };
  for (let i = start; i<start + maps; i++) {
    const map = T.mapFor(prefix + "-" + i, config);
    if (mode === "duel") {
      for (let a of ls)for (let b of benchmarks) {
        record([a, b], map, "benchmark");
        record([b, a], map, "benchmark")
      }
      for (let j = 1; j<ls.length; j++) {
        const a = ls[j], b = ls[j - 1];
        record([a, b], map, "adjacent");
        record([b, a], map, "adjacent")
      }
    } else if (mode === "multiplayer") {
      for (let a of ls) {
        let seats = [a, ...multiplayerBenchmarks];
        for (let j = 0; j<4; j++)record(seats.slice(j).concat(seats.slice(0, j)), map, "multiplayer")
      }
    } else throw Error("Unknown mode");
  }
  return {prefix, start, maps, mode, rates: rs, config, games}
}
function analyze(batches) {
  if (!batches.length)throw Error("No batches");
  const key = b => JSON.stringify([b.prefix, b.mode, b.rates, b.config]);
  if (batches.some(b => key(b) !== key(batches[0])))throw Error("Mismatched batches");
  const games = batches.flatMap(b => b.games), seeds = [...new Set(games.map(g => g.seed))];
  if (new Set(games.map(g => JSON.stringify([g.seed, g.kind, g.seats]))).size !== games.length)throw Error("Duplicate matches");
  const stats = gs => ({games: gs.length, wins: 0, draws: gs.filter(g => g.winner === null).length});
  const score = (gs, n) => {
    let s = stats(gs);
    s.wins = gs.filter(g => g.winner === n).length;
    s.winRate = s.games ? s.wins / s.games: null;
    return s
  };
  const common = games.filter(g => g.kind !== "adjacent");
  const leaderboard = levels(batches[0].rates).map(p => ({
    ...score(common.filter(g => g.seats.includes(p.name)), p.name),
    name: p.name,
    randomRate: p.randomRate,
    byOpponent: batches[0].mode === "duel" ? Object.fromEntries(benchmarks.map(b => [b.name, score(common.filter(g => g.seats.includes(p.name) && g.seats.includes(b.name)), p.name)])): null
  }));
  const adjacent = leaderboard.slice(1).map((p, i) => {
    let lower = leaderboard[i].name, gs = games.filter(g => g.kind === "adjacent" && g.seats.includes(p.name) && g.seats.includes(lower));
    return {higher: p.name, lower, ...score(gs, p.name), lowerWins: gs.filter(g => g.winner === lower).length}
  });
  const bySeed = seeds.map(seed => leaderboard.map(p => {
    let gs = common.filter(g => g.seed === seed && g.seats.includes(p.name));
    return gs.filter(g => g.winner === p.name).length / gs.length
  }));
  const rng = LOC.rng(batches[0].prefix + "-bootstrap"), samples = leaderboard.map(() => []), diffs = leaderboard.slice(1).map(() => []);
  for (let i = 0; i<2000; i++) {
    let v = leaderboard.map(() => 0);
    for (let j = 0; j<seeds.length; j++) {
      let row = bySeed[Math.floor(rng() * seeds.length)];
      row.forEach((x, k) => v[k] += x / seeds.length)
    }
    v.forEach((x, k) => {
      samples[k].push(x);
      if (k)diffs[k - 1].push(x - v[k - 1])
    })
  }
  const ci = a => {
    a.sort((x, y) => x - y);
    return [a[49], a[1949]]
  };
  leaderboard.forEach((p, i) => {
    p.ci95 = ci(samples[i]);
    if (i)p.deltaVsPreviousCI95 = ci(diffs[i - 1])
  });
  return {
    maps: seeds.length,
    games: games.length,
    finished: games.filter(g => g.winner !== null).length,
    leaderboard,
    adjacent,
    monotonic: leaderboard.every((p, i) => !i || p.winRate>=leaderboard[i - 1].winRate),
    adjacentMajority: batches[0].mode === "duel" ? adjacent.every(p => p.games && p.wins>p.lowerWins): null
  }
}
module.exports = {champion, rates, initialRates, levels, configurations, run, analyze};
if (require.main === module) {
  let stage = process.argv[2] || "pilot", count = Number(process.argv[3] || ({pilot: 2, calibration: 12, holdout: 30, multiplayer: 30, stress: 12}[stage]));
  if (!Number.isInteger(count) || count<1)throw Error("Invalid map count");
  let config = configurations[process.argv[4] || "default"];
  if (!config)throw Error("Invalid configuration");
  let b = run({
    prefix: stage === "holdout" ? "difficulty-holdout-revised": stage === "multiplayer" ? "difficulty-four-revised": "difficulty-" + stage + "-" + (process.argv[4] || "default"),
    maps: count,
    rs: stage === "calibration" ? initialRates: rates,
    config,
    mode: ["multiplayer", "stress"].includes(stage) ? "multiplayer": "duel"
  });
  console.log(JSON.stringify({batch: b, summary: analyze([b])}, null, 2))
}
