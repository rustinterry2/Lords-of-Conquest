const assert = require("node:assert/strict"), LOC = require("../generator.js"), Game = require("../game.js"), E = require("../economy.js"), C = require("../conquest.js");
let tally = {games: 0, finished: 0, attacks: 0, captures: 0, losses: 0, loot: 0, years: 0, restores: 0};
for (let i = 0; i<108; i++) {
  let g = Game.create(LOC.generate({seed: "war-" + i, count: 20 + i % 29, islands: i % 3 ? "some": "none"}), {
    humans: 1,
    computers: 1 + i % 3,
    chance: ["low", "medium", "high"][Math.floor(i / 3) % 3],
    complexity: ["beginner", "intermediate", "advanced", "expert"][i % 4],
    cities: 3 + i % 4,
    difficulty: 1 + i % 9
  });
  while (g.phase !== "production")Game.move(g, Game.choose(g));
  E.init(g);
  for (let y = 1; y<=15 && g.phase !== "victory"; y++) {
    while (g.phase === "development") {
      let a = E.choose(g);
      if (a)E.build(g, a.id, a.item, a.payment, a.sea); else E.end(g)
    }
    while (g.phase === "production")E.harvest(g);
    C.begin(g);
    let steps = 0;
    while (g.phase === "conquest") {
      let a = C.choose(g);
      if (a.type === "attack") {
        let pre = g.territories[a.id].owner;
        C.attack(g, a.id, a.horse, a.weapon, a.boat ?? null, a.sea ?? null, a.catapult ?? null);
        tally.attacks++;
        if (g.territories[a.id].owner !== pre)tally.captures++; else tally.losses++;
        if (Object.keys(g.combat.last.loot).length)tally.loot++
      } else if (a.type === "relocate")C.relocate(g, a.id); else C.pass(g);
      assert(++steps<=8);
      assert(g.players.every(p => p.stockpile === null || g.territories[p.stockpile].owner === p.id));
      assert(g.players.every(p => Object.values(p.resources).every(x => x>=0)))
    }
    tally.years++;
    if (y % 3 === 0 || g.phase === "victory") {
      assert.deepEqual(g, C.restore(JSON.parse(JSON.stringify(g))));
      tally.restores++
    }
    if (g.phase === "yearend" && y<15)C.next(g)
  }
  if (g.phase === "victory")tally.finished++;
  tally.games++
}
assert.equal(C.probability(5, 5, "low"), 1);
assert.equal(C.probability(5, 5, "medium"), .5);
assert.equal(C.probability(3, 6, "high"), 1 / 3);
assert.equal(C.probability(3, 6, "medium"), 1 / 9);
assert.equal(C.probability(0, 6, "high"), 0);
let legacy = Game.create(LOC.generate({seed: "legacy"}), {});
while (legacy.phase === "draft" || legacy.phase === "stockpile")Game.move(legacy, Game.choose(legacy));
while (legacy.phase === "production")E.harvest(legacy);
E.next(legacy);
assert.deepEqual(C.restore(JSON.parse(JSON.stringify(legacy))), legacy);
console.log(JSON.stringify(tally));
console.log("Chance modes and legacy economy replay passed.");

// All means every territory, independent of cities or year end.
{
  let g = Game.create(LOC.generate({count: 20, seed: "all-territories-test"}), {humans: 1, computers: 3, startingTerritories: "random", cities: "all", complexity: "expert"});
  while (g.phase === "stockpile")Game.move(g, Game.choose(g));
  E.init(g);
  for (let u of g.territories)u.city = u.owner === 0;
  assert.equal(C.victory(g, true), null);
  assert.equal(C.victory(g, false), null);
  for (let u of g.territories) {
    u.owner = 0;
    u.city = false
  }
  g.territories[0].owner = 1;
  assert.equal(C.victory(g, true), null);
  g.territories[0].owner = 0;
  assert.equal(C.victory(g, true), 0);
  assert.equal(C.victory(g, false), 0);
  g.phase = "interlude";
  C.begin(g);
  C.pass(g);
  assert.equal(g.phase, "victory");
  assert.equal(g.combat.winner, 0);
  g.rules.cities = 6;
  assert.equal(C.victory(g, false), 0);
  assert.equal(Game.rules({cities: "all"}).cities, "all");
}
console.log("All territories victory checks passed.");

// Siege network: only defender-owned supporting neighbors are damaged.
for (let i = 0; i<30; i++) {
  let g = Game.create(LOC.generate({seed: "siege-" + i, count: 30}), {humans: 3, computers: 0, complexity: "expert", startingTerritories: "random", chance: "low"});
  while (g.phase !== "production")Game.move(g, Game.choose(g));
  E.init(g);
  g.phase = "interlude";
  C.begin(g);
  let p = g.activePlayer, d = (p + 1) % 3, q = (p + 2) % 3, t = g.territories.find(t => t.neighbors.length>=4), [a, b, s, z] = t.neighbors;
  for (let u of g.territories) {
    u.owner = q;
    u.catapult = u.city = u.horse = u.weapon = false
  }
  t.owner = d;
  g.territories[s].owner = d;
  for (let id of [a, b]) {
    g.territories[id].owner = p;
    g.territories[id].catapult = true
  }
  for (let id of [t.id, s, z]) {
    let u = g.territories[id];
    u.city = u.horse = u.weapon = u.catapult = true
  }
  g.territories[a].catapult = g.territories[b].catapult = false;
  let base = C.getPlan(g, t.id);
  g.territories[a].catapult = g.territories[b].catapult = true;
  let plan = C.getPlan(g, t.id);
  assert.equal(plan.attack, base.attack + 40);
  assert.equal(plan.defense, base.defense);
  assert.equal(plan.catapults.length, 2);
  assert(C.plans(g, t.id).every(a => a.catapults.length === 2));
  let resources = g.territories.map(u => u.resource);
  let move = i % 2 === 0 ? a: null;
  let moving = C.getPlan(g, t.id, null, null, null, null, move);
  assert.equal(moving.attack, plan.attack);
  assert(!C.getPlan(g, t.id, null, null, null, null, s));
  C.attack(g, t.id, null, null, null, null, move);
  assert(g.combat.last.win);
  assert.equal(t.owner, p);
  assert.equal(g.territories[s].owner, d);
  assert.equal(t.catapult, move !== null);
  assert.equal(g.territories[a].catapult, move === null);
  assert(g.territories[b].catapult);
  for (let id of [t.id, s])for (let k of ["city", "horse", "weapon"])assert(!g.territories[id][k]);
  assert(!g.territories[s].catapult);
  assert(g.territories[z].city && g.territories[z].catapult);
  assert.deepEqual(g.territories.map(u => u.resource), resources)
}
console.log("30 siege network fixtures passed.");

// Failed attack: uncommitted adjacent siege support remains in place, committed catapult is lost.
{
  let failed = 0;
  for (let i = 0; i<80; i++) {
    let g = Game.create(LOC.generate({seed: "siege-loss-" + i, count: 30}), {humans: 2, computers: 0, complexity: "expert", startingTerritories: "random", chance: "high"});
    while (g.phase !== "production")Game.move(g, Game.choose(g));
    E.init(g);
    g.phase = "interlude";
    C.begin(g);
    let p = g.activePlayer, d = 1 - p, t = g.territories.find(t => t.neighbors.length>=4), [a, b] = t.neighbors;
    for (let u of g.territories) {
      u.owner = d;
      u.city = u.weapon = u.horse = true;
      u.catapult = false
    }
    for (let id of [a, b]) {
      g.territories[id].owner = p;
      g.territories[id].catapult = true
    }
    let move = i % 2 === 0 ? a: null;
    C.attack(g, t.id, null, null, null, null, move);
    if (!g.combat.last.win) {
      failed++;
      assert.equal(t.owner, d);
      assert(t.city && t.weapon && t.horse);
      assert.equal(g.territories[a].catapult, move === null);
      assert(g.territories[b].catapult)
    }
  }
  assert(failed>0);
  console.log(failed + " failed siege movement cases passed.")
}
