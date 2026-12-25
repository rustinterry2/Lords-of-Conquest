/* Node: node tests/map-history-tests.js — replay, stored snapshots, map rendering, and endgame controls. */
"use strict";
const assert = require("node:assert/strict"), LOC = require("../generator.js"), Game = require("../game.js"), Economy = require("../economy.js"), Conquest = require("../conquest.js"), {makeHarness} = require("./endgame-dialog-tests.js");
const pack = g => ({
  territories: g.territories.map(t => ({owner: t.owner, city: !!t.city, horse: !!t.horse, weapon: !!t.weapon, catapult: !!t.catapult, boats: t.boats.slice()})),
  players: g.players.map(p => ({stockpile: p.stockpile, resources: {...p.resources}}))
});
function campaign(victory) {
  const map = LOC.generate({
    count: 30,
    water: "small",
    islands: "none",
    shape: "regular",
    boundary: false,
    abundance: "high",
    seed: victory ? "history-win": "history-quit"
  });
  const g = Game.create(map, {
    humans: 1,
    computers: 2,
    startingTerritories: "random",
    complexity: "expert",
    difficulty: 5,
    chance: "high",
    cities: victory ? 3: "all",
    speed: "medium"
  });
  while (g.phase === "stockpile")Game.move(g, Game.choose(g));
  const observed = new Map([[0, pack(g)]]);
  for (let i = 0; i<200 && !["victory", "abandoned"].includes(g.phase); i++) {
    if (!victory && g.year === 4 && g.phase === "development") {
      Conquest.abandon(g);
      break
    }
    if (g.phase === "production")Economy.harvest(g);
    else if (g.phase === "development") {
      if (g.activePlayer === 0) {
        const item = victory && g.year>=3 ? "city": "weapon";
        for (const t of g.territories)if (Economy.legalBuild(g, t.id, item, "materials")) {
          Economy.build(g, t.id, item, "materials");
          break
        } else if (Economy.legalBuild(g, t.id, item, "gold")) {
          Economy.build(g, t.id, item, "gold");
          break
        }
      }
      Economy.end(g)
    } else if (g.phase === "interlude")Conquest.beginShipment(g);
    else if (g.phase === "shipment") {
      const opts = Conquest.shipments(g), choice = opts.find(a => a.kind === "horse") || opts.find(a => a.kind === "stockpile") || opts[0];
      Conquest.ship(g, choice)
    } else if (g.phase === "conquest") {
      let a = g.activePlayer === 0 && g.year === 1 && !g.combat.used && g.territories.flatMap(t => Conquest.plans(g, t.id)).filter(a => a.prob>.6).sort((a, b) => b.prob - a.prob)[0];
      if (a)Conquest.attack(g, a.id, a.horse, a.weapon, a.boat ?? null, a.sea ?? null, a.catapult ?? null); else Conquest.pass(g)
    } else if (g.phase === "yearend") {
      observed.set(g.year, pack(g));
      Conquest.next(g)
    } else throw Error(g.phase)
  }
  assert.equal(g.phase, victory ? "victory": "abandoned");
  assert(g.year>=4);
  observed.set(g.year, pack(g));
  for (const [year, state] of observed)assert.deepEqual(g.economy.snapshots.find(s => s.year === year).mapState, state);
  assert.deepEqual(Conquest.restore(g).economy.snapshots, g.economy.snapshots);
  const first = g.economy.snapshots.find(s => s.year === 1), view = Economy.mapView(g, first);
  assert.equal(view.year, 1);
  assert.deepEqual(pack(view), observed.get(1));
  assert.notDeepEqual(pack(view), pack(g));
  // Changing the reconstructed view cannot change saved unit or stockpile values.
  view.players[0].resources.gold = - 1;
  view.territories[0].boats.push(999);
  assert.deepEqual(first.mapState, observed.get(1));
  return {g, observed}
}
function uiTest(g, observed, legacy = false) {
  const {evalUI, control, elements} = makeHarness([2, 123]);
  const input = JSON.parse(JSON.stringify(g));
  if (legacy)for (const s of input.economy.snapshots)delete s.mapState;
  evalUI(`game=${JSON.stringify(input)};show("board");
  let shownMap,shownRows,shownStats,shownTitle;
  const drawIcons=RetroIcons.draw,drawPanel=PixelPanel.render;
  RetroIcons.draw=(ctx,grid,w,h,s,territories,players,multiplier,colors,flash)=>{
   shownMap={territories:territories.map(t=>({owner:t.owner,city:!!t.city,horse:!!t.horse,weapon:!!t.weapon,catapult:!!t.catapult,boats:t.boats.slice()})),players:players.map(p=>({stockpile:p.stockpile,resources:{...p.resources}}))};
   return drawIcons(ctx,grid,w,h,s,territories,players,multiplier,colors,flash)
  };
  PixelPanel.render=(ctx,hit,title,players,active,rows,stats,delay)=>{
   shownTitle=title;shownRows=rows.map(row=>row.map(c=>typeof c==="string"?c:c.label));shownStats=stats;
   return drawPanel(ctx,hit,title,players,active,rows,stats,delay)
  };render();`);
  const parsed = expr => JSON.parse(evalUI("JSON.stringify(" + expr + ")"));
  const finalBefore = evalUI("JSON.stringify(game)");
  const assertYear = (year, final = false) => {
    assert.deepEqual(parsed("shownMap"), observed.get(year));
    const rows = parsed("shownRows");
    assert.deepEqual(rows[0], ["GAME STATS", "NEW GAME", "INFO"]);
    assert.deepEqual(rows[1], []);
    assert.deepEqual(rows[2], ["|<", "<", ">", ">|"]);
    assert.equal(evalUI("shownTitle"), (g.phase === "victory" ? g.players[g.combat.winner].name.toUpperCase() + " VICTORIOUS": "DEFEAT") + " - YEAR " + year);
    const buttons = elements.get("controlHits").children;
    const y = label => parseFloat(buttons.find(b => b.getAttribute("aria-label") === label).style.top);
    assert.equal(y("GAME STATS"), 100 * 11 / 44);
    const arrows = buttons.filter(b => ["FIRST YEAR", "PREVIOUS YEAR", "NEXT YEAR", "LAST YEAR"].includes(b.getAttribute("aria-label")));
    assert(arrows.every(b => parseFloat(b.style.top) === 100 * 33 / 44));
    assert.equal(evalUI("JSON.stringify(game)"), finalBefore)
  };
  const has = label => elements.get("controlHits").children.some(b => b.getAttribute("aria-label") === label);
  const openMap = () => {
    evalUI('while(postState.page<Postgame.LAST_PAGE)postAction("next")');
    const hit = elements.get("postHits").children.find(b => b.getAttribute("aria-label") === "VIEW FINAL MAP");
    assert(hit);
    hit.onclick({detail: 0})
  };
  openMap();
  assertYear(g.year, true);
  assert(has("FIRST YEAR"));
  assert(has("PREVIOUS YEAR"));
  assert(!has("NEXT YEAR"));
  assert(!has("LAST YEAR"));
  control("FIRST YEAR");
  assertYear(0);
  assert(!has("FIRST YEAR"));
  assert(!has("PREVIOUS YEAR"));
  assert(has("LAST YEAR"));
  control("LAST YEAR");
  assertYear(g.year, true);
  for (let y = g.year - 1; y>=0; y--) {
    control("PREVIOUS YEAR");
    assertYear(y)
  }
  assert(!has("FIRST YEAR"));
  assert(!has("PREVIOUS YEAR"));
  assert(has("NEXT YEAR"));
  assert(has("LAST YEAR"));
  // Inspect historical information, not final stockpiles/territory ownership.
  control("INFO");
  control("STOCKPILES");
  assert.equal(evalUI("shownTitle"), "STOCKPILES - YEAR 0");
  assert.equal(parsed("shownStats").values.find(([k]) => k === "gold")[1], observed.get(0).players[0].resources.gold);
  control("BACK");
  control("FORCE COUNT");
  assert.equal(evalUI("shownTitle"), "FORCE COUNT - YEAR 0");
  evalUI("select(0)");
  const historical = Economy.mapView(g, g.economy.snapshots.find(s => s.year === 0));
  const strengths = Conquest.forceCount(historical, 0);
  assert.equal(parsed("shownRows")[0][0], historical.players[strengths.defender].name + " DEFENSE = " + strengths.defense);
  for (const a of strengths.attackers) assert(elements.get("controlStatus").textContent.includes(historical.players[a.player].name + " ATTACK = " + a.attack));
  assert.equal(evalUI("JSON.stringify(game)"), finalBefore);
  control("BACK");
  control("TERRITORY INFO");
  evalUI("select(0)");
  assert.equal(evalUI("shownTitle"), "TERRITORY INFO - YEAR 0");
  assert(parsed("shownRows")[0][0].includes(g.players[observed.get(0).territories[0].owner].name));
  control("EXIT");
  assertYear(0);
  for (let y = 1; y<=g.year; y++) {
    control("NEXT YEAR");
    assertYear(y, y === g.year)
  }
  control("PREVIOUS YEAR");
  control("LAST YEAR");
  assertYear(g.year, true);
  // Game Stats always opens final statistics and reopening the map resets to final.
  control("PREVIOUS YEAR");
  control("GAME STATS");
  assert.equal(evalUI("postState.page"), 1);
  assert.deepEqual(parsed("shownMap"), observed.get(g.year));
  assert.equal(evalUI("JSON.stringify(game)"), finalBefore);
  openMap();
  assertYear(g.year, true);
  control("NEW GAME");
  assert.equal(evalUI("reviewIndex"), - 1);
  assert.equal(evalUI("reviewFrames.length"), 0);
  assert.equal(evalUI("game"), null);
}
function testExit(g) {
  const assertSetup = h => {
    assert.equal(h.evalUI("screen"), "setup");
    assert.equal(h.evalUI("game"), null);
    assert.equal(h.evalUI("postState"), null);
    assert.equal(h.evalUI("reviewFrames.length"), 0);
    assert.equal(h.elements.get("endgameExit").hidden, true);
    assert.equal(h.elements.get("board").hidden, true);
    assert.equal(h.elements.get("setup").hidden, false);
    assert.equal(h.timers.size, 0)
  };
  function open() {
    const h = makeHarness();
    assert.equal(h.elements.get("endgameExit").hidden, true);
    assert.match(h.html, /id="endgameExit"[^>]+aria-label="Exit to Game Options"[^>]+hidden>X<\/button>/);
    h.evalUI(`game=${JSON.stringify(g)};show("board");render()`);
    return h
  }
  // Click the same top-right X from every stats page, including the animated
  // victory/defeat opening and the last page, without advancing a page.
  for (let page = 0; page<=8; page++) {
    let h = open();
    h.evalUI(`while(postState.page<${page})postAction("next")`);
    assert.equal(h.evalUI("postState.page"), page);
    assert.equal(h.elements.get("endgameExit").hidden, false);
    h.click("endgameExit");
    assertSetup(h)
  }
  // View Final Map and its historical years use the same exit affordance.
  let h = open();
  h.evalUI('while(postState.page<Postgame.LAST_PAGE)postAction("next");postAction("map")');
  assert.equal(h.elements.get("endgameExit").hidden, false);
  h.click("endgameExit");
  assertSetup(h);
  h = open();
  h.evalUI('while(postState.page<Postgame.LAST_PAGE)postAction("next");postAction("map")');
  h.control("FIRST YEAR");
  assert.equal(h.elements.get("endgameExit").hidden, false);
  h.control("INFO");
  h.control("LOG");
  assert.equal(h.elements.get("endgameExit").hidden, true);
  h.click("logClose");
  assert.equal(h.elements.get("endgameExit").hidden, false);
  h.click("endgameExit");
  assertSetup(h);
  // The elimination sequence is also an endgame screen for that player.
  h = makeHarness();
  h.evalUI(`game=${JSON.stringify(g)};game.phase="development";game.activePlayer=1;game.territories.forEach(t=>{if(t.owner===0)t.owner=1});show("board");render()`);
  assert.equal(h.evalUI("postState.eliminated.includes(0)"), true);
  assert.equal(h.elements.get("endgameExit").hidden, false);
  h.click("endgameExit");
  assertSetup(h)
}
function firstYearReview(startingTerritories, harvest) {
  const map = LOC.generate({count: 30, water: "small", islands: "none",
    shape: "regular", boundary: false, abundance: "high", seed: "first-year-review-" + startingTerritories});
  const g = Game.create(map, {humans: 1, computers: 2, startingTerritories,
    complexity: "expert", difficulty: 5, chance: "high", cities: "all", speed: "medium"});
  while (g.phase === "draft" || g.phase === "stockpile")Game.move(g, Game.choose(g));
  const starting = pack(g);
  if (harvest)Economy.harvest(g);
  Conquest.abandon(g);
  const h = makeHarness();
  h.evalUI(`game=${JSON.stringify(g)};show("board");render();
    while(postState.page<Postgame.LAST_PAGE)postAction("next");postAction("map")`);
  const finalBefore = h.evalUI("JSON.stringify(game)");
  assert.deepEqual(JSON.parse(h.evalUI("JSON.stringify(reviewFrames.map(s=>s.year))")), [0, 1]);
  assert.equal(h.evalUI("mapGame().year"), 1);
  h.control("FIRST YEAR");
  assert.equal(h.evalUI("mapGame().year"), 0);
  assert.deepEqual(JSON.parse(h.evalUI("JSON.stringify(reviewFrames[reviewIndex].mapState)")), starting);
  assert(h.elements.get("controlStatus").textContent.includes("DEFEAT - YEAR 0"));
  h.control("NEXT YEAR");
  assert.equal(h.evalUI("mapGame().year"), 1);
  assert.equal(h.evalUI("JSON.stringify(game)"), finalBefore);
}
function run() {
  for (const victory of [false, true]) {
    const {g, observed} = campaign(victory);
    uiTest(g, observed);
    uiTest(g, observed, true);
    testExit(g)
  }
  for (const startingTerritories of ["selected", "random"])for (const harvest of [false, true])firstYearReview(startingTerritories, harvest);
  // A quit before the draft is complete has no starting map; both directions are disabled.
  const {evalUI, control, elements} = makeHarness([2, 123]);
  evalUI('show("setup")');
  elements.get("preview").onclick({detail: 0});
  control("PROCEED");
  assert.equal(elements.get("endgameExit").hidden, true);
  control("INFO");
  control("END GAME");
  assert.equal(elements.get("endgameExit").hidden, true);
  elements.get("confirmEndGame").onclick({detail: 0});
  evalUI('while(postState.page<Postgame.LAST_PAGE)postAction("next");postAction("map")');
  assert.equal(evalUI("reviewFrames.length"), 1);
  assert(!elements.get("controlHits").children.some(b => ["FIRST YEAR", "PREVIOUS YEAR", "NEXT YEAR", "LAST YEAR"].includes(b.getAttribute("aria-label"))));
  const Panel = require("../pixel-panel.js"), pixels = [];
  Panel.text({fillRect: (x, y) => pixels.push([x, y])}, "|", 0, 0);
  assert.deepEqual(pixels, Array.from({length: 7}, (_, i) => [2, i]));
  return "PASS: four navigation symbols and hit targets, first/last jumps, year-by-year navigation, exact snapshots, historical info, immutable final stats, Year 0 starting map and first-year exits, and X returning to Game Options from all endgame pages and map years"
}
module.exports = {run};
if (require.main === module)console.log(run());
