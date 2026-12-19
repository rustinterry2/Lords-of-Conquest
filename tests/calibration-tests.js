/* Node: node tests/calibration-tests.js */
const assert = require("node:assert/strict"), PG = require("../postgame.js"), LOC = require("../generator.js"), Game = require("../game.js"), E = require("../economy.js"), C = require("../conquest.js");
const event = (player, defender, prob, win) => ({type: "attack", player, defender, prob, win});
const empty = () => Array.from({length: 10}, (_, j) => ({chance: (j + 1) / 10, attack: {count: 0, wins: 0}, defend: {count: 0, wins: 0}}));
const nobs = b => b.reduce((s, v) => s + v.attack.count + v.defend.count, 0);
function verify(g) {
  const expected = g.players.map(() => ({bins: empty(), missing: 0})), all = {bins: empty(), missing: 0};
  for (let e of g.economy?.events || []) {
    if (e.type !== "attack")continue;
    for (let [id, q, role, win] of [[e.player, e.prob, "attack", e.win], [e.defender, 1 - e.prob, "defend", !e.win]]) {
      if (!g.players[id])continue;
      for (let r of [all, expected[id]]) {
        if (!Number.isFinite(e.prob) || e.prob<0 || e.prob>1 || typeof e.win !== "boolean") {
          r.missing++;
          continue
        }
        let b = r.bins[Math.max(1, Math.min(10, Math.floor(q * 10 + .500000001))) - 1][role];
        b.count++;
        b.wins += Number(win)
      }
    }
  }
  assert.deepEqual(PG.calibration(g), all);
  for (let i = 0; i<expected.length; i++)assert.deepEqual(PG.calibration(g, i), expected[i]);
  for (let j = 0; j<10; j++)for (let role of ["attack", "defend"])for (let k of ["count", "wins"])assert.equal(all.bins[j][role][k], expected.reduce((s, r) => s + r.bins[j][role][k], 0));
  return nobs(all.bins)
}
let g = {
  players: [{human: true}, {human: false}, {human: false}, {human: true}],
  economy: {
    events: [event(0, 1, .7, true), event(0, 2, .73, false), event(1, 0, .3, false), event(2, 0, .28, true), event(1, 2, .7, true), event(1, 0, 1, true), event(0, 1, 1, true), event(0, 3, .55, true), event(1, 0, undefined, true), event(0, 1, .049, false), event(0, 1, .95, true)]
  }
};
assert.equal(verify(g), 20);
assert.equal(PG.calibration(g).missing, 2);
assert.deepEqual(PG.calibration(g, 0).bins[6].attack, {count: 2, wins: 1});
assert.deepEqual(PG.calibration(g, 0).bins[6].defend, {count: 2, wins: 1});
assert.deepEqual(PG.calibration(g, 0).bins[0].defend, {count: 1, wins: 0});
assert.deepEqual(PG.calibration(g, 0).bins[0].attack, {count: 1, wins: 0});
assert.deepEqual(PG.calibration(g, 0).bins[9].attack, {count: 2, wins: 2});
assert.deepEqual(PG.calibration(g, 1).bins[9].attack, {count: 1, wins: 1});
assert.equal(PG.calibration(g, 3).bins[4].defend.count, 1);
assert.equal(PG.calibration(g, 3).bins[4].defend.wins, 0);
assert.equal(verify({players: g.players, economy: {events: []}}), 0);
let games = 0, observations = 0;
for (let i = 0; i<12; i++) {
  let g = Game.create(LOC.generate({seed: "calibration-" + i, count: 20}), {
    humans: 1,
    computers: 1 + i % 3,
    complexity: "expert",
    startingTerritories: "random",
    chance: ["low", "medium", "high"][Math.floor(i / 3) % 3],
    cities: 3
  });
  while (g.phase !== "production")Game.move(g, Game.choose(g));
  E.init(g);
  for (let y = 1; y<=12 && g.phase !== "victory"; y++) {
    while (g.phase === "development") {
      let a = E.choose(g);
      if (a)E.build(g, a.id, a.item, a.payment, a.sea); else E.end(g)
    }
    while (g.phase === "production")E.harvest(g);
    C.beginShipment(g);
    while (g.phase === "shipment")C.ship(g, C.chooseShipment(g));
    while (g.phase === "conquest") {
      let a = C.choose(g);
      if (a.type === "attack") {
        let prob = C.getPlan(g, a.id, a.horse, a.weapon, a.boat ?? null, a.sea ?? null, a.catapult ?? null).prob;
        C.attack(g, a.id, a.horse, a.weapon, a.boat ?? null, a.sea ?? null, a.catapult ?? null);
        assert.equal(g.economy.events.at( - 1).prob, prob)
      } else if (a.type === "relocate")C.relocate(g, a.id); else C.pass(g)
    }
    if (g.phase === "yearend" && y<12)C.next(g)
  }
  let n = verify(g);
  observations += n;
  assert.equal(n, 2 * g.economy.events.filter(e => e.type === "attack").length);
  let restored = C.restore(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(PG.calibration(restored), PG.calibration(g));
  for (let i = 0; i<g.players.length; i++)assert.deepEqual(PG.calibration(restored, i), PG.calibration(g, i));
  const report = PG.summarize(g);
  assert.deepEqual(report.calibration, PG.calibration(g));
  assert.deepEqual(report.calibrationByPlayer, g.players.map((_, i) => PG.calibration(g, i)));
  games++
}
console.log("Calibration: per-player and pooled attack/defend counts, exact odds, 0/100% endpoints, empty bins, replay; " + games + " campaigns and " + observations + " player-role observations passed.");
