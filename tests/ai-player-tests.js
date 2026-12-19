/* Node: node tests/ai-player-tests.js */
"use strict";
const LOC = require("../generator.js"), Game = require("../game.js"), E = require("../economy.js"), C = require("../conquest.js"), A = require("../ai-strategies.js"), P = require("../ai-player.js");
function check(ok, message) {
  if (!ok)throw Error(message)
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function campaign({complexity, cities, startingTerritories, difficulty, seed, computers = 1}) {
  const map = LOC.generate({seed, count: 20, water: "small", islands: "none", abundance: "high"});
  let g = Game.create(map, {humans: 1, computers, complexity, cities, startingTerritories, difficulty, chance: "high"}), decisions = 0, phases = new Set();
  function choose() {
    let a = P.choose(g);
    check(eq(a, P.choose(g)), "Non-deterministic choice");
    check(eq(a, A.choose(g, P.forDifficulty(difficulty))), "Live/research choice differs");
    decisions++;
    phases.add(g.phase);
    return a
  }
  while (["draft", "stockpile"].includes(g.phase))Game.move(g, choose());
  E.init(g);
  for (let year = 1; year<=16 && g.phase !== "victory"; year++) {
    let guard = 0;
    while (g.phase === "development") {
      let a = choose();
      if (a)E.build(g, a.id, a.item, a.payment, a.sea); else E.end(g);
      check(++guard<300, "Development loop")
    }
    while (g.phase === "production")E.harvest(g);
    C.beginShipment(g);
    while (g.phase === "shipment")C.ship(g, choose());
    while (g.phase === "conquest") {
      let a = choose();
      if (a.type === "attack")C.attack(g, a.id, a.horse, a.weapon, a.boat ?? null, a.sea ?? null, a.catapult ?? null); else if (a.type === "relocate")C.relocate(g, a.id); else C.pass(g)
    }
    if (g.phase === "yearend" && year<16)C.next(g);
  }
  let restored = C.restore(JSON.parse(JSON.stringify(g)));
  for (let k of ["rules", "phase", "year", "territories", "players", "activePlayer", "history"])check(eq(g[k], restored[k]), "Replay mismatch: " + k);
  return {decisions, phases: [...phases], winner: g.combat?.winner ?? null}
}
function run() {
  let games = 0, decisions = 0, phases = new Set(), byComplexity = {};
  for (let complexity of ["beginner", "intermediate", "advanced", "expert"])for (let cities of [3, "all"])for (let startingTerritories of ["random", "selected"])for (let difficulty of [1, 5, 9]) {
    let r = campaign({
      complexity,
      cities,
      startingTerritories,
      difficulty,
      seed: "live-ai-" + complexity + "-" + cities + "-" + startingTerritories + "-" + difficulty,
      computers: startingTerritories === "random" ? 3: 1
    });
    games++;
    decisions += r.decisions;
    r.phases.forEach(x => phases.add(x));
    byComplexity[complexity] = (byComplexity[complexity] || 0) + 1;
  }
  check(phases.size === 5, "Not all choice phases covered");
  check(P.rates.length === 9 && P.rates.every((r, i) => !i || r<P.rates[i - 1]), "Invalid ladder");
  return {games, decisions, phases: [...phases], byComplexity}
}
module.exports = {run, campaign};
if (require.main === module)console.log(run());
