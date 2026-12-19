const assert = require("node:assert/strict"), LOC = require("../generator.js");
let count = 0;
for (let i = 0; i<216; i++) {
  let opts = {
    count: [20, 32, 48][i % 3],
    water: ["small", "medium", "large"][Math.floor(i / 3) % 3],
    islands: ["none", "some", "lots"][Math.floor(i / 9) % 3],
    boundary: Math.floor(i / 27) % 2 === 0,
    shape: Math.floor(i / 54) % 2 === 0 ? "regular": "irregular",
    abundance: ["low", "medium", "high"][Math.floor(i / 108) % 3],
    seed: "test-" + i
  };
  const m = LOC.generate(opts);
  const d = LOC.validate(JSON.parse(JSON.stringify(m)));
  assert.equal(m.territories.length, opts.count);
  assert.deepEqual(m.grid, d.grid);
  assert.deepEqual(m.territories, d.territories);
  for (const t of m.territories) {
    assert.equal(m.grid[t.anchor], t.id);
    for (const n of t.neighbors)assert(m.territories[n].neighbors.includes(t.id));
  }
  if (i % 24 === 0)assert.deepEqual(m, LOC.generate(opts));
  const grid = m.grid.slice();
  LOC.distribute(m, "high", "different");
  assert.deepEqual(grid, m.grid);
  count++;
}
console.log(count + " map generation cases passed.");

let coastCases = 0;
for (let count of [20, 30, 40, 50])for (let water of ["small", "medium", "large"])for (let islands of ["none", "some", "lots"])for (let boundary of [false, true])for (let shape of ["regular", "irregular"]) {
  let opts = {count, water, islands, boundary, shape, abundance: "high", seed: "coast-regression-" + coastCases};
  let m = LOC.generate(opts), d = LOC.validate(m);
  assert.equal(d.territories.length, count);
  assert.deepEqual(m, LOC.generate(opts));
  let seen = new Set(), components = 0;
  for (let p = 0; p<m.grid.length; p++)if (m.grid[p]>=0 && !seen.has(p)) {
    components++;
    let queue = [p];
    seen.add(p);
    for (let i = 0; i<queue.length; i++) {
      let u = queue[i], x = u % LOC.W, y = Math.floor(u / LOC.W);
      for (let v of [x ? u - 1: - 1, x<LOC.W - 1 ? u + 1: - 1, y ? u - LOC.W: - 1, y<LOC.H - 1 ? u + LOC.W: - 1])if (v>=0 && m.grid[v]>=0 && !seen.has(v)) {
        seen.add(v);
        queue.push(v)
      }
    }
  }
  assert(islands === "none" ? components === 1: islands === "some" ? components>=2 && components<=4: components>=5 && components<=8);
  let frac = seen.size / m.grid.length;
  assert(frac>.2 && frac<.94);
  if (boundary)assert(m.grid.every((v, p) => v<0 || p % LOC.W>0 && p % LOC.W<LOC.W - 1 && Math.floor(p / LOC.W)>0 && Math.floor(p / LOC.W)<LOC.H - 1));
  coastCases++;
}
console.log(coastCases + " coastline cases; exact counts, connectivity, seed determinism and boundary settings passed.");
