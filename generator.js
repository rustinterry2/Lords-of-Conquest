/* Pure deterministic map engine; original implementation. */
const LOC = (function engine() {
  const W = 76, H = 44, N = W * H;
  function rng(seed) {
    let a = 2166136261;
    for (const c of String(seed)) {
      a = Math.imul(a ^ c.charCodeAt(0), 16777619)
    }
    return() => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  const adj = Array.from({length: N}, (_, i) => {
    let x = i % W, y = i / W | 0;
    return [x ? i - 1: - 1, x<W - 1 ? i + 1: - 1, y ? i - W: - 1, y<H - 1 ? i + W: - 1].filter(v => v>=0)
  });
  const dist = (a, b) => ((a % W - b % W) * .85) ** 2 + ((a / W | 0) - (b / W | 0)) ** 2;
  class Heap{
    constructor() {
      this.a = []
    }
    push(e) {
      let a = this.a, i = a.length;
      a.push(e);
      while (i) {
        let p = (i - 1) >> 1;
        if (a[p][0]<=e[0])break;
        a[i] = a[p];
        i = p
      }
      a[i] = e
    }
    pop() {
      let a = this.a, r = a[0], e = a.pop();
      if (a.length) {
        let i = 0;
        while (2 * i + 1<a.length) {
          let j = 2 * i + 1;
          if (j + 1<a.length && a[j + 1][0]<a[j][0])j++;
          if (a[j][0]>=e[0])break;
          a[i] = a[j];
          i = j
        }
        a[i] = e
      }
      return r
    }
    get length() {
      return this.a.length
    }
  }
  // Partition the existing land mask into equally weighted normal territories
  // and a small number of giants. All sizes are measured in land cells.
  function irregularGrid(groups, count, seed) {
    const large = count<40 ? 2: 3, small = count - large, total = groups.reduce((s, a) => s + a.length, 0), normal = total / (small + 3.5 * large), r = rng(seed + "|territory-sizes");
    const giant = Math.round(3.5 * normal), minBig = Math.ceil(3.2 * normal), maxBig = Math.floor(3.8 * normal);
    // Allocate normal and oversized territory counts to islands jointly. A giant
    // cannot span water. Minimize deviation from the typical normal size.
    let states = new Map([["0,0", {cost: 0, plans: []}]]);
    for (let cells of groups) {
      let next = new Map(), area = cells.length;
      for (let [key, prev] of states) {
        let [usedS, usedB] = key.split(",").map(Number);
        for (let b = 0; b<=large - usedB; b++)for (let a = 0; a<=small - usedS; a++) {
          if (!a && !b)continue;
          // Multiple giants on one island need normal territory between them.
          if (!a && b>1)continue;
          let big = b ? (a ? giant: area / b): 0, rest = area - b * big, avg = a ? rest / a: 0;
          if (b && (big<minBig || big>maxBig))continue;
          if (a && (avg<9 || avg>normal * 1.8))continue;
          // A small island may need a smaller normal territory; never drop it.
          let cost = prev.cost + a * (avg / normal - 1) ** 2 + b * (big / normal - 3.5) ** 2 + .025 * r();
          let k = (usedS + a) + "," + (usedB + b), old = next.get(k);
          if (!old || cost<old.cost)next.set(k, {cost, plans: [...prev.plans, {a, b}]})
        }
      }
      states = next;
      if (!states.size)return null;
    }
    let solution = states.get(small + "," + large);
    if (!solution)return null;
    const grid = new Int16Array(N).fill( - 1);
    let id = 0;
    function sizes(total, n) {
      return Array.from({length: n}, (_, i) => Math.floor(total / n) + Number(i<total % n))
    }
    // A connected cut at the requested area, using a randomized geometric
    // projection. Recursively bisect; retry alternative angles when an inlet
    // would disconnect a territory. All cells remain on the same island.
    function divide(cells, targets) {
      let budget = 800;
      const mark = new Uint8Array(N), seen = new Uint16Array(N);
      let stamp = 0;
      function connected(a, flag) {
        if (!a.length)return false;
        stamp++;
        let q = [a[0]];
        seen[a[0]] = stamp;
        for (let i = 0; i<q.length; i++)for (let v of adj[q[i]])if (mark[v] === flag && seen[v] !== stamp) {
          seen[v] = stamp;
          q.push(v)
        }
        return q.length === a.length
      }
      function cut(c, ts) {
        if (ts.length === 1)return c.length === ts[0] ? [c]: null;
        if (--budget<0)return null;
        let half = c.length / 2, acc = 0, split = 1, best = Infinity;
        for (let i = 1; i<ts.length; i++) {
          acc += ts[i - 1];
          let d = Math.abs(acc - half);
          if (d<best) {
            best = d;
            split = i
          }
        }
        let left = ts.slice(0, split), right = ts.slice(split), n = left.reduce((a, b) => a + b, 0);
        let xs = c.map(p => p % W), ys = c.map(p => p / W | 0), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
        let base = (w>=h ? 0: Math.PI / 2) + (r() - .5) * .5 + (r()<.5 ? 0: Math.PI);
        for (let j = 0; j<24 && budget>0; j++) {
          let angle = base + (j === 0 ? 0: (j % 2 ? 1: - 1) * Math.ceil(j / 2) * Math.PI / 12), dx = Math.cos(angle), dy = Math.sin(angle);
          let sorted = c.slice().sort((a, b) => (a % W - b % W) * dx + ((a / W | 0) - (b / W | 0)) * dy || a - b);
          let a = sorted.slice(0, n), b = sorted.slice(n);
          // Clear marks of siblings/previous recursive attempts before testing.
          mark.fill(0);
          for (let p of a)mark[p] = 1;
          for (let p of b)mark[p] = 2;
          if (!connected(a, 1) || !connected(b, 2))continue;
          let A = cut(a, left);
          if (!A)continue;
          let B = cut(b, right);
          if (B)return A.concat(B)
        }
        return null
      }
      return cut(cells, targets)
    }
    for (let z = 0; z<groups.length; z++) {
      let cells = groups[z], {a, b} = solution.plans[z], targets = a ? [...sizes(cells.length - b * giant, a), ...Array(b).fill(giant)]: sizes(cells.length, b);
      let parts = null;
      // Retry partitions on this coastline instead of accepting touching giants.
      for (let attempt = 0; attempt<(b>1 ? 24: 8) && !parts; attempt++) {
        let candidate = divide(cells, shuffle(targets.slice(), r));
        if (!candidate)continue;
        if (b>1) {
          const big = candidate.slice().sort((a, b) => b.length - a.length).slice(0, b), owners = new Uint8Array(N);
          big.forEach((part, i) => {
            for (let p of part)owners[p] = i + 1
          });
          if (big.some((part, i) => part.some(p => adj[p].some(q => owners[q] && owners[q] !== i + 1))))continue;
        }
        parts = candidate
      }
      if (!parts)return null;
      for (let part of parts) {
        for (let p of part)grid[p] = id;
        id++
      }
    }
    if (id !== count)return null;
    const areas = Array(count).fill(0);
    for (let p of grid)if (p>=0)areas[p]++;
    const ids = Array.from({length: count}, (_, i) => i).sort((a, b) => areas[b] - areas[a]), counts = ids.map(i => areas[i]);
    const typical = counts.slice(large).reduce((s, n) => s + n, 0) / small;
    if (counts.slice(0, large).some(n => n<3 * typical || n>4 * typical) || counts[large]>=2 * typical)return null;
    const giants = new Set(ids.slice(0, large));
    if (grid.some((id, p) => giants.has(id) && adj[p].some(q => grid[q] !== id && giants.has(grid[q]))))return null;
    return grid
  }
  function generate(opts) {
    const s = {count: 32, water: "medium", islands: "some", boundary: true, shape: "irregular", abundance: "medium", seed: "1", ...opts};
    if (!Number.isInteger(s.count) || s.count<20 || s.count>50 || !["small", "medium", "large"].includes(s.water) || !["none", "some", "lots"].includes(s.islands) || !["regular", "irregular"].includes(s.shape) || !["low", "medium", "high"].includes(s.abundance) || typeof s.boundary !== "boolean")throw Error("Invalid settings");
    const rand = rng(s.seed), frac = {small: .84, medium: .67, large: .48}[s.water];
    for (let attempt = 0; attempt<32; attempt++) {
      let k = s.islands === "none" ? 1: s.islands === "some" ? 2 + Math.floor(rand() * 3): 5 + Math.floor(rand() * 4);
      let valid = Array.from({length: N}, (_, i) => i).filter(i => !s.boundary || (i % W>0 && i % W<W - 1 && (i / W | 0)>0 && (i / W | 0)<H - 1));
      let sites = [valid[Math.floor(rand() * valid.length)]];
      if (k === 1 && s.boundary)sites[0] = (H / 2 | 0) * W + (W / 2 | 0);
      while (sites.length<k) {
        let best = - 1, score = - 1;
        for (let j = 0; j<90; j++) {
          let p = valid[rand() * valid.length | 0], d = Math.min(...sites.map(q => dist(p, q)));
          if (d>score) {
            best = p;
            score = d
          }
        }
        sites.push(best)
      }
      // Plan the shoreline on a coarser, offset lattice. Each block shares a
      // priority, encouraging sustained horizontal/vertical runs rather than a
      // fine staircase. Land still grows one connected cell at a time.
      const coastRand = rng(s.seed + "|shoreline|" + attempt), step = k>4 ? 3: 4;
      const ox = Math.floor(coastRand() * step), oy = Math.floor(coastRand() * step);
      const coarseX = Array.from({length: W}, (_, x) => Math.max(0, Math.min(W - 1, Math.floor((x + ox) / step) * step - ox + (step - 1) / 2)));
      const coarseY = Array.from({length: H}, (_, y) => Math.max(0, Math.min(H - 1, Math.floor((y + oy) / step) * step - oy + (step - 1) / 2)));
      const coastDist = (p, q) => ((coarseX[p % W] - q % W) * .85) ** 2 + (coarseY[p / W | 0] - (q / W | 0)) ** 2;
      let zones = new Int16Array(N).fill( - 1);
      for (let p of valid) {
        let z = 0, d = Infinity;
        for (let j = 0; j<k; j++) {
          let v = coastDist(p, sites[j]);
          if (v<d) {
            d = v;
            z = j
          }
        }
        zones[p] = z
      }
      let allowed = zones.map((z, p) => z<0 ? - 1: adj[p].some(q => zones[q]>=0 && zones[q] !== z) ? - 1: z);
      let land = new Int16Array(N).fill( - 1), groups = [];
      for (let z = 0; z<k; z++) {
        let pool = valid.filter(p => allowed[p] === z);
        if (pool.length<30)break;
        let root = sites[z];
        if (allowed[root] !== z)root = pool.reduce((a, b) => dist(a, sites[z])<dist(b, sites[z]) ? a: b);
        let target = Math.max(20, Math.floor(pool.length * frac * (.90 + rand() * .20)));
        let heap = new Heap(), seen = new Uint8Array(N), cells = [], phase = rand() * 6.28, phase2 = rand() * 6.28;
        const add = p => {
          if (allowed[p] !== z || seen[p])return;
          seen[p] = 1;
          let x = coarseX[p % W], y = coarseY[p / W | 0], dx = x - root % W, dy = y - (root / W | 0);
          let angle = Math.atan2(dy, dx), r = Math.hypot(dx * .85, dy);
          // Directional lobes make headlands and bays; a stronger box component
          // gives them long flat sides and distinct turns.
          let headland = .30 * Math.max(0, Math.cos(2 * angle + phase)) + .18 * Math.max(0, Math.cos(3 * angle + phase2));
          let bayPenalty = .08 * Math.max(0, - Math.cos(2 * angle + phase)) + .05 * Math.max(0, - Math.cos(3 * angle + phase2));
          let box = Math.max(Math.abs(dx) * .85, Math.abs(dy));
          let noise = .8 * Math.sin(x * .36 + y * .27 + phase) + .6 * Math.sin(x * .23 - y * .31 + phase2);
          let score = (.25 * r + .75 * box) * (1 - headland + bayPenalty) + noise;
          // Stable tiny tie breaker fills equal-priority blocks predictably.
          score += p / N * .001;
          heap.push([score, p])
        };
        add(root);
        while (heap.length && cells.length<target) {
          let [, p] = heap.pop();
          land[p] = z;
          cells.push(p);
          for (let q of adj[p])add(q)
        }
        if (cells.length<20)break;
        groups.push(cells)
      }
      if (groups.length !== k)continue;
      let total = groups.reduce((a, b) => a + b.length, 0);
      if (total<s.count * 12)continue;
      let quotas = groups.map(() => 1);
      for (let n = k; n<s.count; n++) {
        let best = - 1, score = - 1;
        for (let j = 0; j<k; j++) {
          let v = groups[j].length / (quotas[j] + 1);
          if (v>score && groups[j].length>=(quotas[j] + 1) * 12) {
            best = j;
            score = v
          }
        }
        if (best<0)break;
        quotas[best]++
      }
      if (quotas.reduce((a, b) => a + b, 0) !== s.count)continue;
      let grid, tid = 0;
      if (s.shape === "irregular") {
        grid = irregularGrid(groups, s.count, s.seed + "|" + attempt);
        if (!grid)continue
      }
      else {
        grid = new Int16Array(N).fill( - 1);
        for (let z = 0; z<k; z++) {
          let cells = groups[z], seeds = [cells[rand() * cells.length | 0]], dmin = new Float64Array(N).fill(Infinity);
          while (seeds.length<quotas[z]) {
            let last = seeds[seeds.length - 1], best = - 1, score = - 1;
            for (let p of cells) {
              dmin[p] = Math.min(dmin[p], dist(p, last));
              let v = dmin[p] * (.85 + rand() * .3);
              if (v>score) {
                best = p;
                score = v
              }
            }
            seeds.push(best)
          }
          let heap = new Heap();
          for (let p of seeds) {
            grid[p] = tid;
            heap.push([0, p, tid++])
          }
          while (heap.length) {
            let [d, p, id] = heap.pop();
            for (let q of adj[p])if (land[q] === z && grid[q] === - 1) {
              heap.push([d + .9 + rand() * .2, q, id]);
              grid[q] = - 2
            } // reserve on first arrival, finalized below
            if (grid[p] === - 2)grid[p] = id;
          }
        }
      }
      let map = describe(Array.from(grid), s);
      if (map.territories.length !== s.count || map.territories.some(t => t.size<9) || map.grid.some((v, p) => v<0 && land[p]>=0))continue;
      distribute(map, s.abundance, s.seed + "|resources");
      return map;
    }
    throw Error("Could not generate valid map; try another seed.");
  }
  function describe(grid, settings) {
    let count = settings.count, ts = Array.from({length: count}, (_, id) => ({id, size: 0, neighbors: [], seas: [], anchor: 0, resource: null})), water = new Int16Array(N).fill( - 1), sea = 0;
    for (let p = 0; p<N; p++)if (grid[p] === - 1 && water[p] === - 1) {
      let q = [p];
      water[p] = sea;
      for (let j = 0; j<q.length; j++)for (let v of adj[q[j]])if (grid[v] === - 1 && water[v] === - 1) {
        water[v] = sea;
        q.push(v)
      }
      sea++
    }
    let cells = ts.map(() => []), ns = ts.map(() => new Set()), ss = ts.map(() => new Set());
    for (let p = 0; p<N; p++) {
      let id = grid[p];
      if (id<0)continue;
      cells[id].push(p);
      for (let q of adj[p]) {
        let b = grid[q];
        if (b>=0 && b !== id)ns[id].add(b); else if (b === - 1)ss[id].add(water[q])
      }
    }
    ts.forEach((t, id) => {
      let a = cells[id];
      t.size = a.length;
      t.neighbors = [...ns[id]].sort((a, b) => a - b);
      t.seas = [...ss[id]].sort((a, b) => a - b);
      let cx = a.reduce((n, p) => n + p % W, 0) / a.length, cy = a.reduce((n, p) => n + (p / W | 0), 0) / a.length;
      let best = - Infinity;
      for (let p of a) {
        let interior = 0;
        for (let dy = - 2; dy<=2; dy++)for (let dx = - 2; dx<=2; dx++) {
          let x = p % W + dx, y = (p / W | 0) + dy;
          if (x>=0 && x<W && y>=0 && y<H && grid[y * W + x] === id)interior++
        }
        let score = interior * 4 - ((p % W - cx) ** 2 + ((p / W | 0) - cy) ** 2) * .3;
        if (score>best) {
          best = score;
          t.anchor = p
        }
      }
    });
    return {version: 1, width: W, height: H, settings: {...settings}, grid, territories: ts, waterBodies: sea};
  }
  // Resource adjacency is the existing shared-land-border graph; barren land is not a resource.
  const LEGACY_RESOURCE_LAYOUT = "nonadjacent-v1", RESOURCE_LAYOUT = "balanced-nonadjacent-v2", resourceTypes = ["gold", "pasture", "iron", "coal", "timber"];
  function shuffle(list, r) {
    for (let i = list.length - 1; i>0; i--) {
      let j = r() * (i + 1) | 0;
      [list[i], list[j]] = [list[j], list[i]]
    }
    return list
  }
  function assignResources(map, abundance, seed, palette = resourceTypes) {
    if (!["low", "medium", "high"].includes(abundance))throw Error("Invalid resource abundance");
    if (!Array.isArray(palette) || ![2, 5].includes(palette.length) || new Set(palette).size !== palette.length || palette.some(k => !resourceTypes.includes(k)))throw Error("Invalid resource palette");
    const ts = map.territories, n = ts.length, target = Math.round(n * {low: .4, medium: .6, high: .8}[abundance]), r = rng(seed), ids = ts.map(t => t.id), k = palette.length;
    let colors;
    if (k === 5) {
      // Exact equitable quotas; extra sites are assigned to a seeded random subset of resource types.
      const quota = Array(k).fill(Math.floor(target / k));
      for (let v of shuffle(Array.from({length: k}, (_, i) => i), r).slice(0, target % k))quota[v]++;
      let solved = false;
      // Retry resource-bearing sites rather than relaxing the quotas or border rule.
      for (let attempt = 0; attempt<32 && !solved; attempt++) {
        const chosen = shuffle(ids.slice(), r).slice(0, target), active = new Set(chosen), neighbors = ts.map(t => t.neighbors.filter(i => active.has(i)));
        colors = Array(n).fill( - 1);
        const remaining = quota.slice(), priority = ids.map(() => r());
        let calls = 0;
        function color(left) {
          if (!left)return true;
          if (++calls>20000)return false;
          let best = - 1, bestOptions = null, saturation = - 1, degree = - 1;
          const capacity = Array(k).fill(0);
          for (let i of chosen)if (colors[i]<0) {
            let blocked = new Set(neighbors[i].map(j => colors[j]).filter(v => v>=0)), d = neighbors[i].length;
            let options = Array.from({length: k}, (_, v) => v).filter(v => remaining[v]>0 && !blocked.has(v));
            if (!options.length)return false;
            for (let v of options)capacity[v]++;
            if (best<0 || options.length<bestOptions.length || (options.length === bestOptions.length && (blocked.size>saturation || (blocked.size === saturation && (d>degree || (d === degree && priority[i]>priority[best])))))) {
              best = i;
              bestOptions = options;
              saturation = blocked.size;
              degree = d;
            }
          }
          if (remaining.some((q, v) => q>capacity[v]))return false;
          // Favor scarce capacity, then larger remaining quota. Randomize tied colors.
          const options = shuffle(bestOptions, r).sort((a, b) => (capacity[a] - remaining[a]) - (capacity[b] - remaining[b]) || remaining[b] - remaining[a]);
          for (let v of options) {
            colors[best] = v;
            remaining[v]--;
            if (color(left - 1))return true;
            remaining[v]++;
            colors[best] = - 1;
            if (calls>20000)break
          }
          return false
        }
        solved = color(target);
      }
      if (!solved)throw Error("Could not assign balanced nonadjacent resources; try another map.");
    } else {
      // Two resources cannot necessarily fill the same number of sites as five.
      // Search deterministic randomized bipartite subsets; keep the best and
      // cap at the requested abundance. Never leave a conflicting edge.
      let best = null, bestCount = - 1;
      const caps = Array(2).fill(Math.floor(target / 2));
      caps[r() * 2 | 0] += target % 2;
      for (let attempt = 0; attempt<64 && bestCount<target; attempt++) {
        let a = Array(n).fill( - 1), order = shuffle(ids.slice(), r), count = 0;
        if (attempt % 3 === 1)order.sort((i, j) => ts[i].neighbors.length - ts[j].neighbors.length);
        if (attempt % 3 === 2) {
          // Start with a randomized locally improved cut, then remove vertices
          // incident to same-color borders until every remaining edge is proper.
          a = ids.map(() => r()<.5 ? 0: 1);
          for (let pass = 0; pass<5; pass++)for (let i of shuffle(ids.slice(), r)) {
            let same = ts[i].neighbors.filter(j => a[j] === a[i]).length;
            if (same>ts[i].neighbors.length - same)a[i] = 1 - a[i]
          }
          while (true) {
            let worst = - 1, max = 0;
            for (let i of order)if (a[i]>=0) {
              let bad = ts[i].neighbors.filter(j => a[j] === a[i]).length;
              if (bad>max) {
                worst = i;
                max = bad
              }
            }
            if (worst<0)break;
            a[worst] = - 1
          }
          count = a.filter(v => v>=0).length;
        }
        // Trim each color to its quota, then fill legal sites up to those quotas.
        let counts = [0, 0];
        for (let v of [0, 1]) {
          let sites = shuffle(ids.filter(i => a[i] === v), r);
          for (let i of sites.slice(caps[v]))a[i] = - 1;
          counts[v] = Math.min(sites.length, caps[v]);
        }
        for (let i of order)if (a[i]<0) {
          let blocked = new Set(ts[i].neighbors.map(j => a[j])), options = shuffle([0, 1].filter(v => counts[v]<caps[v] && !blocked.has(v)), r).sort((v, w) => counts[v] - counts[w]);
          if (options.length) {
            a[i] = options[0];
            counts[options[0]]++
          }
        }
        // When full coverage isn't feasible, drop excess majority sites to keep
        // the gold/pasture totals within one. Retain the best balanced candidate.
        for (let v of [0, 1]) {
          let excess = Math.max(0, counts[v] - counts[1 - v] - 1);
          for (let i of shuffle(ids.filter(i => a[i] === v), r).slice(0, excess))a[i] = - 1;
          counts[v] -= excess
        }
        count = counts[0] + counts[1];
        if (count>bestCount) {
          best = a;
          bestCount = count
        }
      }
      colors = best;
      // Both colors have balanced quotas, even at reduced coverage.
    }
    // Commit only a validated allocation; do not mutate geography or existing ownership.
    for (let t of ts)if (colors[t.id]>=0 && t.neighbors.some(j => colors[j] === colors[t.id]))throw Error("Resource adjacency conflict");
    const counts = palette.map((_, v) => colors.filter(c => c === v).length), assigned = counts.reduce((s, n) => s + n, 0);
    if (Math.max(...counts) - Math.min(...counts)>1 || assigned>target || (k === 5 && assigned !== target))throw Error("Resource balance conflict");
    ts.forEach(t => t.resource = colors[t.id]<0 ? null: palette[colors[t.id]]);
    map.settings.abundance = abundance;
    map.resourceSeed = seed;
    map.resourceLayout = RESOURCE_LAYOUT;
    return map
  }
  function distribute(map, abundance, seed) {
    return assignResources(map, abundance, seed, resourceTypes)
  }
  function validate(map) {
    if (!map || map.version !== 1 || map.width !== W || map.height !== H || !map.settings || !Number.isInteger(map.settings.count) || map.settings.count<20 || map.settings.count>50 || !Array.isArray(map.grid) || map.grid.length !== N || map.grid.some(v => !Number.isInteger(v) || v< - 1 || v>=map.settings.count))throw Error("Invalid map data");
    let d = describe(map.grid, map.settings);
    for (let t of d.territories) {
      if (t.size<9)throw Error("Territory too small");
      let seen = new Set([t.anchor]), q = [t.anchor];
      for (let i = 0; i<q.length; i++)for (let v of adj[q[i]])if (map.grid[v] === t.id && !seen.has(v)) {
        seen.add(v);
        q.push(v)
      }
      if (seen.size !== t.size)throw Error("Disconnected territory")
    }
    if (map.settings.boundary && map.grid.some((v, p) => v>=0 && (p % W === 0 || p % W === W - 1 || (p / W | 0) === 0 || (p / W | 0) === H - 1)))throw Error("Invalid water boundary");
    if (map.territories) {
      for (let t of d.territories) {
        let r = map.territories[t.id]?.resource;
        if (r != null && !["gold", "pasture", "iron", "coal", "timber"].includes(r))throw Error("Invalid resource");
        t.resource = r ?? null
      }
    }
    d.resourceSeed = map.resourceSeed;
    if ([LEGACY_RESOURCE_LAYOUT, RESOURCE_LAYOUT].includes(map.resourceLayout)) {
      d.resourceLayout = map.resourceLayout;
      if (d.territories.some(t => t.resource && t.neighbors.some(i => d.territories[i].resource === t.resource)))throw Error("Resource adjacency conflict");
      if (d.resourceLayout === RESOURCE_LAYOUT) {
        const palette = d.territories.some(t => t.resource && t.resource !== "gold" && t.resource !== "pasture") ? resourceTypes: ["gold", "pasture"];
        const counts = palette.map(k => d.territories.filter(t => t.resource === k).length), assigned = counts.reduce((s, n) => s + n, 0), target = Math.round(d.territories.length * {low: .4, medium: .6, high: .8}[d.settings.abundance]);
        if (!Number.isFinite(target) || Math.max(...counts) - Math.min(...counts)>1 || assigned>target || (palette.length === 5 && assigned !== target) || Math.min(...counts)<1)throw Error("Resource balance conflict");
      }
    }
    return d;
  }
  return {W, H, generate, validate, distribute, assignResources, rng, RESOURCE_LAYOUT};
})();
if (typeof module !== 'undefined') module.exports = LOC;
