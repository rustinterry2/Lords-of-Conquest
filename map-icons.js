/* Original-inspired 8x8 pixel glyphs; map display only. */
const RetroIcons = (() => {
  const sprites = {
    gold: ["10000001", "01000010", "00000000", "01111110", "01111110", "00000000", "01000010", "10000001"],
    iron: ["01111110", "01111110", "00011000", "00011000", "00011000", "00011000", "01111110", "01111110"],
    coal: ["11000000", "11000000", "00001100", "00001100", "00000000", "01100000", "01100000", "00000000"],
    timber: ["00011000", "00111100", "01111110", "01111110", "00111100", "00011000", "00011000", "00111100"],
    pasture: ["00010001", "10010010", "01010010", "01010100", "00111000", "00111000", "01111100", "00000000"],
    horse: ["11000000", "11000000", "11110000", "01111100", "01111100", "01101100", "01101100", "01000100"],
    weapon: ["00001000", "00011000", "00110000", "00101000", "01101000", "01101000", "00111000", "00010000"],
    stockpile: ["01111110", "01111110", "01111110", "01100110", "01100110", "01100110", "01100110", "01100110"],
    catapult: ["11000000", "01100000", "00100000", "00010000", "00111000", "11111110", "01000100", "01000100"],
    boat: ["01000100", "01000100", "01101100", "11111110", "11111110", "01111100", "00111000", "00000000"]
  };
  const tiny = {
    gold: ["1001", "0110", "0110", "1001"],
    iron: ["1111", "0110", "0110", "1111"],
    coal: ["1100", "0001", "0011", "1000"],
    timber: ["0110", "1111", "0110", "0110"],
    pasture: ["1001", "1010", "0110", "1111"],
    horse: ["1000", "1110", "1111", "1001"],
    weapon: ["0010", "0100", "1110", "0100"],
    stockpile: ["1111", "1001", "1001", "1001"],
    catapult: ["1000", "0100", "1111", "1001"],
    boat: ["1001", "1001", "1111", "0110"]
  };
  function sprite(ctx, key, x, y, size = 8, color = "#000000") {
    ctx.fillStyle = color;
    let a = size === 4 ? tiny[key]: sprites[key], base = a.length;
    for (let j = 0; j<size; j++)for (let i = 0; i<size; i++)if (a[Math.floor(j * base / size)][Math.floor(i * base / size)] === "1")ctx.fillRect(x + i, y + j, 1, 1);
  }
  function hatch(ctx, x, y, s) {
    ctx.fillStyle = "#000000";
    for (let j = 0; j<s; j++)for (let i = 0; i<s; i++)if (((x + i + y + j) % 5) === 0)ctx.fillRect(x + i, y + j, 1, 1)
  }
  function geometry(grid, w, h, s) {
    const pw = w * s, ph = h * s, land = new Int16Array(pw * ph).fill( - 1), water = new Int16Array(w * h).fill( - 1), coasts = new Map(), boxes = new Map();
    const near = p => [p % w ? p - 1: - 1, p % w<w - 1 ? p + 1: - 1, p>=w ? p - w: - 1, p<w * (h - 1) ? p + w: - 1].filter(n => n>=0);
    let sea = 0;
    for (let p = 0; p<grid.length; p++)if (grid[p] === - 1 && water[p]<0) {
      let q = [p];
      water[p] = sea;
      for (let j = 0; j<q.length; j++)for (let n of near(q[j]))if (grid[n] === - 1 && water[n]<0) {
        water[n] = sea;
        q.push(n)
      }
      sea++
    }
    for (let p = 0; p<grid.length; p++) {
      let id = grid[p];
      if (id<0)continue;
      let x = p % w, y = Math.floor(p / w), px = x * s, py = y * s;
      let b = boxes.get(id) || [pw, ph, 0, 0];
      b[0] = Math.min(b[0], px);
      b[1] = Math.min(b[1], py);
      b[2] = Math.max(b[2], px + s);
      b[3] = Math.max(b[3], py + s);
      boxes.set(id, b);
      let left = x === 0 || grid[p - 1] !== id, right = x === w - 1 || grid[p + 1] !== id, top = y === 0 || grid[p - w] !== id, bottom = y === h - 1 || grid[p + w] !== id;
      for (let j = 0; j<s; j++)for (let i = 0; i<s; i++)if (!(left && i === 0 || right && i === s - 1 || top && j === 0 || bottom && j === s - 1))land[(py + j) * pw + px + i] = id;
      for (let n of near(p))if (grid[n] === - 1) {
        let key = id + ":" + water[n];
        if (!coasts.has(key))coasts.set(key, []);
        coasts.get(key).push([n % w * s + s / 2, Math.floor(n / w) * s + s / 2])
      }
    }
    return {pw, ph, land, water, boxes, coasts};
  }
  let cachedGrid, cachedW, cachedH, cachedS, cachedGeometry;
  function layout(grid, w, h, s, territories, players = [], multiplier = () => 1) {
    if (grid !== cachedGrid || w !== cachedW || h !== cachedH || s !== cachedS) {
      cachedGrid = grid;
      cachedW = w;
      cachedH = h;
      cachedS = s;
      cachedGeometry = geometry(grid, w, h, s)
    }
    const {pw, ph, land, water, boxes, coasts} = cachedGeometry, occupied = new Uint8Array(pw * ph), placed = [], omitted = [];
    const stock = new Set(players.map(p => p.stockpile));
    const fits = (x, y, n, allowed) => {
      if (x<0 || y<0 || x + n>pw || y + n>ph)return false;
      for (let j = y; j<y + n; j++)for (let i = x; i<x + n; i++)if (occupied[j * pw + i] || !allowed(i, j))return false;
      return true
    };
    function reserve(x, y, n) {
      for (let j = Math.max(0, y - 1); j<Math.min(ph, y + n + 1); j++)for (let i = Math.max(0, x - 1); i<Math.min(pw, x + n + 1); i++)occupied[j * pw + i] = 1
    }
    function placeLand(t, key, preferred = null) {
      const box = boxes.get(t.id), ax = t.anchor % w * s + s / 2, ay = Math.floor(t.anchor / w) * s + s / 2;
      if (!box) {
        omitted.push({id: t.id, key});
        return null
      }
      let allowed = (x, y) => land[y * pw + x] === t.id;
      for (let size of [8, 6, 5, 4]) {
        let best = null, score = Infinity;
        for (let y = box[1]; y<=box[3] - size; y++)for (let x = box[0]; x<=box[2] - size; x++) {
          let d = (x + size / 2 - ax) ** 2 + (y + size / 2 - ay) ** 2;
          if (preferred) {
            let px = preferred.x + preferred.size / 2, py = preferred.y + preferred.size / 2;
            let dx = Math.abs(x + size / 2 - px), dy = Math.abs(y + size / 2 - py);
            d = 4 * (Math.min((dx - (preferred.size + size) / 2 - 1) ** 2 + dy * dy, dx * dx + (dy - (preferred.size + size) / 2 - 1) ** 2) + dy * .25) + d * .1
          }
          if (d>=score || !fits(x, y, size, allowed))continue;
          score = d;
          best = {id: t.id, key, x, y, size, city: !!t.city, owner: t.owner};
        }
        if (best) {
          reserve(best.x, best.y, size);
          placed.push(best);
          return best
        }
      }
      omitted.push({id: t.id, key});
      return null
    }
    // Give every territory's first resource priority, then place doubled resources and units.
    const first = new Map();
    for (let t of territories)if (t.resource && sprites[t.resource])first.set(t.id, placeLand(t, t.resource));
    for (let t of territories) {
      if (t.resource && t.resource !== "pasture" && multiplier(t)>1)placeLand(t, t.resource, first.get(t.id));
      if (stock.has(t.id))placeLand(t, "stockpile");
      if (t.horse)placeLand(t, "horse");
      if (t.weapon)placeLand(t, "weapon");
      if (t.catapult)placeLand(t, "catapult");
    }
    for (let t of territories)for (let sea of t.boats || []) {
      let coast = coasts.get(t.id + ":" + sea) || [], best = null;
      const allowed = (x, y) => water[Math.floor(y / s) * w + Math.floor(x / s)] === sea;
      // Search near the correct coastline, not a different body of water or inland.
      for (let size of [8, 6, 5, 4]) {
        let score = Infinity, seen = new Set(), radius = size === 8 ? 12: size === 6 ? 16: 24;
        for (let [cx, cy] of coast)for (let y = Math.floor(cy - size / 2) - radius; y<=Math.floor(cy - size / 2) + radius; y++)for (let x = Math.floor(cx - size / 2) - radius; x<=Math.floor(cx - size / 2) + radius; x++) {
          if (x<0 || y<0 || x + size>pw || y + size>ph)continue;
          let d = (x + size / 2 - cx) ** 2 + (y + size / 2 - cy) ** 2;
          if (d>=score || d>radius * radius)continue;
          let k = y * pw + x;
          if (seen.has(k))continue; // Only record invalid positions: a later coast may be closer.
          if (!fits(x, y, size, allowed)) {
            seen.add(k);
            continue
          }
          score = d;
          best = {id: t.id, key: "boat", x, y, size, owner: t.owner, sea};
        }
        if (best)break;
      }
      if (best) {
        reserve(best.x, best.y, best.size);
        placed.push(best)
      } else omitted.push({id: t.id, key: "boat", sea});
    }
    return {placed, omitted};
  }
  function draw(ctx, grid, w, h, s, territories, players = [], multiplier = () => 1, colors = [], flash = - 1) {
    const result = layout(grid, w, h, s, territories, players, multiplier);
    for (let a of result.placed) {
      if (a.key === "boat") {
        ctx.fillStyle = "#000000";
        ctx.fillRect(a.x, a.y, a.size, a.size);
        sprite(ctx, a.key, a.x, a.y, a.size, colors[a.owner] || "#D8D8D8")
      }
      else {
        if (a.city) {
          ctx.fillStyle = a.id === flash ? "#FFFFFF": colors[a.owner] || "#9f9f9f";
          ctx.fillRect(a.x, a.y, a.size, a.size)
        }
        sprite(ctx, a.key, a.x, a.y, a.size)
      }
    }
    return result
  }
  return {sprites, sprite, hatch, layout, draw};
})();
if (typeof module !== "undefined")module.exports = RetroIcons;
