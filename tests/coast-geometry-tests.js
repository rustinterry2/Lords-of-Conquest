/* Run with node tests/coast-geometry-tests.js. */
"use strict";
const assert = require("node:assert/strict"), LOC = require("../generator.js"), ClassicMap = require("../map-render.js");
function coastRuns(map) {
  const {grid: g, width: w, height: h} = map, run = [];
  const edge = (a, b) => (g[a]<0) !== (g[b]<0) ? (g[a]<0 ? 1: - 1): 0;
  for (let y = 1; y<h; y++) {
    let len = 0, dir = 0;
    for (let x = 0; x<=w; x++) {
      let d = x === w ? 0: edge((y - 1) * w + x, y * w + x);
      if (d !== dir) {
        if (len)run.push(len);
        len = 0;
        dir = d
      }
      if (d)len++;
    }
  }
  for (let x = 1; x<w; x++) {
    let len = 0, dir = 0;
    for (let y = 0; y<=h; y++) {
      let d = y === h ? 0: edge(y * w + x - 1, y * w + x);
      if (d !== dir) {
        if (len)run.push(len);
        len = 0;
        dir = d
      }
      if (d)len++;
    }
  }
  return run;
}
function geometryStats(engine = LOC) {
  let maps = 0, edges = 0, runs = 0, longEdges = 0, oneEdges = 0;
  for (let count of [20, 30, 40, 50])for (let water of ["small", "medium", "large"])for (let islands of ["none", "some", "lots"])for (let boundary of [false, true]) {
    const o = {count, water, islands, boundary, shape: "regular", abundance: "high", seed: "coast-runs-" + maps}, m = engine.generate(o);
    assert.deepEqual(engine.validate(m), m);
    assert.deepEqual(m, engine.generate(o));
    if (boundary)assert(m.grid.every((v, p) => p % m.width === 0 || p % m.width === m.width - 1 || p / m.width<1 || p / m.width>=m.height - 1 ? v === - 1: true));
    const r = coastRuns(m);
    runs += r.length;
    edges += r.reduce((a, b) => a + b, 0);
    longEdges += r.filter(n => n>=3).reduce((a, b) => a + b, 0);
    oneEdges += r.filter(n => n === 1).length;
    maps++;
  }
  return {maps, meanRun: edges / runs, longEdgeShare: longEdges / edges, singleEdgeShare: oneEdges / edges};
}
function pixels(grid, selected = - 1) {
  const w = 2, h = 2, s = 4, pix = Array(w * h * s * s).fill("#000000"), copy = grid.slice(), colors = ["#123456", "#abcdef"];
  const ctx = {fillStyle: "#000000", fillRect(x, y, w, h) {
    for (let j = y; j<y + h; j++)for (let i = x; i<x + w; i++)pix[j * 8 + i] = this.fillStyle
  }};
  ClassicMap.background(ctx, grid, w, h, s);
  grid.forEach((id, p) => {
    if (id>=0) {
      ctx.fillStyle = colors[id];
      ctx.fillRect(p % w * s, (p / w | 0) * s, s, s)
    }
  });
  ClassicMap.borders(ctx, grid, w, h, s, selected, id => colors[id]);
  assert.deepEqual(grid, copy, "Rendering must never mutate the logical map");
  return (x, y) => pix[y * 8 + x];
}
function rendererTests() {
  // Test all four orientations, real colored pixel corners, and highlighted borders.
  for (let j = 0; j<4; j++) {
    const dx = j & 1 ? 1: - 1, dy = j & 2 ? 1: - 1, px = 4 + (dx === 1 ? 0: - 1), py = 4 + (dy === 1 ? 0: - 1);
    const convex = Array(4).fill( - 1);
    convex[j] = 0;
    let at = pixels(convex);
    assert.equal(at(px + dx, py + dy), "#000000");
    assert.equal(at(px + 2 * dx, py + 2 * dy), "#123456");
    at = pixels(convex, 0);
    assert.equal(at(px, py), "#000000");
    assert.equal(at(px + dx, py + dy), "#FFFFFF");
    const concave = Array(4).fill(0);
    concave[j] = - 1;
    at = pixels(concave);
    assert.equal(at(px - dx, py), "#123456");
    assert.equal(at(px, py - dy), "#123456");
    assert.notEqual(at(px, py), "#123456");
    // If neighboring land belongs to different territories, preserve their seams.
    concave[j ^ 1] = 1;
    at = pixels(concave);
    assert.equal(at(px - dx, py), "#000000");
    assert.equal(at(px, py - dy), "#000000");
  }
  // A straight shore remains straight.
  const at = pixels([0, - 1, 0, - 1]);
  for (let y = 1; y<7; y++) {
    assert.equal(at(3, y), "#000000");
    assert.equal(at(2, y), "#123456")
  }
}
if (require.main === module) {
  rendererTests();
  const stats = geometryStats();
  assert(stats.meanRun>=2.5);
  assert(stats.longEdgeShare>=.65);
  assert(stats.singleEdgeShare<=.20);
  console.log("Coastline and pixel-corner tests passed:", stats);
}
module.exports = {geometryStats, rendererTests};
