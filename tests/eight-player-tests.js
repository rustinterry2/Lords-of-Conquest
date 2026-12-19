/* Node: node tests/eight-player-tests.js */
"use strict";
const LOC = require("../generator.js"), G = require("../game.js"), E = require("../economy.js"), C = require("../conquest.js"), P = require("../ai-player.js"), Panel = require("../pixel-panel.js"), PG = require("../postgame.js"), MapRender = require("../map-render.js");
function run() {
  let checks = 0, games = 0, decisions = 0, finished = 0, eliminations = 0, maxHistory = 0, example;
  const check = (x, m) => {
    checks++;
    if (!x)throw Error(m)
  }, eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (let h = 1; h<=8; h++)for (let c = 0; c<=8; c++) {
    let valid = h + c>=2 && h + c<=8, ok = true;
    try {
      G.rules({humans: h, computers: c})
    } catch (e) {
      ok = false
    }
    check(ok === valid, "setup limits " + h + "/" + c)
  }
  for (let n = 5; n<=8; n++)for (let count of [20, 30, 40, 50])for (let startingTerritories of ["random", "selected"]) {
    let i = games, complexity = ["beginner", "intermediate", "advanced", "expert"][Math.floor(i / 2) % 4], difficulty = [1, 5, 9][i % 3], humans = i % 4 === 0 ? n: 1 + i % (n - 1);
    const map = LOC.generate({count, seed: "eight-player-" + i, abundance: ["low", "medium", "high"][i % 3], islands: ["none", "some", "lots"][i % 3]});
    let g = G.create(map, {
      humans,
      computers: n - humans,
      complexity,
      difficulty,
      startingTerritories,
      cities: i % 2 ? 3: "all",
      chance: ["low", "medium", "high"][i % 3]
    });
    check(g.players.length === n && new Set(g.players.map(p => p.color)).size === n, "player colors");
    check(g.players.every(p => p.color === MapRender.colors[p.id] && p.human === (p.id<humans)), "player identity");
    while (g.phase === "draft") {
      let a = P.choose(g);
      check(G.legal(g, a), "draft legal");
      G.move(g, a);
      decisions++
    }
    const counts = G.counts(g);
    check(Math.max(...counts) - Math.min(...counts)<=1 && Math.min(...counts)>=2, "balanced land");
    if (startingTerritories === "random")for (let r of ["gold", "pasture", "iron", "coal", "timber", null]) {
      let cs = g.players.map(p => g.territories.filter(t => t.owner === p.id && t.resource === r).length);
      check(Math.max(...cs) - Math.min(...cs)<=1, "balanced resources")
    }
    while (g.phase === "stockpile") {
      let a = P.choose(g);
      check(G.legal(g, a), "stockpile legal");
      G.move(g, a);
      decisions++
    }
    maxHistory = Math.max(maxHistory, g.history.length);
    check(g.history.length === count + n, "history count");
    check(eq(g, G.restore(JSON.parse(JSON.stringify(g)))), "setup replay");
    E.init(g);
    let guard = 0;
    for (let year = 1; year<=12 && g.phase !== "victory"; year++) {
      while (g.phase === "development") {
        let a = P.choose(g);
        if (a)E.build(g, a.id, a.item, a.payment, a.sea); else E.end(g);
        decisions++;
        check(++guard<25000, "development loop")
      }
      while (g.phase === "production") {
        E.harvest(g);
        decisions++
      }
      check(eq(Panel.turnRoster(g, E, C).map(p => p.id), E.yearlyOrder(g)), "production order");
      C.beginShipment(g);
      check(eq(Panel.turnRoster(g, E, C).map(p => p.id), g.shipment.order), "shipment order");
      while (g.phase === "shipment") {
        C.ship(g, P.choose(g));
        decisions++;
        check(++guard<25000, "shipment loop")
      }
      check(eq(Panel.turnRoster(g, E, C).map(p => p.id), C.order(g)), "conquest order");
      while (g.phase === "conquest") {
        let a = P.choose(g);
        if (a.type === "attack")C.attack(g, a.id, a.horse, a.weapon, a.boat ?? null, a.sea ?? null, a.catapult ?? null); else if (a.type === "relocate")C.relocate(g, a.id); else C.pass(g);
        decisions++;
        check(++guard<25000, "attack loop")
      }
      check(g.territories.every(t => Number.isInteger(t.owner) && t.owner>=0 && t.owner<n), "valid ownership");
      check(g.players.every(p => Object.values(p.resources).every(v => v>=0)), "nonnegative resources");
      check(g.economy.snapshots.at( - 1).values.length === n, "snapshot players");
      if (g.phase === "yearend" && year<12)C.next(g);
    }
    if (g.phase === "victory")finished++;
    eliminations += G.counts(g).filter(v => !v).length;
    check(eq(g, C.restore(JSON.parse(JSON.stringify(g)))), "campaign replay");
    if (n === 8) {
      if (g.phase !== "victory")C.abandon(g);
      example = g
    }
    games++
  }
  check(maxHistory === 58, "50 territory eight-player replay tested");
  const g = example, report = PG.summarize(g), state = {page: 1, filters: {}}, texts = [], rects = [], old = globalThis.PixelPanel;
  globalThis.PixelPanel = {text(ctx, s, x, y, color, scale, center, max) {
    texts.push({s: String(s), x, y, color, scale, center, max})
  }};
  const ctx = {
    fillRect(x, y, w, h) {
      rects.push({x, y, w, h, color: this.fillStyle})
    },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    save() {},
    restore() {},
    translate() {},
    rotate() {}
  };
  try {
    PG.render(ctx, g, state, null, report);
    for (let p of g.players)check(texts.some(t => t.s === p.name && t.y>=65 && t.y + 7<194), "standings visible " + p.name);
    for (let page of [2, 3]) {
      state.page = page;
      let metric = page === 2 ? "attacks": "gold", ranked = [g.players[0], ...g.players.slice(1).sort((a, b) => report.totals[b.id][metric] - report.totals[a.id][metric] || a.id - b.id)];
      for (let j = 0; j<2; j++) {
        check(PG.selectFilter(state, "filter:group:" + j, g.players), "group switch");
        texts.length = 0;
        let a = PG.render(ctx, g, state, null, report);
        check(eq(texts.filter(t => t.y === 48).map(t => t.s), ranked.slice(j * 4, j * 4 + 4).map(p => p.name)), "record ranked player group");
        check(a.some(x => x.action === "filter:group:" + j && x.selected), "group selected")
      }
    }
    for (let page of [4, 5, 6]) {
      state.page = page;
      texts.length = 0;
      PG.render(ctx, g, state, null, report);
      for (let p of g.players)check(texts.some(t => t.s === p.name && t.y>=175 && t.y + 7<194), "legend fits")
    }
    state.page = 7;
    for (let key of ["all", ...g.players.map(p => "player:" + p.id)]) {
      check(PG.selectFilter(state, "filter:" + key, g.players), "calibration select");
      texts.length = 0;
      let a = PG.render(ctx, g, state, null, report), tabs = a.filter(x => x.action.startsWith("filter:"));
      check(tabs.length === 9 && tabs.every(x => x.x>=0 && x.x + x.w<=304 && x.y + x.h<=46), "calibration tabs fit");
      check(tabs.filter(x => x.selected).length === 1 && tabs.some(x => x.action === "filter:" + key && x.selected), "calibration selected")
    }
    check(report.calibrationByPlayer.length === 8, "calibration all seats");
  } finally {
    if (old === undefined)delete globalThis.PixelPanel; else globalThis.PixelPanel = old
  }
  rects.length = 0;
  Panel.base(ctx, "TEST", g.players, g.players[7]);
  let marks = rects.filter(r => r.x === 5 && r.w === 8 && g.players.some(p => p.color === r.color));
  check(eq(marks.map(r => r.color), g.players.map(p => p.color)), "eight roster ovals ordered");
  check(marks.every((r, i) => r.y + r.h<=41 && (!i || marks[i - 1].y + marks[i - 1].h<=r.y)), "roster fits");
  return {checks, games, decisions, finished, eliminations, maxHistory}
}
module.exports = {run};
if (require.main === module)console.log(run());
