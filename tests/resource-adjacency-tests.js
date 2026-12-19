/* Node: node tests/resource-adjacency-tests.js */
"use strict";
const LOC = require("../generator.js"), Game = require("../game.js");
function run() {
  let checks = 0, maps = 0, beginnerShort = 0, minRatio = 1, shortByAbundance = {}, totalRequested = 0, totalAssigned = 0;
  const check = (ok, msg) => {
    checks++;
    if (!ok)throw Error(msg)
  }, equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function verify(m, palette, target, exact) {
    const ts = m.territories, used = ts.filter(t => t.resource);
    check(used.every(t => palette.includes(t.resource)), "Invalid palette");
    check(new Set(used.map(t => t.resource)).size === palette.length, "Resource diversity");
    const counts = palette.map(k => used.filter(t => t.resource === k).length);
    check(Math.max(...counts) - Math.min(...counts)<=1, "Resource totals differ by more than one: " + counts);
    if (ts.length === 50 && m.settings.abundance === "low" && palette.length === 5)check(counts.every(n => n === 4), "50-low must contain exactly four of each");
    for (let t of used)for (let j of t.neighbors)check(ts[j].resource !== t.resource, "Shared resource on border " + t.id + "/" + j);
    check(exact ? used.length === target: used.length<=target, "Resource abundance");
    check(m.resourceLayout === LOC.RESOURCE_LAYOUT, "Missing layout marker");
    check(equal(m, LOC.validate(JSON.parse(JSON.stringify(m)))), "Validation round trip");
    return used.length
  }
  const palette = ["gold", "pasture", "iron", "coal", "timber"];
  for (let count of [20, 30, 40, 50])for (let abundance of ["low", "medium", "high"])for (let islands of ["none", "some", "lots"])for (let water of ["small", "medium", "large"]) {
    let opts = {count, abundance, islands, water, boundary: maps % 2 === 0, shape: maps % 2 ? "regular": "irregular", seed: "resource-adjacency-" + maps};
    let m = LOC.generate(opts), target = Math.round(count * {low: .4, medium: .6, high: .8}[abundance]);
    verify(m, palette, target, true);
    check(equal(m, LOC.generate(opts)), "Generation determinism");
    let grid = m.grid.slice(), before = m.territories.map(t => t.neighbors);
    LOC.distribute(m, abundance, "redistribution-" + maps);
    verify(m, palette, target, true);
    check(equal(grid, m.grid) && equal(before, m.territories.map(t => t.neighbors)), "Redistribution changed geography");
    let beginner = Game.prepare(m, {complexity: "beginner"}), actual = verify(beginner, ["gold", "pasture"], target, false);
    totalRequested += target;
    totalAssigned += actual;
    minRatio = Math.min(minRatio, actual / target);
    if (actual<target) {
      beginnerShort++;
      shortByAbundance[abundance] = (shortByAbundance[abundance] || 0) + 1
    }
    check(equal(beginner, Game.prepare(beginner, {complexity: "beginner"})), "Beginner preparation not idempotent");
    let g = Game.create(beginner, {complexity: "beginner", startingTerritories: "random"});
    check(equal(g.map, beginner), "Game changed displayed resources");
    check(equal(g, Game.restore(JSON.parse(JSON.stringify(g)))), "Replay changed layout");
    maps++;
  }
  // An old conflicting layout is not reallocated on replay.
  let legacy = LOC.generate({seed: "legacy-layout", count: 20});
  delete legacy.resourceLayout;
  let t = legacy.territories.find(t => t.neighbors.length);
  t.resource = "gold";
  legacy.territories[t.neighbors[0]].resource = "gold";
  let g = Game.create(legacy, {complexity: "expert", startingTerritories: "random"});
  check(g.map.territories[t.id].resource === "gold" && g.map.territories[t.neighbors[0]].resource === "gold", "Legacy resources changed");
  check(equal(g, Game.restore(JSON.parse(JSON.stringify(g)))), "Legacy replay mismatch");
  let invalid = JSON.parse(JSON.stringify(legacy));
  invalid.resourceLayout = LOC.RESOURCE_LAYOUT;
  let rejected = false;
  try {
    LOC.validate(invalid)
  } catch (e) {
    rejected = /adjacency/.test(String(e))
  }
  check(rejected, "Invalid new layout accepted");
  // Preserve v1 layouts that predate the balancing rule, including beginner saves.
  for (const complexity of ["expert", "beginner"]) {
    let m = Game.prepare(LOC.generate({seed: "v1-" + complexity, count: 50, abundance: "low"}), {complexity});
    m.resourceLayout = "nonadjacent-v1";
    let g = Game.create(m, {complexity, startingTerritories: "random"});
    check(equal(g.map, m), "V1 map changed on game creation");
    check(equal(g, Game.restore(JSON.parse(JSON.stringify(g)))), "V1 replay changed");
  }
  return {maps, checks, beginnerShort, shortByAbundance, minRatio, totalRequested, totalAssigned}
}
module.exports = {run};
if (require.main === module)console.log(run());
