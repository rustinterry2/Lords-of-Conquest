/* Research-only adaptive difficulty and endgame tests. */
"use strict";
const T = require("./ai-tournament.js"), A = require("../ai-strategies.js"), D = require("./ai-difficulty.js"), AD = require("./ai-adaptive.js"), LOC = require("../generator.js"), C = require("../conquest.js"), E = require("../economy.js");
const variants = ["Measured", "Breakthrough", "Concentrate"];
function endgame(name) {
  if (!variants.includes(name))throw Error("Unknown policy");
  if (name === "Measured")return {...AD.policy(name)};
  const base = AD.policy("Measured");
  return {
    name,
    adapt(g, x) {
      const w = base.adapt(g, x);
      if (g.rules.cities !== "all" || g.year<15)return w;
      const targets = x.ts.filter(t => t.owner>=0 && t.owner !== x.p), seas = new Set(targets.flatMap(t => t.seas));
      const dist = new Map(), q = x.own.filter(t => x.front(t)>0 || t.seas.some(s => seas.has(s))).map(t => t.id);
      q.forEach(i => dist.set(i, 0));
      for (let j = 0; j<q.length; j++)for (let i of x.ts[q[j]].neighbors)if (x.ts[i].owner === x.p && !dist.has(i)) {
        dist.set(i, dist.get(q[j]) + 1);
        q.push(i)
      }
      x.endgame = {targets, seas, dist};
      w.advance *= 1.3;
      w.stock *= .6;
      w.pass *= .5;
      if (name === "Breakthrough") {
        w.land *= 1.4;
        w.risk *= .8;
        w.siege *= 1.25
      }
      else {
        w.siege *= 1.5;
        w.save *= 1.5;
        w.naval *= 1.25
      }
      return w
    },
    adjustScore(g, x, w, a, score) {
      score = base.adjustScore(g, x, w, a, score);
      if (!x.endgame || !a)return score;
      const {targets, seas, dist} = x.endgame, at = i => dist.get(i) ?? 30;
      if (g.phase === "development") {
        let t = x.ts[a.id], near = targets.filter(u => t.seas.some(s => u.seas.includes(s))).length;
        if (a.item === "catapult" && at(t.id) === 0)score += name === "Concentrate" ? 18: 10;
        if (a.item === "boat" && seas.has(a.sea))score += near ? 6: 0;
        if (a.item === "weapon" && at(t.id) === 0)score += 4;
      } else if (g.phase === "shipment" && a.from != null) {
        let cat = a.kind === "catapult" || a.kind === "horse" && a.catapult != null || a.kind === "boat" && a.catapult;
        let source = a.kind === "horse" && a.catapult != null ? a.catapult: a.from;
        if (cat)score += Math.max( - 10, Math.min(15, (at(source) - at(a.to)) * 4));
        if (a.kind === "boat" && seas.has(a.sea) && a.catapult)score += 4;
      } else if (g.phase === "conquest" && a.type === "attack") {
        let t = x.ts[a.id], next = t.neighbors.filter(i => x.ts[i].owner>=0 && x.ts[i].owner !== x.p).length;
        score += a.prob * (3 + 2 * next);
        if (a.catapult != null)score += a.prob * (name === "Concentrate" ? 8: 5) * (next ? 1: .2);
        if (a.boat != null && t.seas.some(s => targets.some(u => u.id !== t.id && u.seas.includes(s))))score += a.prob * 3;
      }
      return score
    }
  }
}
const rates = D.rates;
const level = (i, rs = rates) => AD.recommended("L" + i, rs[i - 1]);
const find = n => A.profiles.find(p => p.name === n);
const weak = () => AD.recommended("Weak", .8), medium = () => AD.recommended("Medium", .45);
function run({stage = "calibrate", scenario = "default", mode = "four", start = 0, maps = 4, rs = rates, candidates = variants} = {}) {
  const config = {...AD.configs[scenario], diagnostics: true};
  if (!config.count)throw Error("Unknown scenario");
  const games = [];
  for (let i = start; i<start + maps; i++) {
    const map = T.mapFor("recal-" + stage + "-" + scenario + "-" + mode + "-" + i, config);
    const record = (seats, kind, opts = config, levelNum = null) => {
      const g = T.simulate(seats, map, opts);
      games.push({
        seed: g.seed,
        seats: g.seats,
        winner: g.winner,
        year: g.year,
        kind,
        level: levelNum,
        land: g.metrics.map(m => m.land),
        setup: g.setup,
        lastTenYears: g.lastTenYears,
        survivors: g.survivors
      })
    };
    if (mode === "four")for (let n = 1; n<=9; n++) {
      let roster = [level(n, rs), weak(), medium(), find("Baseline")];
      for (let j = 0; j<4; j++)record(roster.slice(j).concat(roster.slice(0, j)), "four", config, n);
    } else if (mode === "duel") {
      for (let n = 1; n<=9; n++)for (let opp of [weak(), medium(), find("Baseline")]) {
        let a = level(n, rs);
        record([a, opp], "benchmark", config, n);
        record([opp, a], "benchmark", config, n)
      }
      for (let n = 2; n<=9; n++) {
        let a = level(n, rs), b = level(n - 1, rs);
        record([a, b], "adjacent", config, n);
        record([b, a], "adjacent", config, n)
      }
    } else if (mode === "handicap") {
      for (let n = 1; n<=9; n++)for (let opp of [medium(), find("Baseline")]) {
        const a = level(n, rs);
        record([opp, a], "handicap", {...config, humanSetup: true, difficulty: n}, n);
        record([opp, a], "neutral", {...config, humanSetup: true, difficulty: 5}, n);
      }
    } else if (mode === "endgame") {
      for (let name of candidates) {
        let roster = [endgame(name), find("Baseline"), find("Aggressive"), find("City Builder")];
        for (let j = 0; j<4; j++)record(roster.slice(j).concat(roster.slice(0, j)), "endgame")
      }
    } else throw Error("Unknown mode")
  }
  return {stage, scenario, mode, start, maps, rs, candidates, config, games}
}
function analyze(batches) {
  const b = batches[0], games = batches.flatMap(x => x.games), seeds = [...new Set(games.map(g => g.seed))];
  if (batches.some(x => JSON.stringify([x.stage, x.scenario, x.mode, x.rs, x.candidates, x.config]) !== JSON.stringify([b.stage, b.scenario, b.mode, b.rs, b.candidates, b.config])))throw Error("Mixed batches");
  if (new Set(games.map(g => JSON.stringify([g.seed, g.kind, g.seats]))).size !== games.length)throw Error("Duplicate games");
  const stat = (gs, n) => {
    let wins = gs.filter(g => g.winner === n).length, draws = gs.filter(g => g.winner === null).length;
    return {
      games: gs.length,
      wins,
      draws,
      losses: gs.length - wins - draws,
      rate: wins / gs.length,
      meanLand: gs.reduce((v, g) => v + g.land[g.seats.indexOf(n)], 0) / gs.length
    }
  };
  const names = b.mode === "endgame" ? b.candidates: Array.from({length: 9}, (_, i) => "L" + (i + 1));
  let rows = names.map((n, i) => {
    let gs = games.filter(g => g.seats.includes(n) && g.kind !== "adjacent" && g.kind !== "neutral");
    let a = {name: n, ...stat(gs, n)};
    if (b.mode === "handicap")a.neutral = stat(games.filter(g => g.seats.includes(n) && g.kind === "neutral"), n);
    if (b.mode === "duel" && i) {
      let adj = games.filter(g => g.kind === "adjacent" && g.seats.includes(n) && g.seats.includes(names[i - 1]));
      a.adjacent = stat(adj, n)
    }
    const per = seeds.map(s => stat(gs.filter(g => g.seed === s), n).rate), rng = LOC.rng("recal-ci-" + b.stage + b.scenario + b.mode), z = [];
    for (let j = 0; j<2000; j++) {
      let v = 0;
      for (let k = 0; k<per.length; k++)v += per[Math.floor(rng() * per.length)];
      z.push(v / per.length)
    }
    z.sort((a, b) => a - b);
    a.ci95 = [z[49], z[1949]];
    return a
  });
  let draws = games.filter(g => g.winner === null);
  return {
    stage: b.stage,
    scenario: b.scenario,
    mode: b.mode,
    maps: seeds.length,
    games: games.length,
    finished: games.length - draws.length,
    rows,
    drawDiagnostics: {
      count: draws.length,
      noCaptureLast10: draws.filter(g => g.lastTenYears.captures === 0).length,
      meanCapturesLast10: draws.length ? draws.reduce((v, g) => v + g.lastTenYears.captures, 0) / draws.length: null,
      meanSurvivors: draws.length ? draws.reduce((v, g) => v + g.survivors, 0) / draws.length: null
    }
  }
}
module.exports = {endgame, variants, level, run, analyze};
if (require.main === module) {
  let b = run({
    scenario: process.argv[2] || "default",
    mode: process.argv[3] || "four",
    stage: process.argv[4] || "calibrate",
    maps: Number(process.argv[5] || 4)
  });
  console.log(JSON.stringify({batch: b, summary: analyze([b])}, null, 2))
}
