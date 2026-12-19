/* Balanced multiplayer blocks. Each strategy plays four seats per block,
 * with opponents randomized independently of outcomes. */
"use strict";
const LOC = require("../generator.js"), T = require("./ai-tournament.js");
function blocks(policies, prefix, n, cfg) {
  if (policies.length % 4)throw Error("Need a multiple of four profiles");
  let games = [], schedule = [], rng = LOC.rng(prefix + "-rosters");
  for (let b = 0; b<n; b++) {
    let roster = policies.slice();
    for (let i = roster.length - 1; i>0; i--) {
      let j = Math.floor(rng() * (i + 1));
      [roster[i], roster[j]] = [roster[j], roster[i]]
    }
    for (let j = 0; j<roster.length; j += 4) {
      let seats = roster.slice(j, j + 4), seed = prefix + "-" + b + "-" + j / 4, map = T.mapFor(seed, cfg);
      schedule.push({block: b, seed, roster: seats.map(p => p.name)});
      for (let k = 0; k<4; k++)games.push(T.simulate(seats.slice(k).concat(seats.slice(0, k)), map, cfg))
    }
  }
  return {games, schedule, summary: T.summary(games)}
}
function bootstrap(games, schedule, summary, seed) {
  let blockOf = Object.fromEntries(schedule.map(x => [x.seed, x.block])), blocks = new Map();
  for (let g of games) {
    let b = blockOf[g.seed], v = blocks.get(b) || {};
    for (let m of g.metrics) {
      let x = v[m.name] ??= [0, 0];
      x[0] += Number(g.winner === m.name);
      x[1]++
    }
    blocks.set(b, v)
  }
  let values = [...blocks.values()], rng = LOC.rng(seed), names = summary.leaderboard.map(x => x.name), samples = Object.fromEntries(names.map(n => [n, []]));
  for (let i = 0; i<2000; i++) {
    let totals = Object.fromEntries(names.map(n => [n, [0, 0]]));
    for (let j = 0; j<values.length; j++)for (let [n, [w, k]] of Object.entries(values[Math.floor(rng() * values.length)])) {
      totals[n][0] += w;
      totals[n][1] += k
    }
    for (let n of names)samples[n].push(totals[n][0] / totals[n][1])
  }
  for (let a of summary.leaderboard) {
    let z = samples[a.name].sort((a, b) => a - b);
    a.ci95 = [z[49], z[1949]]
  }
  return summary
}
module.exports = {blocks, bootstrap};
