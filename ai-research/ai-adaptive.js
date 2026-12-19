/* Adaptive AI research. No live-game integration. */
"use strict";
const T = require("./ai-tournament.js"), A = require("../ai-strategies.js"), D = require("./ai-difficulty.js"), LOC = require("../generator.js"), C = require("../conquest.js"), E = require("../economy.js");
const champion = A.profile("Champion", D.champion), find = n => A.profiles.find(p => p.name === n);
const configs = {
  ...D.configurations,
  scarce: {...D.configurations.default, abundance: "low"},
  conquest: {...D.configurations.conquest, maxYears: 80}
};
const {variants, signals, weights, policy, recommended} = require("../ai-player.js");
function run({scenario = "default", stage = "train", start = 0, maps = 4, candidates = variants, mode = "duel"} = {}) {
  const cfg = configs[scenario];
  if (!cfg)throw Error("Unknown scenario");
  const ps = candidates.map(policy), opponents = [champion, find(scenario === "conquest" ? "Aggressive": scenario === "naval" ? "Naval": scenario === "low" ? "Expansionist": "City Builder")], games = [];
  for (let i = start; i<start + maps; i++) {
    let map = T.mapFor("adaptive-" + stage + "-" + scenario + "-" + i, cfg);
    const record = (seats, kind) => {
      let g = T.simulate(seats, map, cfg);
      games.push({
        seed: g.seed,
        seats: g.seats,
        winner: g.winner,
        year: g.year,
        kind,
        land: g.metrics.map(m => m.land),
        cities: g.metrics.map(m => m.cities)
      })
    };
    if (mode === "duel") {
      for (let p of ps)for (let q of opponents) {
        record([p, q], q.name);
        record([q, p], q.name)
      }
    }
    else if (mode === "four") {
      for (let p of [...ps, champion]) {
        let seats = [p, find("Baseline"), find("Aggressive"), find("City Builder")];
        for (let j = 0; j<4; j++)record(seats.slice(j).concat(seats.slice(0, j)), "four")
      }
    }
    else throw Error("Invalid mode")
  }
  return {scenario, stage, start, maps, mode, candidates, config: cfg, opponents: opponents.map(p => p.name), games}
}
function analyze(batches) {
  const b = batches[0], games = batches.flatMap(x => x.games), seeds = [...new Set(games.map(g => g.seed))];
  if (batches.some(x => JSON.stringify([x.scenario, x.stage, x.mode, x.candidates, x.config]) !== JSON.stringify([b.scenario, b.stage, b.mode, b.candidates, b.config])))throw Error("Mixed batches");
  if (new Set(games.map(g => JSON.stringify([g.seed, g.seats]))).size !== games.length)throw Error("Duplicate game");
  const names = b.mode === "four" ? [...b.candidates, "Champion"]: b.candidates;
  const stats = (gs, n) => {
    let wins = gs.filter(g => g.winner === n).length, draws = gs.filter(g => g.winner === null).length;
    return {
      games: gs.length,
      wins,
      draws,
      losses: gs.length - wins - draws,
      winRate: wins / gs.length,
      meanLand: gs.reduce((a, g) => a + g.land[g.seats.indexOf(n)], 0) / gs.length
    }
  };
  let rows = names.map(n => {
    let gs = games.filter(g => g.seats.includes(n));
    let a = {
      name: n,
      ...stats(gs, n),
      byOpponent: b.mode === "duel" ? Object.fromEntries(b.opponents.map(o => [o, stats(gs.filter(g => g.kind === o), n)])): null
    };
    const per = seeds.map(s => stats(gs.filter(g => g.seed === s), n).winRate), rng = LOC.rng("adaptive-ci-" + b.stage + "-" + b.scenario), z = [];
    for (let i = 0; i<2000; i++) {
      let v = 0;
      for (let j = 0; j<per.length; j++)v += per[Math.floor(rng() * per.length)];
      z.push(v / per.length)
    }
    z.sort((x, y) => x - y);
    a.ci95 = [z[49], z[1949]];
    return a
  });
  return {
    scenario: b.scenario,
    stage: b.stage,
    mode: b.mode,
    maps: seeds.length,
    games: games.length,
    finished: games.filter(g => g.winner !== null).length,
    rows
  }
}
module.exports = {variants, configs, champion, signals, weights, policy, recommended, run, analyze};
if (require.main === module) {
  const scenario = process.argv[2] || "default", stage = process.argv[3] || "train", maps = Number(process.argv[4] || 4), candidates = process.argv[5] ? process.argv[5].split(","): variants, mode = process.argv[6] || "duel";
  const b = run({scenario, stage, maps, candidates, mode});
  console.log(JSON.stringify({batch: b, summary: analyze([b])}, null, 2))
}
