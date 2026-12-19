/* Node: node tests/setup-default-tests.js — verify the screenshot settings on launch and in the actual game. */
"use strict";
const assert = require("node:assert/strict"), {makeHarness} = require("./endgame-dialog-tests.js");
function run() {
  const {html, evalUI, elements, click, control} = makeHarness();
  const expected = {
    humans: 1,
    computers: 7,
    complexity: "expert",
    difficulty: 9,
    chance: "high",
    cities: "all",
    count: 50,
    startingTerritories: "selected",
    water: "small",
    islands: "none",
    boundary: false,
    shape: "irregular",
    abundance: "high",
    speed: "very fast"
  };
  const visible = {
    humans: "1",
    computers: "7",
    complexity: "Expert",
    difficulty: "9",
    chance: "High",
    cities: "All",
    count: "50",
    startingTerritories: "Selected",
    water: "Small",
    islands: "None",
    boundary: "No",
    shape: "Irregular",
    abundance: "High",
    speed: "Very Fast"
  };
  evalUI('show("setup")');
  assert.deepEqual(JSON.parse(evalUI("JSON.stringify(setupState)")), expected);
  for (const [id, value] of Object.entries(visible)) {
    const element = elements.get(id);
    assert.equal(element.querySelector("strong").textContent.toLowerCase(), value.toLowerCase());
    assert(element.getAttribute("aria-label").toLowerCase().includes(value.toLowerCase() + ". tap to cycle."));
    assert(html.includes('id="' + id + '"><span>') && new RegExp('id="' + id + '"><span>[^<]+</span> <strong>' + value + '</strong>').test(html));
  }
  click("preview");
  const rules = JSON.parse(evalUI("JSON.stringify(previewRules)")), map = JSON.parse(evalUI("JSON.stringify(previewMap.settings)"));
  for (const key of ["humans", "computers", "complexity", "difficulty", "chance", "cities", "startingTerritories", "speed"])assert.equal(rules[key], expected[key]);
  for (const key of ["count", "water", "islands", "boundary", "shape", "abundance"])assert.equal(map[key], expected[key]);
  control("PROCEED");
  assert.equal(evalUI("game.players.length"), 8);
  assert.equal(evalUI("game.players.filter(p=>p.human).length"), 1);
  assert.equal(evalUI("game.territories.length"), 50);
  assert.equal(evalUI("game.phase"), "draft");
  assert(evalUI("game.territories.every(t=>t.owner===-1)"));
  assert.equal(evalUI("moveDelay(1000)"), 100);
  // Defaults are starting settings, not locked settings.
  evalUI("returnSetup(true)");
  click("humans");
  assert.equal(evalUI("setupState.humans"), 2);
  assert.equal(evalUI("setupState.computers"), 6);
  click("difficulty");
  assert.equal(evalUI("setupState.difficulty"), 1);
  click("cities");
  assert.equal(evalUI("setupState.cities"), 3);
  click("startingTerritories");
  assert.equal(evalUI("setupState.startingTerritories"), "random");
  click("speed");
  assert.equal(evalUI("setupState.speed"), "slow");
  return "PASS: all 14 screenshot defaults, visible values, eight-player selected draft, very-fast delay, and adjustable options"
}
module.exports = {run};
if (require.main === module)console.log(run());
