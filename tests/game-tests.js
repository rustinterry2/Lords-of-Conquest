const assert = require("node:assert/strict"), LOC = require("../generator.js"), G = require("../game.js");
let games = 0, moves = 0;
for (let i = 0; i<180; i++) {
  let humans = 1 + i % 3, computers = Math.min(1 + Math.floor(i / 3) % 3, 4 - humans);
  if (i % 7 === 0) {
    humans = 2 + i % 3;
    computers = 0
  }
  if (i % 3 === 0) {
    humans = 1;
    computers = 1
  }
  let m = LOC.generate({count: 20 + i % 29, seed: "draft-test-" + i, islands: ["none", "some", "lots"][i % 3]}), g = G.create(m, {humans, computers, difficulty: 1 + i % 9, complexity: ["beginner", "intermediate", "advanced", "expert"][i % 4]});
  if (g.rules.complexity === "beginner")assert(g.territories.every(t => !t.resource || ["gold", "pasture"].includes(t.resource)));
  assert(!G.legal(g, - 1));
  while (g.phase !== "production") {
    let id = G.choose(g), old = g.history.length;
    G.move(g, id);
    assert.equal(g.history.length, old + 1);
    if (g.phase === "draft")assert(!G.legal(g, id));
    if (old % 7 === 0)assert.deepEqual(g, G.restore(JSON.parse(JSON.stringify(g))));
    moves++
  }
  assert.deepEqual(G.counts(g), g.quotas);
  assert(g.players.every(p => g.territories[p.stockpile].owner === p.id));
  assert.deepEqual(g, G.restore(JSON.parse(JSON.stringify(g))));
  games++
}
for (let difficulty = 1; difficulty<=9; difficulty++) {
  let g = G.create(LOC.generate({count: 32, seed: "handicap"}), {difficulty});
  let [first, attack, extra] = G.handicaps[difficulty - 1];
  assert.equal(g.activePlayer, first);
  assert.equal(g.firstAttackPlayer, attack);
  assert.equal(g.quotas[0] - g.quotas[1], extra)
}
console.log(games + " draft setups; " + moves + " selections; 9 difficulty levels passed.");

let randomDeals = 0;
for (let count of [20, 30, 40, 50])for (let n of [2, 3, 4])for (let difficulty = 1; difficulty<=9; difficulty++)for (let complexity of ["beginner", "intermediate", "advanced", "expert"]) {
  let m = LOC.generate({
    count,
    seed: "balanced-" + count + "-" + n + "-" + difficulty + "-" + complexity,
    abundance: ["low", "medium", "high"][difficulty % 3],
    islands: ["none", "some", "lots"][difficulty % 3]
  });
  let options = {humans: 1, computers: n - 1, complexity, difficulty, startingTerritories: "random"}, g = G.create(m, options);
  assert.equal(g.phase, "stockpile");
  assert.equal(g.history.length, count);
  assert(g.territories.every(t => t.owner>=0 && t.owner<n));
  assert(g.players.every(p => p.stockpile === null));
  let totals = G.counts(g);
  assert(Math.max(...totals) - Math.min(...totals)<=1);
  assert.deepEqual(totals, g.quotas);
  for (let resource of ["gold", "iron", "coal", "timber", "pasture", null]) {
    let counts = g.players.map(p => g.territories.filter(t => t.owner === p.id && t.resource === resource).length);
    assert(Math.max(...counts) - Math.min(...counts)<=1);
  }
  assert.deepEqual(g, G.create(m, options));
  assert.deepEqual(g, G.restore(JSON.parse(JSON.stringify(g))));
  while (g.phase === "stockpile")G.move(g, G.choose(g));
  assert.equal(g.phase, "production");
  assert.deepEqual(g, G.restore(JSON.parse(JSON.stringify(g))));
  randomDeals++;
}
console.log(randomDeals + " balanced random starts; resource, total land and replay checks passed.");
