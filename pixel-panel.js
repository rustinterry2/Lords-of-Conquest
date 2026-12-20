/* Native pixel control strip, 304 x 44, with accessible DOM hit targets. */
const PixelPanel = (() => {
  const glyphs = {
    A: "01110/11011/11011/11111/11011/11011/11011",
    B: "11110/11011/11011/11110/11011/11011/11110",
    C: "01111/11000/11000/11000/11000/11000/01111",
    D: "11110/11011/11011/11011/11011/11011/11110",
    E: "11111/11000/11000/11110/11000/11000/11111",
    F: "11111/11000/11000/11110/11000/11000/11000",
    G: "01111/11000/11000/11011/11011/11011/01111",
    H: "11011/11011/11011/11111/11011/11011/11011",
    I: "11111/00100/00100/00100/00100/00100/11111",
    J: "00111/00011/00011/00011/11011/11011/01110",
    K: "11011/11011/11110/11100/11110/11011/11011",
    L: "11000/11000/11000/11000/11000/11000/11111",
    M: "10001/11011/11111/10101/10001/10001/10001",
    N: "10011/11011/11011/11111/11011/11011/11001",
    O: "01110/11011/11011/11011/11011/11011/01110",
    P: "11110/11011/11011/11110/11000/11000/11000",
    Q: "01110/11011/11011/11011/11111/01110/00011",
    R: "11110/11011/11011/11110/11100/11010/11011",
    S: "01111/11000/11000/01110/00011/00011/11110",
    T: "11111/00100/00100/00100/00100/00100/00100",
    U: "11011/11011/11011/11011/11011/11011/01110",
    V: "11011/11011/11011/11011/11011/01010/00100",
    W: "10001/10001/10001/10101/11111/11011/10001",
    X: "11011/11011/01010/00100/01010/11011/11011",
    Y: "11011/11011/01010/00100/00100/00100/00100",
    Z: "11111/00011/00110/01100/11000/11000/11111",
    "0": "01110/11011/11011/11011/11011/11011/01110",
    "1": "00100/01100/00100/00100/00100/00100/01110",
    "2": "01110/11011/00011/00110/01100/11000/11111",
    "3": "11110/00011/00011/01110/00011/00011/11110",
    "4": "00110/01110/11010/11010/11111/00010/00010",
    "5": "11111/11000/11000/11110/00011/00011/11110",
    "6": "01110/11000/11000/11110/11011/11011/01110",
    "7": "11111/00011/00011/00110/01100/01100/01100",
    "8": "01110/11011/11011/01110/11011/11011/01110",
    "9": "01110/11011/11011/01111/00011/00011/01110",
    "-": "00000/00000/00000/11111/00000/00000/00000",
    ":": "00000/00100/00100/00000/00100/00100/00000",
    ".": "00000/00000/00000/00000/00000/00100/00100",
    "?": "01110/10001/00001/00110/00100/00000/00100",
    "/": "00001/00011/00110/00100/01100/11000/10000",
    "#": "01010/01010/11111/01010/11111/01010/01010",
    "%": "11001/11010/00010/00100/01000/01011/10011",
    "+": "00000/00100/00100/11111/00100/00100/00000",
    "=": "00000/11111/00000/11111/00000/00000/00000",
    "!": "00100/00100/00100/00100/00100/00000/00100",
    "(": "00010/00100/01000/01000/01000/00100/00010",
    ")": "01000/00100/00010/00010/00010/00100/01000",
    "<": "00010/00100/01000/10000/01000/00100/00010",
    ">": "01000/00100/00010/00001/00010/00100/01000",
    " ": "00000/00000/00000/00000/00000/00000/00000"
  };
  glyphs["&"] = "01100/11010/11000/01101/11010/11010/01101";
  glyphs["•"] = "00000/00000/00100/01110/00100/00000/00000";
  glyphs["|"] = "00100/00100/00100/00100/00100/00100/00100";
  const W = 304, H = 44, LEFT = 40, RIGHT = 301, blue = "#334bb0";
  // Use exactly the same layout for drawing text and positioning its hit target.
  function textBounds(str, x, y, scale = 1, center = false, max = Infinity) {
    str = String(str).toUpperCase();
    let width = (str.length * 6 - 1) * scale;
    if (width>max) {
      str = str.slice(0, Math.max(0, Math.floor((max / scale + 1) / 6) - 1)) + ".";
      width = (str.length * 6 - 1) * scale
    }
    return {str, x: Math.round(center ? x - width / 2: x), y, w: Math.max(0, width), h: 7 * scale}
  }
  function text(ctx, str, x, y, color = "#fff", scale = 1, center = false, max = Infinity) {
    const layout = textBounds(str, x, y, scale, center, max);
    str = layout.str;
    const ox = layout.x;
    ctx.fillStyle = color;
    for (let k = 0; k<str.length; k++) {
      let rows = (glyphs[str[k]] || glyphs["?"]).split("/");
      for (let j = 0; j<7; j++)for (let i = 0; i<5; i++)if (rows[j][i] === "1")ctx.fillRect(ox + (k * 6 + i) * scale, y + j * scale, scale, scale)
    }
  }
  function rect(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h)
  }
  // A read-only white label uses a light gray background with one logical pixel of
  // padding. Its background does not create a button or a tap target.
  function statusText(ctx, str, x, y, color = "#fff", scale = 1, center = false, max = Infinity) {
    if (!String(str).trim())return;
    if (["#fff", "#ffffff", "#eee", "#eeeeee", "white"].includes(color.toLowerCase())) {
      const box = textBounds(str, x, y, scale, center, max);
      rect(ctx, box.x - 1, box.y - 1, box.w + 2, box.h + 2, "#ccc");
      color = "#000"
    }
    text(ctx, str, x, y, color, scale, center, max)
  }
  const labelOf = cell => typeof cell === "string" ? cell: cell?.label ?? "";
  // Let a read-only row borrow unused space from shorter labels, so attack
  // totals and a full reinforcement summary can share the top row.
  function rowWidths(row, available, scale) {
    const equal = available / row.length;
    const needs = row.map(cell => Math.max(0, (String(labelOf(cell)).length * 6 - 1) * scale) + 3);
    const total = needs.reduce((sum, n) => sum + n, 0);
    if (row.every(cell => typeof cell === "string" || !cell?.action) && needs.some(n => n > equal) && total <= available)
      return needs.map(n => n + (available - total) / row.length);
    return row.map(() => equal)
  }
  // Display the full phase order, not a rotation starting at the current player.
  function turnRoster(game, economy, conquest) {
    if (!game)return [];
    const phase = game.phase;
    if (phase === "draft" || phase === "stockpile")return game.order.map(id => game.players[id]);
    let ids;
    if (phase === "conquest")ids = game.combat?.order || conquest.order(game);
    else if (phase === "shipment")ids = game.shipment?.order || economy.yearlyOrder(game);
    else if (phase === "yearend")ids = economy.nextYearOrder(game);
    else if (["victory", "abandoned"].includes(phase))ids = game.combat?.order || economy.yearlyOrder(game);
    else ids = economy.yearlyOrder(game);
    return ids.filter(id => game.territories.some(t => t.owner === id)).map(id => game.players[id]);
  }
  function base(ctx, title, players = [], active = null) {
    ctx.imageSmoothingEnabled = false;
    rect(ctx, 0, 0, W, H, "#000");
    rect(ctx, 2, 5, 300, 2, blue);
    rect(ctx, 2, 5, 2, 37, blue);
    rect(ctx, 2, 41, 300, 2, blue);
    rect(ctx, 300, 5, 2, 38, blue);
    let titleWidth = Math.min(296, title.length * 6 + 8);
    rect(ctx, Math.floor((W - titleWidth) / 2), 0, titleWidth, 9, "#000");
    text(ctx, title, W / 2, 0, "#aaa", 1, true, 288);
    if (players.length) {
      rect(ctx, 0, 2, 37, 39, "#000");
      players.forEach((p, i) => {
        if (players.length<=4) {
          let y = 5 + i * 9;
          rect(ctx, 5, y, 8, 7, p.color);
          rect(ctx, 2, y + 2, 14, 3, p.color);
          rect(ctx, 4, y + 1, 10, 5, p.color)
        }
        else {
          let y = 4 + Math.floor(i * 36 / players.length), h = Math.floor((i + 1) * 36 / players.length) - Math.floor(i * 36 / players.length) - 1;
          rect(ctx, 5, y, 8, h, p.color);
          if (h>=3)rect(ctx, 2, y + 1, 14, h - 2, p.color)
        }
      });
      if (active) {
        let c = active.color;
        rect(ctx, 23, 5, 8, 32, c);
        rect(ctx, 20, 8, 14, 26, c);
        rect(ctx, 18, 11, 18, 20, c);
        rect(ctx, 20, 9, 14, 24, c);
        // Tall stepped active-player badge, separate from the roster.
        text(ctx, active.human ? "H": "C", 27, 16, "#000", 2, true, 16)
      }
    }
  }
  function resources(ctx, values, color, y = 15, scale = 2, boxed = false) {
    let n = values.length, width = (RIGHT - LEFT) / n;
    if (boxed) {
      width = Math.min(width, 30);
      let left = Math.round((LEFT + RIGHT - width * n) / 2);
      rect(ctx, left, y - 1, width * n, 9, color);
      for (let i = 0; i<n; i++) {
        let [key, value] = values[i], s = String(value), size = 8, group = s.length * 6 - 1 + 2 + size, x = Math.round(left + width * (i + .5) - group / 2);
        text(ctx, s, x, y, "#000", 1);
        RetroIcons.sprite(ctx, key, x + s.length * 6 + 1, y - 1, size, "#000")
      }
      return
    }
    for (let i = 0; i<n; i++) {
      let [key, value] = values[i], s = String(value), size = 8 * scale, group = (s.length * 6 - 1) * scale + 2 + size, x = Math.round(LEFT + width * (i + .5) - group / 2);
      statusText(ctx, s, x, y, color, scale);
      RetroIcons.sprite(ctx, key, x + (s.length * 6 - 1) * scale + 2, y - 1, size, color)
    }
  }
  // Keep the selected text inverted for one visible frame interval before changing menus.
  let pending = null, generation = 0;
  const FLASH_MS = 160;
  function cancel() {
    generation++;
    if (pending !== null)clearTimeout(pending);
    pending = null
  }
  function busy() {
    return pending !== null
  }
  function render(ctx, hit, title, players, active, rows, stats = null, flashMs = FLASH_MS) {
    cancel();
    const frame = generation;
    base(ctx, title, players, active);
    hit.replaceChildren();
    if (stats)resources(ctx, stats.values, stats.color, stats.y ?? 16, stats.scale ?? 2, stats.boxed ?? false);
    const mapSelection = title === "MAP SELECTION" && !players.length, left = mapSelection ? 5: LEFT, right = mapSelection ? 299: RIGHT;
    // With three available rows, spread two occupied rows apart when the
    // first is unused. A resource display already occupies that space, and
    // map selection has its own larger first-row treatment.
    const occupied = row => row?.some(cell => String(typeof cell === "string" ? cell: cell?.label ?? "").trim().length>0);
    if (!stats && !mapSelection && rows.length === 3 && !occupied(rows[0]) && occupied(rows[1]) && occupied(rows[2])) {
      rows = [rows[1], [], rows[2]];
    }
    rows.forEach((row, i) => {
      if (!row || !row.length)return;
      let y = 9 + i * 11, large = mapSelection && i === 0, scale = large ? 2: 1, textY = y + (large ? 3: 2);
      const widths = rowWidths(row, right - left, scale);
      let nextX = left;
      row.forEach((cell, j) => {
        const width = widths[j], x = nextX;
        nextX += width;
        if (typeof cell === "string") {
          statusText(ctx, cell, x + width / 2, textY, "#fff", scale, true, width - 3);
          return
        }
        if (!cell.action) {
          // Player-colored information stays colored; disabled controls
          // (dark gray) remain dim, not highlighted like read-only text.
          statusText(ctx, cell.label, x + width / 2, textY, cell.color || "#fff", scale, true, width - 3);
          return
        }
        text(ctx, cell.label, x + width / 2, textY, cell.color || "#fff", scale, true, width - 3);
        let b = document.createElement("button");
        b.type = "button";
        b.className = "pixel-hit";
        b.setAttribute("aria-label", cell.ariaLabel || cell.label);
        b.title = cell.ariaLabel || cell.label;
        const center = x + width / 2, max = width - 3;
        const labelBox = textBounds(cell.label, center, textY, scale, true, max);
        // Leave all space outside the rendered label inactive, including gaps
        // between rows. Avoid broad invisible buttons on touchscreens.
        b.style.left = (100 * labelBox.x / W) + "%";
        b.style.top = (100 * labelBox.y / H) + "%";
        b.style.width = (100 * labelBox.w / W) + "%";
        b.style.height = (100 * labelBox.h / H) + "%";
        TapAction.bind(b, () => {
          if (frame !== generation || busy())return;
          // The highlight keeps its one-pixel margin; the hit area is tighter.
          const ox = Math.max(Math.ceil(x), labelBox.x - 1);
          const end = Math.min(Math.floor(x + width), labelBox.x + labelBox.w + 1);
          rect(ctx, ox, textY - 1, end - ox, 7 * scale + 2, "#fff");
          text(ctx, cell.label, center, textY, "#000", scale, true, max);
          pending = setTimeout(() => {
            if (frame !== generation)return;
            pending = null;
            rect(ctx, ox, textY - 1, end - ox, 7 * scale + 2, "#000");
            text(ctx, cell.label, center, textY, cell.color || "#fff", scale, true, max);
            cell.action();
          }, flashMs);
        }, true);
        hit.append(b);
      });
    });
  }
  return {render, text, textBounds, resources, base, turnRoster, W, H, cancel, busy, FLASH_MS};
})();
if (typeof module !== "undefined")module.exports = PixelPanel;
