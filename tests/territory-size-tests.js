/* Node: node tests/territory-size-tests.js */
"use strict";
const assert = require("node:assert/strict"), LOC = require("../generator.js");
function run() {
  let maps = 0, sameCoast = 0, min = 4, max = 3, maxNormal = 0;
  for (let count of [20, 30, 40, 50])for (let water of ["small", "medium", "large"])for (let islands of ["none", "some", "lots"])for (let boundary of [false, true]) {
    const o = {count, water, islands, boundary, shape: "irregular", abundance: "high", seed: "territory-size-" + maps}, m = LOC.generate(o), reg = LOC.generate({...o, shape: "regular"}), n = count<40 ? 2: 3, ss = m.territories.map(t => t.size).sort((a, b) => b - a), avg = ss.slice(n).reduce((a, b) => a + b, 0) / (count - n);
    assert.equal(m.territories.length, count);
    assert(ss.slice(0, n).every(v => v>=3 * avg && v<=4 * avg));
    assert(ss[n]<2 * avg);
    const giants = m.territories.slice().sort((a, b) => b.size - a.size).slice(0, n), ids = new Set(giants.map(t => t.id));
    for (let t of giants)assert(!t.neighbors.some(id => ids.has(id)), "Adjacent oversized territories: " + o.seed);
    min = Math.min(min, ss[n - 1] / avg);
    max = Math.max(max, ss[0] / avg);
    maxNormal = Math.max(maxNormal, ss[n] / avg);
    assert.deepEqual(LOC.validate(m), m);
    assert.deepEqual(m, LOC.generate(o));
    if (m.grid.every((v, i) => (v<0) === (reg.grid[i]<0)))sameCoast++;
    const grid = m.grid.slice();
    LOC.distribute(m, "low", "size-resource-" + maps);
    assert.deepEqual(m.grid, grid);
    assert.equal(m.territories.filter(t => t.resource).length, Math.round(count * .4));
    maps++
  }
  return {maps, sameCoast, min, max, maxNormal}
}
module.exports = {run};
if (require.main === module)console.log(run());
