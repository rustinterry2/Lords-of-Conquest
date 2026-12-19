/* Node: node tests/campaign-log-tests.js */
"use strict";
const LOC = require("../generator.js"), G = require("../game.js"), E = require("../economy.js"), C = require("../conquest.js"), L = require("../campaign-log.js"), P = require("../ai-player.js");
function run() {
  let checked = 0, types = new Set(), events = 0;
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function check(ok, msg) {
    if (!ok)throw Error(msg);
    checked++
  }
  for (let i = 0; i<12; i++) {
    let g = G.create(LOC.generate({seed: "log-" + i, count: 20}), {
      humans: 1,
      computers: 1 + i % 3,
      complexity: ["beginner", "intermediate", "advanced", "expert"][i % 4],
      startingTerritories: i % 2 ? "random": "selected",
      difficulty: 1 + i % 9,
      cities: i % 3 ? "all": 3,
      chance: "high"
    });
    let initial = L.entries(g);
    check(initial.length>=2, "setup");
    while (["draft", "stockpile"].includes(g.phase))G.move(g, P.choose(g));
    E.init(g);
    for (let y = 1; y<=8 && g.phase !== "victory"; y++) {
      while (g.phase === "development") {
        let a = P.choose(g);
        if (a)E.build(g, a.id, a.item, a.payment, a.sea); else E.end(g)
      }
      while (g.phase === "production")E.harvest(g);
      C.beginShipment(g);
      while (g.phase === "shipment")C.ship(g, P.choose(g));
      while (g.phase === "conquest") {
        let a = P.choose(g);
        if (a.type === "attack")C.attack(g, a.id, a.horse, a.weapon, a.boat ?? null, a.sea ?? null, a.catapult ?? null); else if (a.type === "relocate")C.relocate(g, a.id); else C.pass(g)
      }
      if (g.phase === "yearend") {
        check(L.entries(g).some(a => a.text === "Year " + y + " complete."), "year complete");
        if (y<8)C.next(g)
      }
    }
    if (i === 1 && g.phase !== "victory")C.abandon(g);
    let before = JSON.stringify(g), log = L.entries(g), rest = C.restore(JSON.parse(before));
    check(JSON.stringify(g) === before, "log mutated game");
    check(eq(g, rest), "full replay equality");
    check(eq(log, L.entries(rest)), "log replay equality");
    let legacy = JSON.parse(before);
    for (let x of legacy.economy.events) {
      for (let k of ["horseSites", "attack", "defense", "loot", "destroyed", "targetBefore", "targetAfter", "stockpileCaptured", "stockpileAfter", "eliminated", "from"])delete x[k];
      if (!["harvest", "build", "attack"].includes(x.type)) {
        delete x.player;
        delete x.year
      }
    }
    check(eq(log, L.entries(C.restore(legacy))), "legacy replay reconstructs log");
    for (let x of g.economy.events) {
      types.add(x.type);
      check(Number.isInteger(x.player) && Number.isInteger(x.year), "actor/time");
      events++
    }
    check(log.every((x, j) => !j || x.year>=log[j - 1].year), "chronology");
    check(log.filter(x => x.type === "attack").length === g.economy.events.filter(x => x.type === "attack").length, "attack coverage");
    check(log.filter(x => x.type === "ship").length === g.economy.events.filter(x => x.type === "ship").length, "shipment coverage");
  }
  return {checked, events, types: [...types]}
}
module.exports = {run};
if (require.main === module)console.log(run());
