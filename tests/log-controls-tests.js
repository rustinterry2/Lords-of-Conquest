/* Node: node tests/log-controls-tests.js. Real game + shared DOM/timer harness. */
"use strict";
const assert = require("node:assert/strict"), LOC = require("../generator.js"),
Game = require("../game.js"), Economy = require("../economy.js"), Conquest = require("../conquest.js"),
{makeHarness} = require("./endgame-dialog-tests.js");

function campaign() {
  const g = Game.create(LOC.generate({count: 20, seed: "log-controls", islands: "none", water: "small"}), {
    humans: 2,
    computers: 0,
    startingTerritories: "random",
    complexity: "expert",
    cities: "all"
  });
  while (g.phase === "stockpile")Game.move(g, Game.choose(g));
  while (g.phase === "production")Economy.harvest(g);
  Conquest.beginShipment(g);
  // A real legal shipment option for the active player.
  const own = g.territories.find(t => t.owner === g.activePlayer && t.neighbors.some(id => g.territories[id].owner === t.owner));
  assert(own);
  own.horse = true;
  const shipment = JSON.stringify(g);
  while (g.phase === "shipment")Conquest.ship(g, {kind: "pass"});
  const conquest = JSON.stringify(g);
  while (g.phase === "conquest")Conquest.pass(g);
  const yearend = JSON.stringify(g);
  Conquest.next(g);
  for (const p of g.players)p.resources.gold = 20;
  return {shipment, conquest, yearend, development: JSON.stringify(g)};
}
function run() {
  let assertions = 0;
  function check(ok, msg) {
    assert(ok, msg);
    assertions++
  }
  const states = campaign();
  function start(phase, mutated = false) {
    const h = makeHarness();
    h.evalUI(`game=${states[phase]};show("board");render()`);
    if (mutated)h.evalUI('closeLog=function(){if(!logOpen)return;hideLog();schedule()}');
    return h;
  }
  function bounds(h, label) {
    const b = h.elements.get("controlHits").children.find(x => x.getAttribute("aria-label") === label);
    check(b, "Missing button: " + label);
    return ["left", "top", "width", "height"].map(k => parseFloat(b.style[k]));
  }
  function layout(h, end) {
    const a = bounds(h, "INFO"), b = bounds(h, end);
    check(a[1] === b[1] && a[1]>65, "Bottom row " + end);
    check(a[0] + a[2] < b[0], "Info left of " + end + " with an inactive gap");
    const middle = r => r[0] + r[2] / 2;
    check(Math.abs(middle(a) - 100 * 105.25 / 304) <= 100 / 304, "Info centered in left column");
    check(Math.abs(middle(b) - 100 * 235.75 / 304) <= 100 / 304, "End centered in right column");
    check(Math.abs(b[2] - 100 * (end.length * 6 - 1) / 304) < 1e-6, "End target matches label width");
    check(a[3] === 100 * 7 / 44 && b[3] === a[3], "Exact label height");
    return [a, b];
  }
  function openClose(h, mutated = false) {
    h.control("LOG");
    check(h.evalUI("logOpen&&!$(\"campaignLog\").hidden&&hits.inert"), "Log open and controls blocked");
    if (mutated)h.evalUI("closeLog()"); else h.click("logClose");
    check(h.evalUI("!logOpen&&$(\"campaignLog\").hidden&&!hits.inert"), "Log closed and controls usable");
  }
  const h = start("yearend"), anchor = layout(h, "END YEAR");
  check(bounds(h, "LOG")[1]<anchor[0][1], "Log above bottom controls");
  openClose(h);
  h.control("INFO");
  check(h.evalUI('menu==="info"'), "Info works after closing year-end log");
  // The user later requested Exit on the right and End Game on the left.
  check(bounds(h, "EXIT")[0]>bounds(h, "END GAME")[0], "Scouting Exit on right");
  openClose(h);
  check(h.evalUI('menu==="info"'), "Scouting screen preserved");
  h.control("FORCE COUNT");
  check(h.evalUI('menu==="info-force"'), "Force count works");
  h.control("BACK");
  check(h.evalUI('menu==="info"'), "Back works");
  openClose(h);
  openClose(h);
  h.control("EXIT");
  check(h.evalUI('menu==="main"'), "Exit works after repeated log opens");
  openClose(h);
  h.control("END YEAR");
  check(h.evalUI('game.year===2&&game.phase==="development"'), "End Year works exactly once");

  for (const [phase, end, options] of [
  ["development", "END DEV", ["WEAPON"]],
  ["shipment", "END SHIPMENT", ["MAKE SHIPMENT", "MOVE STOCKPILE"]],
  ["conquest", "END CONQUEST", ["PLAN ATTACK", "MOVE STOCKPILE"]]
  ]) {
    const t = start(phase);
    const current = layout(t, end);
    check(current[0][1] === anchor[0][1] && current[1][1] === anchor[1][1], phase + " fixed bottom row");
    for (const label of options)check(bounds(t, label)[1]<anchor[0][1], label + " above bottom row");
    t.control("INFO");
    openClose(t);
    t.control("EXIT");
    check(t.evalUI('menu==="main"&&game.phase===' + JSON.stringify(phase)), "Normal phase controls work");
    const before = t.evalUI("JSON.stringify(game)");
    t.control(end);
    check(t.evalUI("JSON.stringify(game)") !== before, end + " changes actual game state");
  }

  // Prove the regression test catches the original stale-hit-target defect.
  const broken = start("yearend", true);
  openClose(broken, true);
  let rejected = false;
  try {
    broken.control("INFO");
    rejected = broken.evalUI('menu!=="info"')
  } catch{
    rejected = true
  }
  check(rejected, "Original generation invalidation bug must fail");
  return {assertions, originalBugReproduced: rejected};
}
module.exports = {run};
if (require.main === module)console.log(run());
