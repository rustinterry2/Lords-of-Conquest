/* Random initial order, survivor-only annual rotation and replay compatibility. */
"use strict";
const assert = require("node:assert/strict");
const LOC = require("../generator.js"), G = require("../game.js"), E = require("../economy.js"), C = require("../conquest.js"), P = require("../pixel-panel.js");
const copy = value => JSON.parse(JSON.stringify(value));
const roster = g => P.turnRoster(g, E, C).map(p => p.id);
const completeSetup = g => {
  while (["draft", "stockpile"].includes(g.phase))G.move(g, G.choose(g));
  E.init(g)
};
const finishYear = g => {
  while (g.phase === "conquest")C.pass(g);
  assert.equal(g.phase, "yearend")
};
function enterConquest(g, expected) {
  for (let phase of ["development", "production"]) {
    if (g.phase !== phase)continue;
    const observed = [];
    while (g.phase === phase) {
      observed.push(g.activePlayer);
      assert.deepEqual(roster(g), expected);
      if (phase === "development")E.end(g); else E.harvest(g)
    }
    assert.deepEqual(observed, expected)
  }
  C.beginShipment(g);
  assert.deepEqual(g.shipment.order, expected);
  const shipped = [];
  while (g.phase === "shipment") {
    shipped.push(g.activePlayer);
    C.ship(g, {kind: "pass"})
  }
  assert.deepEqual(shipped, expected);
  assert.deepEqual(g.combat.order, expected);
  assert.deepEqual(roster(g), expected)
}
function run() {
  // Different random map seeds produce different unbiased Fisher-Yates permutations.
  // Draft and random deals share the initial order, including in later phases.
  const starts = Array.from({length: 9}, () => new Set());
  const permutations = Array.from({length: 9}, () => new Set());
  for (let i = 0; i < 64; i++) {
    const m = LOC.generate({count: 20, seed: "annual-order-" + i});
    for (let n = 3; n <= 8; n++) {
      const opts = {humans: 1, computers: n - 1, difficulty: 9};
      const g = G.create(m, opts);
      const random = G.create(m, {...opts, startingTerritories: "random"});
      assert.deepEqual(g.order.slice().sort((a, b) => a - b), Array.from({length: n}, (_, p) => p));
      assert.deepEqual(g.order, random.order);
      assert.deepEqual(g.order, G.create(m, opts).order);
      assert.deepEqual(g.annualOrder, g.order);
      assert.equal(g.activePlayer, g.order[0]);
      assert.equal(g.firstAttackPlayer, g.order[0]);
      assert.deepEqual(G.restore(copy(random)), random);
      starts[n].add(g.order[0]);
      permutations[n].add(g.order.join(","))
    }
  }
  for (let n = 3; n <= 8; n++) {
    assert.equal(starts[n].size, n, "All seats can start");
    assert(permutations[n].size > n, "Shuffle more than the first seat")
  }
  const g = G.create(LOC.generate({count: 20, seed: "survivor-rotation"}), {humans: 1, computers: 4, startingTerritories: "random", cities: "all"});
  completeSetup(g);
  const [a, b, c, d, e] = g.order;
  const original = [a, b, c, d, e];
  enterConquest(g, original);
  // Remove the next two rotation candidates at different positions.
  for (const t of g.territories)if ([b, d].includes(t.owner))t.owner = e;
  assert.deepEqual(roster(g), [a, c, e]);
  finishYear(g);
  assert.deepEqual(roster(g), [c, e, a]);
  const yearOne = g.economy.snapshots.at(-1);
  assert.deepEqual(yearOne.annualOrder, original);
  C.next(g);
  enterConquest(g, [c, e, a]);
  // The current year's first player is eliminated; do not skip the next survivor.
  for (const t of g.territories)if (t.owner === c)t.owner = a;
  // Current player c is already eliminated; pass advances to the next live seat.
  finishYear(g);
  assert.deepEqual(roster(g), [e, a]);
  C.next(g);
  enterConquest(g, [e, a]);
  finishYear(g);
  assert.deepEqual(roster(g), [a, e]);
  C.next(g);
  enterConquest(g, [a, e]);
  finishYear(g);
  assert.deepEqual(roster(g), [e, a]);
  assert.deepEqual(g.order, original, "Initial order stays available to replay setup");
  assert.deepEqual(roster(E.mapView(g, yearOne)), [c, e, a], "Historical roster uses that year's order");

  // Both the new randomized order and old fixed-order histories replay exactly.
  for (const legacy of [false, true]) {
    const campaign = G.create(LOC.generate({count: 20, seed: "rotation-replay"}), {humans: 1, computers: 3, startingTerritories: "selected", cities: "all"}, true, legacy);
    completeSetup(campaign);
    for (let year = 1; year <= 5; year++) {
      const expected = campaign.order.slice((year - 1) % 4).concat(campaign.order.slice(0, (year - 1) % 4));
      enterConquest(campaign, expected);
      finishYear(campaign);
      assert.deepEqual(C.restore(copy(campaign)), campaign);
      if (year < 5)C.next(campaign)
    }
    assert.equal(!!campaign.annualOrder, !legacy)
  }

  // The original two-player handicap matrix is unchanged for every difficulty.
  for (let difficulty = 1; difficulty <= 9; difficulty++) {
    const duel = G.create(LOC.generate({count: 20, seed: "duel-order"}), {difficulty});
    const [first, attack] = G.handicaps[difficulty - 1];
    assert.equal(duel.activePlayer, first);
    completeSetup(duel);
    for (let year = 1; year <= 3; year++) {
      const p = (first + year - 1) % 2, q = (attack + year - 1) % 2;
      assert.deepEqual(E.yearlyOrder(duel), [p, 1 - p]);
      while (duel.phase === "development")E.end(duel);
      while (duel.phase === "production")E.harvest(duel);
      C.beginShipment(duel);
      assert.deepEqual(duel.shipment.order, [p, 1 - p]);
      while (duel.phase === "shipment")C.ship(duel, {kind: "pass"});
      assert.deepEqual(duel.combat.order, [q, 1 - q]);
      finishYear(duel);
      if (year < 3)C.next(duel)
    }
    assert.deepEqual(C.restore(copy(duel)), duel)
  }
  // With a computer first, automatic drafting must hand control to Blue.
  const {makeHarness} = require("./endgame-dialog-tests.js");
  const h = makeHarness([0, 123]);
  h.evalUI('show("setup")');
  h.click("preview");
  h.control("PROCEED");
  const order = JSON.parse(h.evalUI("JSON.stringify(game.order)"));
  assert.notEqual(order[0], 0);
  for (let i = 0; h.evalUI("!human() || !!result"); i++) {
    assert(i < 60, "Computer-first drafting should reach the human");
    h.flush();
    assert.equal(h.elements.get("boardError").textContent, "")
  }
  assert.equal(h.evalUI("game.activePlayer"), 0);
  assert.deepEqual(JSON.parse(h.evalUI("JSON.stringify(game.history.map(x=>x.player))")), order.slice(0, order.indexOf(0)));
  assert(h.elements.get("controlHits").children.some(b => b.getAttribute("aria-label") === "INFO"));
  console.log("384 seeded multiplayer permutations, survivor rotation, roster history, legacy replay all nine duel handicaps and computer-first UI handoff passed.")
}
run();
