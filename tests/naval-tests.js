const assert = require("node:assert/strict"), LOC = require("../generator.js"), Game = require("../game.js"), E = require("../economy.js"), C = require("../conquest.js");
let stats = {games: 0, finished: 0, shipments: 0, unitMoves: 0, naval: 0, navalWins: 0, navalLosses: 0, restores: 0};
for (let i = 0; i<80; i++) {
  let g = Game.create(LOC.generate({seed: "naval-" + i, count: 20 + i % 29, islands: "lots", water: "medium"}), {humans: 1, computers: 1 + i % 3, complexity: i % 2 ? "expert": "advanced", chance: ["low", "medium", "high"][i % 3], cities: 4});
  while (g.phase !== "production")Game.move(g, Game.choose(g));
  E.init(g);
  for (let y = 1; y<=16 && g.phase !== "victory"; y++) {
    while (g.phase === "development") {
      let a = E.choose(g);
      if (a)E.build(g, a.id, a.item, a.payment, a.sea); else E.end(g)
    }
    while (g.phase === "production")E.harvest(g);
    C.beginShipment(g);
    while (g.phase === "shipment") {
      let a = C.chooseShipment(g);
      let before = g.territories.reduce((n, t) => n + t.boats.length, 0);
      C.ship(g, a);
      assert(g.territories.every(t => t.boats.length<=1));
      assert.equal(g.territories.reduce((n, t) => n + t.boats.length, 0), before);
      stats.shipments++;
      if (!["stockpile", "pass"].includes(a.kind))stats.unitMoves++
    }
    while (g.phase === "conquest") {
      let a = C.choose(g);
      if (a.type === "attack") {
        let before = g.territories.reduce((n, t) => n + t.boats.length, 0);
        let defendingBoats = g.territories[a.id].boats.length;
        C.attack(g, a.id, a.horse, a.weapon, a.boat ?? null, a.sea ?? null, a.catapult ?? null);
        assert(g.territories.every(t => t.boats.length<=1));
        if (a.boat != null) {
          stats.naval++;
          if (g.combat.last.win)stats.navalWins++; else stats.navalLosses++;
          assert.equal(g.territories.reduce((n, t) => n + t.boats.length, 0), before - (g.combat.last.win ? defendingBoats: 1))
        }
      } else if (a.type === "relocate")C.relocate(g, a.id); else C.pass(g)
    }
    assert.deepEqual(g, C.restore(JSON.parse(JSON.stringify(g))));
    stats.restores++;
    if (g.phase === "yearend" && y<16)C.next(g)
  }
  if (g.phase === "victory")stats.finished++;
  stats.games++
}
console.log(JSON.stringify(stats));
// Focused cross-water and horse shipment checks, including incompatible waters and level gating.
let t = (id, owner, neighbors, seas, boats = [], horse = false, weapon = false) => ({id, owner, neighbors, seas, boats, horse, weapon, city: false, resource: null});
let g = {
  phase: "conquest",
  activePlayer: 0,
  year: 1,
  firstAttackPlayer: 0,
  order: [0, 1],
  map: {settings: {seed: "unit"}},
  rules: {complexity: "advanced", chance: "low", cities: 3},
  players: [{id: 0, stockpile: 0, resources: {gold: 0, iron: 0, coal: 0, timber: 0}}, {id: 1, stockpile: 2, resources: {gold: 2, iron: 0, coal: 0, timber: 0}}],
  territories: [t(0, 0, [1], [0], [0], true, true), t(1, 0, [0, 4], [1]), t(2, 1, [], [0], [0]), t(3, 1, [], [1]), t(4, 0, [1], [])],
  combat: {order: [0, 1], used: 0, last: null, winner: null},
  economy: {events: [], lastHarvest: null}
};
let a = C.getPlan(g, 2, 0, 0, 0, 0);
assert.equal(a.attack, 6);
assert.equal(a.defense, 3);
assert.equal(C.plans(g, 3).length, 0);
g.rules.complexity = "beginner";
assert.equal(C.plans(g, 2).length, 0);
g.rules.complexity = "advanced";
C.attack(g, 2, 0, 0, 0, 0);
assert.deepEqual(g.territories[2].boats, [0]);
assert.equal(g.territories[0].boats.length, 0);
assert.equal(g.territories[2].owner, 0);
assert.equal(g.players[0].resources.gold, 2);
g.phase = "interlude";
g.rules.complexity = "expert";
g.territories[0].horse = true;
g.territories[1].weapon = true;
C.beginShipment(g);
let move = C.shipments(g).find(a => a.kind === "horse" && a.from === 0 && a.to === 4 && a.weapon === 1);
assert(move);
C.ship(g, move);
assert(g.territories[4].horse && g.territories[4].weapon);
assert(!g.territories[0].horse && !g.territories[1].weapon);
console.log("Focused naval force, water accessibility, cargo, looting and horse route checks passed.");

// Single-boat capacity is independent of sea and protects occupied friendly ports.
{
  let g = {
    phase: "development",
    activePlayer: 0,
    year: 1,
    order: [0, 1],
    firstAttackPlayer: 0,
    map: {settings: {seed: "one-boat"}},
    rules: {complexity: "expert", chance: "low", cities: 6},
    players: [{id: 0, stockpile: 0, resources: {gold: 20, iron: 0, coal: 0, timber: 20}}, {id: 1, stockpile: 3, resources: {gold: 0, iron: 0, coal: 0, timber: 0}}],
    territories: [t(0, 0, [1], [0, 1], [0]), t(1, 0, [0], [0, 1], [1]), t(2, 0, [], [0]), t(3, 1, [], [0])],
    economy: {events: [], lastHarvest: null}
  };
  assert(!E.legalBuild(g, 0, "boat", "gold", 1));
  assert(!E.legalBuild(g, 0, "boat", "materials", 0));
  assert(E.legalBuild(g, 2, "boat", "gold", 0));
  g.phase = "interlude";
  C.beginShipment(g);
  let moves = C.shipments(g).filter(a => a.kind === "boat");
  assert(!moves.some(a => a.from === 0 && a.to === 1));
  let a = moves.find(a => a.from === 0 && a.to === 2);
  assert(a);
  C.ship(g, a);
  assert.equal(g.territories[0].boats.length, 0);
  assert.deepEqual(g.territories[2].boats, [0]);
  assert.deepEqual(g.territories[1].boats, [1]);
}
console.log("Single-boat construction, shipment and naval capture checks passed.");

// Every combination of optional boat cargo, plus occupied destinations and adjacent support.
{
  let make = () => ({
    phase: "conquest",
    activePlayer: 0,
    year: 1,
    firstAttackPlayer: 0,
    order: [0, 1],
    map: {settings: {seed: "cat-boat"}},
    rules: {complexity: "expert", chance: "low", cities: 6},
    players: [{id: 0, stockpile: 0, resources: {gold: 0, iron: 0, coal: 0, timber: 0}}, {id: 1, stockpile: 2, resources: {gold: 0, iron: 0, coal: 0, timber: 0}}],
    territories: [{...t(0, 0, [], [0], [0], true, true), catapult: true}, t(1, 0, [], [0]), {...t(2, 1, [3], [0]), city: true, catapult: true}, {...t(3, 1, [2], []), weapon: true, horse: true}],
    combat: {order: [0, 1], used: 0, last: null, winner: null},
    economy: {events: [], lastHarvest: null}
  });
  for (let h of [false, true])for (let w of [false, true])for (let cat of [false, true]) {
    let g = make(), a = C.getPlan(g, 2, h ? 0: null, w ? 0: null, 0, 0, cat ? 0: null);
    assert.equal(a.attack, 2 + Number(h) + 3 * Number(w) + 20 * Number(cat));
    if (cat) {
      C.attack(g, 2, h ? 0: null, w ? 0: null, 0, 0, 0);
      assert(g.combat.last.win && g.territories[2].catapult && !g.territories[0].catapult);
      assert(!g.territories[2].city && !g.territories[3].horse && !g.territories[3].weapon)
    }
    g = make();
    g.phase = "interlude";
    C.beginShipment(g);
    let moves = C.shipments(g).filter(a => a.kind === "boat" && a.to === 1);
    let m = moves.find(a => a.horse === h && a.weapon === w && Boolean(a.catapult) === cat);
    assert(m);
    C.ship(g, m);
    assert.equal(Boolean(g.territories[1].catapult), cat);
    assert.equal(g.territories[0].catapult, !cat);
    assert.equal(g.territories[1].horse, h);
    assert.equal(g.territories[1].weapon, w)
  }
  let g = make();
  g.territories[1].catapult = true;
  g.phase = "interlude";
  C.beginShipment(g);
  assert(!C.shipments(g).some(a => a.kind === "boat" && a.to === 1 && a.catapult));
  g = make();
  g.territories[0].neighbors = [2];
  g.territories[2].neighbors.push(0);
  assert.equal(C.getPlan(g, 2, null, null, 0, 0, 0).attack, C.getPlan(g, 2, null, null, 0, 0).attack);
  assert.equal(C.getPlan(g, 2, null, null, 0, 0, 0).catapults.length, 1);
  g = make();
  g.rules.complexity = "advanced";
  assert(!C.getPlan(g, 2, null, null, 0, 0, 0));
}
console.log("Boat catapult cargo combinations and capacity checks passed.");

// Horse can transport weapon and/or catapult along one or two friendly borders.
{
  let make = () => ({
    phase: "shipment",
    activePlayer: 0,
    year: 1,
    firstAttackPlayer: 0,
    order: [0, 1],
    map: {settings: {seed: "horse-cat"}},
    rules: {complexity: "expert", chance: "low", cities: 6},
    players: [{id: 0, stockpile: 0, resources: {gold: 0, iron: 0, coal: 0, timber: 0}}, {id: 1, stockpile: 4, resources: {gold: 0, iron: 0, coal: 0, timber: 0}}],
    territories: [{...t(0, 0, [1], [], [], true, true), catapult: true}, t(1, 0, [0, 2], []), t(2, 0, [1, 3], []), t(3, 0, [2, 4], []), t(4, 1, [3], [])],
    shipment: {order: [0, 1], last: null},
    economy: {events: [], lastHarvest: null}
  });
  for (let dest of [1, 2])for (let w of [false, true])for (let cat of [false, true]) {
    let g = make(), a = C.shipments(g).find(a => a.kind === "horse" && a.to === dest && (a.weapon === 0) === w && (a.catapult === 0) === cat);
    assert(a);
    C.ship(g, a);
    assert(g.territories[dest].horse && !g.territories[0].horse);
    assert.equal(Boolean(g.territories[dest].catapult), cat);
    assert.equal(g.territories[0].catapult, !cat);
    assert.equal(g.territories[dest].weapon, w);
    assert.equal(g.activePlayer, 1)
  }
  let g = make();
  assert(!C.shipments(g).some(a => a.kind === "horse" && a.to>=3));
  g.territories[2].catapult = true;
  assert(!C.shipments(g).some(a => a.kind === "horse" && a.to === 2 && a.catapult != null));
  g = make();
  g.territories[1].owner = 1;
  assert(!C.shipments(g).some(a => a.kind === "horse" && a.to === 2));
  g = make();
  g.territories[0].catapult = false;
  g.territories[1].catapult = true;
  let a = C.shipments(g).find(a => a.kind === "horse" && a.to === 2 && a.catapult === 1);
  assert(a);
  C.ship(g, a);
  assert(g.territories[2].catapult && !g.territories[1].catapult)
}
console.log("Horse catapult shipment range, cargo combinations and capacity checks passed.");
