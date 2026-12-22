/* Pixel-art postgame report: event-derived totals, annual snapshots and accessible navigation. */
const Postgame = (() => {
  const W = 304, H = 220, gray = "#aaa", yellow = "#d4e57d", white = "#fff", blue = "#334bb0", black = "#000";
  const textBounds = (typeof module !== "undefined" ? require("./pixel-panel.js") : PixelPanel).textBounds;
  const metricKeys = ["land", "military", "economic"], LAST_PAGE = 8;
  const filters = {
    4: [["TERRITORIES", "land"], ["CITIES", "cities"]],
    5: [["ALL", "military"], ["CATAPULTS", "catapults"], ["WEAPONS", "weapons"], ["HORSES", "horses"], ["BOATS", "boats"]],
    6: [["ALL", "economic"], ["GOLD", "gold"], ["IRON", "iron"], ["COAL", "coal"], ["TIMBER", "timber"]]
  };
  function filterKey(page, key) {
    return filters[page]?.some(f => f[1] === key) ? key: metricKeys[page - 4]
  }
  function calibrationFilters(players) {
    return [["ALL", "all"], ...players.map((p, i) => [String(p.name || ["Blue", "Red", "Yellow", "Green", "Purple", "Orange", "White", "Brown"][i]).toUpperCase(), "player:" + i])]
  }
  function selectFilter(state, action, players = []) {
    const key = action.startsWith("filter:") ? action.slice(7): null;
    const options = state.page === 7 ? calibrationFilters(players): ([2, 3].includes(state.page) && players.length>4 ? [["PLAYERS 1-4", "group:0"], ["PLAYERS 5-" + players.length, "group:1"]]: filters[state.page]);
    if (!key || !options?.some(f => f[1] === key))return false;
    (state.filters || (state.filters = {}))[state.page] = key;
    return true
  }
  function chartHistory(g, includeCurrent = false) {
    let hist = g.economy?.snapshots || [];
    if (hist.some(s => s.values.some(v => v.catapults === undefined || v.economic === undefined))) {
      try {
        const C = typeof Conquest !== "undefined" ? Conquest: require("./conquest.js");
        hist = C.restore(g).economy.snapshots || hist
      } catch (e) {/* Legacy aggregate data remains available; missing series are not invented. */}
    }
    if (includeCurrent) {
      // Elimination can happen before year end. Add a report-only snapshot,
      // leaving the ongoing campaign's actual year-end history untouched.
      const E = typeof Economy !== "undefined" ? Economy: require("./economy.js");
      const copy = {...g, economy: {...g.economy, snapshots: hist.slice()}};
      E.snapshot(copy);
      return copy.economy.snapshots
    }
    return hist
  }
  // Use the exact engine probability before the roll, from the selected
  // player's perspective. A defending player wins when the attacker loses.
  // All pools both roles for every battle, including computer-controlled players.
  function calibration(g, playerId = null) {
    let bins = Array.from({length: 10}, (_, i) => ({chance: (i + 1) / 10, attack: {count: 0, wins: 0}, defend: {count: 0, wins: 0}}));
    let missing = 0;
    for (let e of g.economy?.events || []) {
      if (e.type !== "attack")continue;
      let roles = [["attack", e.player, e.prob, e.win], ["defend", e.defender, 1 - e.prob, !e.win]];
      for (let [role, id, prob, win] of roles) {
        if (!g.players[id] || (playerId !== null && id !== playerId))continue;
        if (!Number.isFinite(e.prob) || e.prob<0 || e.prob>1 || typeof e.win !== "boolean") {
          missing++;
          continue
        }
        let bucket = bins[Math.min(10, Math.max(1, Math.round(prob * 10 + 1e-9))) - 1][role];
        bucket.count++;
        bucket.wins += Number(win)
      }
    }
    return {bins, missing}
  }
  function summarize(g, includeCurrent = false) {
    let totals = g.players.map(() => ({
      attacks: 0,
      wins: 0,
      losses: 0,
      landLost: 0,
      sieges: 0,
      citiesDestroyed: 0,
      catapultsLost: 0,
      gold: 0,
      iron: 0,
      coal: 0,
      timber: 0,
      city: 0,
      weapon: 0,
      boat: 0,
      catapult: 0,
      horses: 0
    }));
    for (let e of g.economy?.events || []) {
      let a = totals[e.player];
      if (!a)continue;
      if (e.type === "harvest") {
        for (let k of ["gold", "iron", "coal", "timber"])a[k] += e.income?.[k] || 0;
        a.horses += e.horses || 0
      }
      else if (e.type === "build")a[e.item]++;
      else if (e.type === "attack") {
        a.attacks++;
        a[e.win ? "wins": "losses"]++;
        a.sieges += Number(!!e.catapults?.length);
        a.citiesDestroyed += e.cityDestroyed || 0;
        a.catapultsLost += e.attackerCatapultsLost || 0;
        let d = totals[e.defender];
        if (d) {
          d.landLost += Number(e.win);
          d.catapultsLost += e.defenderCatapultsLost || 0
        }
      }
    }
    let final = g.players.map(p => {
      let own = g.territories.filter(t => t.owner === p.id);
      return {
        land: own.length,
        cities: own.filter(t => t.city).length,
        military: own.reduce((s, t) => s + Number(!!t.horse) + Number(!!t.weapon) + Number(!!t.catapult) + t.boats.length, 0)
      }
    });
    return {
      totals,
      final,
      history: chartHistory(g, includeCurrent),
      calibration: calibration(g),
      calibrationByPlayer: g.players.map((_, i) => calibration(g, i))
    }
  }
  function render(ctx, g, state, map, report) {
    let {page = 0, frame = 6, eliminated = []} = state, players = g.players, abandoned = g.phase === "abandoned", winner = abandoned ? null: players[g.combat?.winner], humanWin = winner?.human, elimination = eliminated.length>0;
    let actions = [], txt = (s, x, y, c = white, scale = 1, center = true, max = 294) => PixelPanel.text(ctx, String(s), x, y, c, scale, center, max), rect = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h)
    }, line = (x, y, w, color = blue) => rect(x, y, w, 1, color);
    function actionLabel(label, center, y, max, action, color = white, selected) {
      txt(label, center, y, color, 1, true, max);
      const {x, w, h} = textBounds(label, center, y, 1, true, max);
      actions.push({label, x, y, w, h, action, ...(typeof selected === "boolean" ? {selected} : {})})
    }
    function button(label, x, y, w, action) {
      actionLabel(label, x + w / 2, y + 7, w - 4, action)
    }
    function header(title, sub) {
      txt(title, 152, 9, yellow, 2, true);
      txt(sub, 152, 29, gray);
      line(6, 42, 292)
    }
    function footer() {
      line(6, 194, 292);
      button("BACK", 6, 196, 74, "back");
      txt((page + 1) + "/" + (LAST_PAGE + 1), 152, 203, gray);
      button("NEXT", 224, 196, 74, "next")
    }
    ctx.imageSmoothingEnabled = false;
    rect(0, 0, W, H, black);
    if (page === 0) {
      if (map)ctx.drawImage(map, 0, 0, 304, 176);
      if (!elimination && humanWin && frame<6 && frame % 2 === 1) {
        ctx.globalAlpha = .75;
        for (let i = 0; i<g.map.grid.length; i++) {
          let t = g.territories[g.map.grid[i]];
          if (t?.owner === winner.id)rect(i % 76 * 4, Math.floor(i / 76) * 4, 4, 4, white)
        }
        ctx.globalAlpha = 1
      }
      if (elimination || !humanWin) {
        ctx.globalAlpha = Math.min(frame, 6) * .11;
        rect(0, 0, W, 176, black);
        ctx.globalAlpha = 1
      }
      if (frame>=6) {
        let color = abandoned ? "#DE8B87": elimination ? players[eliminated[0]].color: winner.color;
        rect(8, 44, 288, 93, color);
        rect(10, 46, 284, 89, black);
        let title = abandoned ? "DEFEAT": elimination ? "ELIMINATED": players.filter(p => p.human).length === 1 ? (humanWin ? "VICTORY!": "DEFEAT") : winner.name.toUpperCase() + " WINS!";
        txt(title, 152, 55, color, 2);
        txt(abandoned ? "YOUR REIGN HAS ENDED": elimination ? eliminated.map(i => players[i].name.toUpperCase()).join(" + ") + " HAS FALLEN": humanWin ? "LORD OF CONQUEST": winner.name.toUpperCase() + " IS LORD OF CONQUEST", 152, 77, white);
        txt(abandoned ? "GAME ENDED EARLY": elimination ? "NO TERRITORIES REMAIN": g.rules.cities === "all" ? "ALL " + g.territories.length + " TERRITORIES CONQUERED": report.final[winner.id].cities + " CITIES CONTROLLED", 152, 93, yellow);
        txt("YEAR " + g.year, 152, 117, gray)
      }
      if (elimination) {
        button("WATCH GAME", 6, 196, 96, "watch");
        button("VIEW STATS", 104, 196, 96, "stats");
        button("NEW GAME", 202, 196, 96, "new")
      }
      else {
        txt("TAP TO VIEW GAME STATS", 152, 189, white);
        button("CONTINUE", 6, 196, 292, "next")
      }
      return actions
    }
    if (page === 1) {
      header(elimination ? "CURRENT STANDINGS": "FINAL STANDINGS", "YEAR " + g.year + (abandoned ? " - ENDED EARLY": ""));
      let xs = [12, 117, 174, 250];
      ["PLAYER", "LAND", "CITIES", "STATUS"].forEach((k, i) => txt(k, xs[i], 52, gray, 1, i !== 0));
      let sorted = players.slice().sort((a, b) => Number(b.id === winner?.id) - Number(a.id === winner?.id) || report.final[b.id].land - report.final[a.id].land || report.final[b.id].cities - report.final[a.id].cities);
      sorted.forEach((p, i) => {
        let compact = players.length>4, y = compact ? 65 + i * 15: 72 + i * 28, v = report.final[p.id];
        txt(p.name, 12, y, p.color, 1, false);
        txt(v.land, 117, y, p.color);
        txt(v.cities, 174, y, p.color);
        txt(abandoned && p.id === g.abandonedBy ? "QUIT": p.id === winner?.id ? "WINNER": v.land ? "ACTIVE": "OUT", 250, y, p.color);
        line(10, y + (compact ? 10: 14), 284, "#333")
      });
      footer();
      return actions
    }
    if (page === 2 || page === 3) {
      let mil = page === 2, metric = mil ? "attacks": "gold", grouped = players.length>4, group = grouped && state.filters?.[page] === "group:1" ? 1: 0;
      // Blue (player 0) is pinned first. Rank every other player before paging.
      let ranked = players.slice().sort((a, b) => Number(b.id === 0) - Number(a.id === 0) || report.totals[b.id][metric] - report.totals[a.id][metric] || a.id - b.id);
      let visible = grouped ? ranked.slice(group * 4, group * 4 + 4): ranked;
      if (grouped) {
        txt(mil ? "MILITARY RECORD": "ECONOMIC RECORD", 152, 9, yellow, 2, true);
        line(6, 42, 292);
        [["PLAYERS 1-4", "group:0"], ["PLAYERS 5-" + players.length, "group:1"]].forEach(([label, key], i) => {
          let x = 32 + i * 120;
          actionLabel(label, x + 60, 29, 294, "filter:" + key, i === group ? white: gray, i === group)
        })
      } else header(mil ? "MILITARY RECORD": "ECONOMIC RECORD", "CAMPAIGN TOTALS - YEAR " + g.year);
      let data = mil ? [["ATTACKS", "attacks"], ["VICTORIES", "wins"], ["DEFEATS", "losses"], ["WIN RATE", "rate"], ["TERRITORIES LOST", "landLost"], ["SIEGE ATTACKS", "sieges"], ["CITIES DESTROYED", "citiesDestroyed"], ["CATAPULTS LOST", "catapultsLost"]]: [["GOLD PRODUCED", "gold"], ["IRON PRODUCED", "iron"], ["COAL PRODUCED", "coal"], ["TIMBER PRODUCED", "timber"], ["CITIES BUILT", "city"], ["WEAPONS BUILT", "weapon"], ["BOATS BUILT", "boat"], ["CATAPULTS BUILT", "catapult"], ["HORSES PRODUCED", "horses"]];
      let left = 120, col = (298 - left) / visible.length;
      visible.forEach((p, i) => txt(p.name, left + col * (i + .5), 48, p.color, 1, true, col - 2));
      data.forEach(([label, k], i) => {
        let y = 61 + i * 14;
        txt(label, 9, y, gray, 1, false, 109);
        visible.forEach((p, j) => {
          let a = report.totals[p.id], v = k === "rate" ? (a.attacks ? Math.round(100 * a.wins / a.attacks) + "%": "-"): a[k];
          txt(v, left + col * (j + .5), y, p.color, 1, true, col - 2)
        });
        line(9, y + 10, 286, "#292929")
      });
      footer();
      return actions
    }
    if (page>=4 && page<=6) {
      let key = filterKey(page, state.filters?.[page]), hist = report.history, options = filters[page];
      let title = ["TERRITORIES & CITIES", "MILITARY UNITS", "ECONOMIC UNITS"][page - 4];
      if (options) {
        txt(title, 152, 9, yellow, 2, true);
        line(6, 42, 292);
        const widths = options.map(([label]) => label.length * 6 + 8), total = widths.reduce((s, n) => s + n, 0);
        let x = (W - total) / 2;
        options.forEach(([label, value], i) => {
          let w = widths[i];
          actionLabel(label, x + w / 2, 29, w - 2, "filter:" + value, value === key ? white: gray, value === key);
          x += w;
        });
      } else header(title, elimination ? "YEAR-END + CURRENT POSITION": abandoned ? "YEAR-END + FINAL POSITION": "YEAR-END HISTORY");
      const observed = hist.flatMap(s => s.values.map(v => v[key]).filter(Number.isFinite));
      let step = Math.max(1, Math.ceil(Math.max(1, ...observed) / 4)), max = step * 4;
      let x0 = Math.max(30, String(max).length * 6 + 6), x1 = 293, y0 = 53, y1 = 159;
      for (let i = 0; i<=4; i++) {
        let y = Math.round(y1 - i * (y1 - y0) / 4);
        line(x0, y, x1 - x0, "#333");
        txt(i * step, x0 - 3 - (String(i * step).length * 6 - 1) / 2, y - 3, gray, 1, true, x0 - 2)
      }
      let last = Math.max(1, ...hist.map(s => s.year));
      for (let i = 0; i<=4; i++) {
        let yr = Math.round(i * last / 4);
        if (i>0 && yr === Math.round((i - 1) * last / 4))continue;
        txt(yr, Math.round(x0 + (x1 - x0) * yr / last), 165, gray)
      }
      for (let p of players) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        let started = false, points = [];
        hist.forEach(s => {
          let v = s.values[p.id]?.[key];
          if (!Number.isFinite(v)) {
            started = false;
            return
          }
          let x = x0 + (x1 - x0) * s.year / last, y = y1 - (y1 - y0) * v / max;
          started ? ctx.lineTo(x, y): ctx.moveTo(x, y);
          started = true;
          points.push([x, y])
        });
        ctx.stroke();
        if (points.length === 1)rect(points[0][0], points[0][1], 2, 2, p.color)
      }
      if (!observed.length)txt("NO HISTORY AVAILABLE", 152, 100, gray);
      if (players.length<=4)players.forEach((p, i) => txt(p.name, 8 + (288 / players.length) * (i + .5), 181, p.color, 1, true, 288 / players.length - 2));
      else for (let i = 0; i<players.length; i++) {
        let row = Math.floor(i / 4), n = Math.min(4, players.length - row * 4), col = i % 4, p = players[i];
        txt(p.name, 8 + 288 / n * (col + .5), 175 + row * 10, p.color, 1, true, 288 / n - 2)
      }
      footer();
      return actions
    }
    if (page === 7) {
      const options = calibrationFilters(players), requested = state.filters?.[7], selected = options.some(f => f[1] === requested) ? requested: "all";
      const twoRows = players.length>4;
      txt("BATTLE CALIBRATION", 152, twoRows ? 4: 9, yellow, 2, true);
      line(6, twoRows ? 46: 42, 292);
      const rows = twoRows ? [options.slice(0, 5), options.slice(5)]: [options];
      rows.forEach((row, j) => {
        const widths = row.map(([label]) => label.length * 6 + 8), total = widths.reduce((s, n) => s + n, 0);
        let x = (W - total) / 2, y = twoRows ? 21 + j * 12: 29;
        row.forEach(([label, key], i) => {
          const w = widths[i];
          actionLabel(label, x + w / 2, y, w - 2, "filter:" + key, key === selected ? white: gray, key === selected);
          x += w
        })
      });
      const id = selected === "all" ? null: Number(selected.slice(7));
      const {bins, missing} = id === null ? report.calibration: (report.calibrationByPlayer?.[id] || calibration(g, id)), attackColor = "#7FD3DE", defendColor = "#E6E78A", x0 = 42, x1 = 299, base = 139, top = 56, group = (x1 - x0) / 10;
      // Tiny fixed-width numerals keep the two battle counts distinct.
      const digits = ["111/101/101/101/111", "010/110/010/010/111", "111/001/111/100/111", "111/001/111/001/111", "101/101/111/001/001", "111/100/111/001/111", "111/100/111/101/111", "111/001/010/010/010", "111/101/111/101/111", "111/101/111/001/111"];
      function countLabel(n, x, y) {
        let s = String(n), start = Math.round(x - (s.length * 4 - 1) / 2);
        for (let j = 0; j<s.length; j++)digits[Number(s[j])].split("/").forEach((row, dy) => {
          for (let dx = 0; dx<3; dx++)if (row[dx] === "1")rect(start + j * 4 + dx, y + dy, 1, 1, white)
        })
      }
      for (let n = 0; n<=100; n += 25) {
        let y = Math.round(base - (base - top) * n / 100);
        line(x0, y, x1 - x0, "#333");
        txt(n + "%", 25, y - 3, gray, 1, true, 28)
      }
      ctx.save();
      ctx.translate(3, (base + top) / 2);
      ctx.rotate( - Math.PI / 2);
      txt("Actual Results", 0, 0, gray);
      ctx.restore();
      let labels = [];
      bins.forEach((b, i) => {
        let x = x0 + i * group, center = x + group / 2;
        for (let [j, k, color] of [[0, "attack", attackColor], [1, "defend", defendColor]]) {
          let a = b[k], bx = Math.round(x + 2 + j * 11);
          if (!a.count)continue;
          let height = Math.round((base - top) * a.wins / a.count);
          rect(bx, base - Math.max(1, height), 9, Math.max(1, height), color);
          labels.push({n: a.count, x: bx + 4.5, y: base - Math.max(1, height) - 7 - (a.count>=1000 && j === 0 ? 6: 0)})
        }
        txt(i + 1, center, 145, gray, 1, true, 24)
      });
      // Dashed nominal-probability diagonal, clipped to the chart area.
      for (let x = Math.round(x0 + group / 2); x<=x1 - group / 2; x++) {
        let t = (x - (x0 + group / 2)) / (9 * group), y = Math.round(base - (base - top) * (.1 + .9 * t));
        if ((x - x0) % 6<3)rect(x, y, 1, 1, yellow)
      }
      for (let a of labels)countLabel(a.n, a.x, a.y);
      txt("Chances of player winning out of 10", (x0 + x1) / 2, 155, gray, 1, true, x1 - x0);
      rect(21, 166, 7, 7, attackColor);
      txt("ATTACK", 32, 166, white, 1, false);
      rect(91, 166, 7, 7, defendColor);
      txt("DEFEND", 102, 166, white, 1, false);
      rect(163, 169, 4, 1, yellow);
      rect(169, 169, 4, 1, yellow);
      txt("EXPECTED", 177, 166, gray, 1, false);
      txt("COUNTS ABOVE BARS", 152, 178, gray);
      if (missing)txt(missing + " MISSING ODDS OMITTED", 152, 186, gray);
      else if (!bins.some(b => b.attack.count || b.defend.count))txt("NO BATTLES", 152, 186, gray);
      footer();
      return actions
    }
    if (elimination) {
      header("CAMPAIGN IN PROGRESS", "YEAR " + g.year);
      txt("ELIMINATED", 152, 66, players[eliminated[0]].color, 2);
      txt(eliminated.map(i => players[i].name.toUpperCase()).join(" + "), 152, 99, white);
      txt("NO TERRITORIES REMAIN", 152, 114, yellow);
      button("RETURN TO ELIMINATION", 6, 143, 292, "return");
      button("WATCH GAME", 6, 169, 145, "watch");
      button("NEW GAME", 153, 169, 145, "new");
      line(6, 194, 292);
      button("BACK", 6, 196, 90, "back");
      return actions
    }
    header(abandoned ? "CAMPAIGN ENDED": "CAMPAIGN COMPLETE", "YEAR " + g.year);
    let subject = abandoned ? players[g.abandonedBy]: winner;
    txt(abandoned ? "DEFEAT": winner.name.toUpperCase() + " WINS", 152, 66, abandoned ? "#DE8B87": winner.color, 2);
    txt(report.final[subject.id].land + " / " + g.territories.length + " TERRITORIES", 152, 99, white);
    txt(report.final[subject.id].cities + " CITIES", 152, 114, white);
    button("VIEW FINAL MAP", 6, 143, 292, "map");
    button("NEW GAME", 6, 169, 292, "new");
    line(6, 194, 292);
    button("BACK", 6, 196, 90, "back");
    return actions
  }
  return {summarize, render, calibration, LAST_PAGE, selectFilter}
})();
if (typeof module !== "undefined")module.exports = Postgame;
