const assert = require("node:assert/strict"), LOC = require("../generator.js"), Game = require("../game.js"), E = require("../economy.js");
let games = 0, harvests = 0, builds = 0;
for (let i = 0; i<96; i++) {
  let g = Game.create(LOC.generate({seed: "econ" + i, count: 20 + i % 29}), {humans: 1, computers: 1 + i % 3, complexity: ["beginner", "intermediate", "advanced", "expert"][i % 4]});
  while (g.phase !== "production")Game.move(g, Game.choose(g));
  let migrated = E.restore(JSON.parse(JSON.stringify(g)));
  assert.equal(migrated.phase, "production");
  assert.equal(migrated.economy.events.length, 0);
  E.init(g);
  for (let y = 1; y<=6; y++) {
    if (y>1)while (g.phase === "development") {
      let a = E.choose(g);
      if (a) {
        E.build(g, a.id, a.item, a.payment, a.sea);
        builds++
      } else E.end(g)
    }
    while (g.phase === "production") {
      E.harvest(g);
      harvests++
    }
    assert.equal(g.year, y);
    assert.equal(g.phase, "interlude");
    assert(g.players.every(p => Object.values(p.resources).every(v => v>=0)));
    assert.deepEqual(g, E.restore(JSON.parse(JSON.stringify(g))));
    if (y<6)E.next(g)
  }
  games++
}
console.log(games + " six-year economies; " + harvests + " harvests; " + builds + " builds passed.");
// Controlled unit cases using a connected 3-territory friendly cluster and one enemy.
let g = {
  phase: "production",
  year: 1,
  activePlayer: 0,
  order: [0, 1],
  map: {settings: {seed: "unit"}},
  rules: {complexity: "advanced"},
  players: [{resources: {gold: 0, iron: 0, coal: 0, timber: 0}}, {resources: {gold: 0, iron: 0, coal: 0, timber: 0}}],
  territories: [{id: 0, owner: 0, neighbors: [1, 3], resource: "gold", city: true, horse: false, weapon: false, seas: [0], boats: []}, {id: 1, owner: 0, neighbors: [0, 2], resource: "pasture", city: false, horse: false, weapon: false, seas: [], boats: []}, {id: 2, owner: 0, neighbors: [1], resource: "iron", city: false, horse: false, weapon: false, seas: [], boats: []}, {id: 3, owner: 1, neighbors: [0], resource: "gold", city: false, horse: false, weapon: false, seas: [], boats: []}]
};
E.harvest(g);
assert.equal(g.players[0].resources.gold, 2);
assert.equal(g.players[0].resources.iron, 1);
assert(g.territories[1].horse);
E.harvest(g);
assert.equal(g.players[1].resources.gold, 1);
E.next(g);
E.end(g);
g.players[0].resources.gold = 10;
assert(!E.legalBuild(g, 3, "weapon", "gold"));
assert(!E.legalBuild(g, 0, "city", "gold"));
assert(!E.legalBuild(g, 1, "boat", "gold", 0));
E.build(g, 0, "boat", "gold", 0);
assert.equal(g.players[0].resources.gold, 7);
assert(!E.legalBuild(g, 0, "boat", "gold", 0));
E.build(g, 2, "weapon", "gold");
assert.equal(g.players[0].resources.gold, 5);
assert(!E.legalBuild(g, 2, "weapon", "gold"));
E.build(g, 2, "city", "gold");
assert.equal(g.players[0].resources.gold, 1);
E.end(g);
E.harvest(g);
E.harvest(g);
assert.equal(g.players[0].resources.iron, 3);
assert.equal(g.territories.filter(t => t.owner === 0 && t.horse).length, 2);
console.log("Focused rules and invalid purchase checks passed.");

// Catapult construction: expert only, all four materials, one per owned territory.
for (const complexity of ["beginner", "intermediate", "advanced", "expert"]) {
  let g = Game.create(LOC.generate({seed: "catapult-build", count: 20}), {humans: 1, computers: 1, complexity, startingTerritories: "random"});
  while (g.phase !== "production")Game.move(g, Game.choose(g));
  E.init(g);
  g.phase = "development";
  let p = g.activePlayer, t = g.territories.find(t => t.owner === p), enemy = g.territories.find(t => t.owner !== p), r = g.players[p].resources;
  for (let k of E.types)r[k] = 10;
  assert(!E.legalBuild(g, t.id, "catapult", "gold"));
  assert(!E.legalBuild(g, enemy.id, "catapult", "materials"));
  assert.equal(E.legalBuild(g, t.id, "catapult", "materials"), complexity === "expert");
  if (complexity === "expert") {
    for (let k of E.types) {
      r[k] = 9;
      assert(!E.legalBuild(g, t.id, "catapult", "materials"));
      r[k] = 10
    }
    E.build(g, t.id, "catapult", "materials");
    assert(t.catapult);
    assert(E.types.every(k => r[k] === 0));
    for (let k of E.types)r[k] = 10;
    assert(!E.legalBuild(g, t.id, "catapult", "materials"));
    assert.equal(g.economy.events.at( - 1).item, "catapult")
  }
}
console.log("Catapult construction checks passed.");
