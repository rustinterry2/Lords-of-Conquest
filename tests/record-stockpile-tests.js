/* Node: node tests/record-stockpile-tests.js — ranking, grouped columns, and stockpile navigation. */
"use strict";
const assert = require("node:assert/strict"), Postgame = require("../postgame.js"), {makeHarness} = require("./endgame-dialog-tests.js");
const names = ["Blue", "Red", "Yellow", "Green", "Purple", "Orange", "White", "Brown"];
function records() {
  let cases = 0;
  const attacks = [0, 3, 9, 5, 9, 1, 12, 4], gold = [1, 70, 1, 0, 50, 100, 12, 85];
  const attackOrder = [0, 6, 2, 4, 3, 7, 1, 5], goldOrder = [0, 5, 7, 1, 4, 6, 2, 3];
  let drawn = [];
  const ctx = {fillRect() {}};
  global.PixelPanel = {text: (ctx, s, x, y, color) => drawn.push({s, x, y, color})};
  try {
    for (let count = 2; count<=8; count++) {
      let players = names.slice(0, count).map((name, id) => ({id, name, color: "player" + id, resources: {gold: 999 - id}}));
      let events = players.flatMap(p => [{type: "harvest", player: p.id, income: {gold: gold[p.id], iron: 999 - p.id}}, {type: "harvest", player: p.id, income: {gold: 0}}, ...Array.from({length: attacks[p.id]}, () => ({type: "attack", player: p.id, defender: (p.id + 1) % count, win: true, prob: 1}))]);
      let g = {players, territories: [], economy: {events}, phase: "abandoned", year: 8, abandonedBy: 0}, report = Postgame.summarize(g);
      const before = JSON.stringify(players);
      for (let [page, order, metric] of [[2, attackOrder, attacks], [3, goldOrder, gold]]) {
        let expected = order.filter(id => id<count), state = {page, filters: {}};
        for (let group = 0; group<(count>4 ? 2: 1); group++) {
          if (group)assert(Postgame.selectFilter(state, "filter:group:1", players));
          drawn = [];
          let controls = Postgame.render(ctx, g, state, null, report);
          let ids = expected.slice(group * 4, group * 4 + 4), head = drawn.filter(t => t.y === 48).sort((a, b) => a.x - b.x), vals = drawn.filter(t => t.y === 61 && t.color.startsWith("player")).sort((a, b) => a.x - b.x);
          assert.deepEqual(head.map(t => t.s), ids.map(id => names[id]));
          assert.deepEqual(vals.map(t => t.s), ids.map(id => String(metric[id])));
          if (count>4)assert.equal(controls.find(t => t.action === "filter:group:" + group).selected, true);
          cases++
        }
      }
      assert.equal(JSON.stringify(players), before, "record ordering must not mutate game.players");
    }
  } finally {
    delete global.PixelPanel
  }
  return cases
}
function stockpiles() {
  const h = makeHarness([2, 123]), {evalUI, control, click, elements} = h;
  const status = () => elements.get("controlStatus").textContent;
  const see = name => assert(status().includes(name + " STOCKPILE "), status());
  const cycle = order => {
    for (let name of order) {
      see(name);
      control("NEXT PLAYER")
    }
    see(order[0])
  };
  evalUI('setupState.humans=1;setupState.computers=7;setupState.startingTerritories="selected";show("setup")');
  click("preview");
  control("PROCEED");
  control("INFO");
  control("STOCKPILES");
  assert.equal(evalUI("game.phase"), "draft");
  assert.equal(evalUI("game.territories.every(t=>t.owner===-1)"), true);
  cycle(names);
  // The engine may retain historical stockpile data for eliminated players:
  // only territory ownership decides who is eligible after the draft.
  evalUI('game.phase="development";game.activePlayer=0;game.territories.forEach((t,i)=>t.owner=[0,2,4,6][i%4]);game.players.forEach(p=>{p.stockpile=p.id;p.resources.gold=p.id*10});Economy.init(game);render()');
  control("INFO");
  control("STOCKPILES");
  cycle(["Blue", "Yellow", "Purple", "White"]);
  control("BACK");
  control("FORCE COUNT");
  assert(status().includes("SELECT A TERRITORY"));
  evalUI("select(0)");
  assert(status().includes("Blue DEFENSE = "));
  assert(!status().includes("Red ATTACK"), "Only adjacent opponents should appear in Force Count");
  control("BACK");
  control("STOCKPILES");
  evalUI('game.territories.forEach(t=>t.owner=0);render()');
  see("Blue");
  assert(!elements.get("controlHits").children.some(b => b.getAttribute("aria-label") === "NEXT PLAYER"));
  control("BACK");
  assert(status().includes("SCOUTING REPORT"));
  control("EXIT");
  assert(status().includes("DEVELOPMENT"));
  // A defensive empty-list case never indexes an absent player.
  evalUI('game.phase="stockpile";game.territories.forEach(t=>t.owner=-1);render()');
  control("INFO");
  control("STOCKPILES");
  assert(status().includes("NO ACTIVE PLAYERS"));
  control("BACK");
  assert(status().includes("SCOUTING REPORT"));
  return "draft, active-only wraparound, single survivor, empty list, and territory-based Force Count"
}
function run() {
  return {recordPages: records(), stockpiles: stockpiles()}
}
module.exports = {run};
if (require.main === module)console.log(run());
