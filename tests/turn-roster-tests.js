/* Node: node tests/turn-roster-tests.js */
"use strict";
const LOC = require("../generator.js"), Game = require("../game.js"), E = require("../economy.js"), C = require("../conquest.js"), P = require("../pixel-panel.js");
const ids = g => P.turnRoster(g, E, C).map(p => p.id);
let checks = 0;
function check(actual, expected, label) {
  checks++;
  if (JSON.stringify(actual) !== JSON.stringify(expected))throw Error(label + ": " + JSON.stringify(actual) + " != " + JSON.stringify(expected))
}
function run() {
  check(ids(null), [], "Map preview");
  for (let difficulty = 1; difficulty<=9; difficulty++)for (let humans of [1, 2]) {
    let computers = humans === 1 ? 1: 2;
    let g = Game.create(LOC.generate({seed: "turn-roster-" + difficulty + "-" + humans, count: 20}), {humans, computers, difficulty, startingTerritories: "selected"});
    check(ids(g), g.order, "Draft includes unassigned seats");
    while (g.phase === "draft")Game.move(g, Game.choose(g));
    check(ids(g), g.order, "Stockpile order");
    while (g.phase === "stockpile")Game.move(g, Game.choose(g));
    E.init(g);
    for (let year = 1; year<=5; year++) {
      check(g.year, year, "Year advances");
      let order = E.yearlyOrder(g);
      for (let phase of ["development", "production", "interlude"]) {
        g.phase = phase;
        for (let p of order) {
          g.activePlayer = p;
          check(ids(g), order, phase + " order stable across player turns")
        }
      }
      g.phase = "interlude";
      C.beginShipment(g);
      check(ids(g), g.shipment.order, "Shipment order");
      while (g.phase === "shipment")C.ship(g, {kind: "pass"});
      check(ids(g), C.order(g), "Conquest order and duel attack handicap");
      for (let p of g.combat.order) {
        g.activePlayer = p;
        check(ids(g), g.combat.order, "Conquest order stable")
      }
      g.phase = "yearend";
      check(ids(g), E.nextYearOrder(g), "Next year preview");
      if (year < 5)C.next(g);
    }
    let loser = g.players.at( - 1).id;
    for (let t of g.territories)if (t.owner === loser)t.owner = 0;
    g.phase = "conquest";
    g.combat.order = g.order.slice();
    check(ids(g), g.order.filter(p => p !== loser), "Eliminated player omitted");
  }
  const colors = ["#111", "#222", "#333", "#444"], g = {
    phase: "development",
    year: 2,
    order: [0, 1, 2, 3],
    players: colors.map((color, id) => ({id, color})),
    territories: colors.map((_, owner) => ({owner}))
  };
  const draw = [];
  let ctx = {fillStyle: "", fillRect(x, y, w, h) {
    if (x === 5 && w === 8 && h === 7)draw.push(this.fillStyle)
  }};
  P.base(ctx, "DEVELOPMENT", P.turnRoster(g, E, C));
  check(draw, [colors[1], colors[2], colors[3], colors[0]], "Actual top-to-bottom oval paint order");
  return {checks};
}
module.exports = {run};
if (require.main === module)console.log(run());
