/* Pure game setup engine. No DOM dependencies. */
const Game = (function gameEngine(LOC) {
  const colors = ["#7FD3DE", "#DE8B87", "#E6E78A", "#94E089", "#B478CE", "#D28A48", "#EEEEEE", "#8C583A"], names = ["Blue", "Red", "Yellow", "Green", "Purple", "Orange", "White", "Brown"];
  const handicaps = [[0, 0, 4], [0, 0, 0], [1, 0, 2], [1, 0, 0], [0, 1, 0], [0, 1, - 2], [1, 1, 0], [1, 1, - 2], [1, 1, - 4]];
  const allowed = ["gold", "pasture", "iron", "coal", "timber"];
  function rules(o) {
    let r = {
      humans: 1,
      computers: 1,
      complexity: "beginner",
      startingTerritories: "selected",
      difficulty: 5,
      chance: "medium",
      cities: 3,
      speed: "medium",
      sound: false,
      ...o
    };
    if (!Number.isInteger(r.humans) || r.humans<1 || !Number.isInteger(r.computers) || r.computers<0 || r.humans + r.computers<2 || r.humans + r.computers>8 || !["beginner", "intermediate", "advanced", "expert"].includes(r.complexity) || !Number.isInteger(r.difficulty) || r.difficulty<1 || r.difficulty>9 || !["low", "medium", "high"].includes(r.chance) || ![3, 4, 5, 6, "all"].includes(r.cities) || !["random", "selected"].includes(r.startingTerritories) || !["slow", "medium", "fast", "very fast"].includes(r.speed) || typeof r.sound !== "boolean")throw Error("Invalid game options");
    return r
  }
  function prepare(input, r) {
    let m = LOC.validate(input);
    if (r.complexity === "beginner") {
      if (m.resourceLayout === LOC.RESOURCE_LAYOUT || m.resourceLayout === "nonadjacent-v1") {
        // The preview may already be a beginner allocation. Keep it exactly
        // as displayed, including on save replay.
        if (m.territories.some(t => t.resource && t.resource !== "gold" && t.resource !== "pasture"))LOC.assignResources(m, m.settings.abundance, m.settings.seed + "|beginner|" + (m.resourceSeed || ""), ["gold", "pasture"]);
        return m
      }
      // Preserve historical layouts in old saves and imported legacy maps.
      let rand = LOC.rng(m.settings.seed + "|beginner|" + (m.resourceSeed || ""));
      m.territories.forEach(t => {
        if (t.resource && t.resource !== "gold" && t.resource !== "pasture")t.resource = rand()<.5 ? "gold": "pasture"
      });
      let sites = m.territories.filter(t => t.resource);
      if (sites.length>=2) {
        if (!sites.some(t => t.resource === "gold"))sites[0].resource = "gold";
        if (!sites.some(t => t.resource === "pasture"))sites[sites.length - 1].resource = "pasture"
      }
    }
    return m
  }
  // Shuffle each resource class independently. Everyone receives its floor share;
  // distribute the remainder to distinct players with the fewest territories so far.
  // Including barren land gives a difference of at most one for every resource AND total land.
  function balancedDeal(m, n) {
    const rand = LOC.rng(m.settings.seed + "|starting-territories|" + (m.resourceSeed || ""));
    function shuffle(a) {
      for (let i = a.length - 1; i>0; i--) {
        let j = Math.floor(rand() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]]
      }
      return a
    }
    const hands = Array.from({length: n}, () => []), ids = Array.from({length: n}, (_, i) => i);
    for (let kind of shuffle([...allowed, null])) {
      let group = shuffle(m.territories.filter(t => t.resource === kind).map(t => t.id)), base = Math.floor(group.length / n);
      for (let p of shuffle(ids.slice()))for (let j = 0; j<base; j++)hands[p].push(group.pop());
      let order = shuffle(ids.slice()).sort((a, b) => hands[a].length - hands[b].length);
      for (let p of order.slice(0, group.length))hands[p].push(group.pop());
    }
    return hands.map(shuffle);
  }
  function create(input, options, autoAssign = true, legacyOrder = false) {
    let r = rules(options), m = prepare(input, r), n = r.humans + r.computers;
    let duel = r.humans === 1 && r.computers === 1, [first, attack, extra] = duel ? handicaps[r.difficulty - 1]: [0, 0, 0];
    let order = Array.from({length: n}, (_, i) => (first + i) % n), quotas = Array(n).fill(Math.floor(m.territories.length / n));
    // Shuffle once per new multiplayer map, independently of its resource deal.
    // A seeded permutation keeps campaign replays and AI research reproducible.
    const rotateSurvivors = n >= 3 && !legacyOrder;
    if (rotateSurvivors) {
      const rand = LOC.rng(m.settings.seed + "|turn-order|" + n);
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]]
      }
      attack = order[0]
    }
    for (let i = 0; i<m.territories.length % n; i++)quotas[order[i]]++;
    let hands = r.startingTerritories === "random" ? balancedDeal(m, n): null;
    if (hands)quotas = hands.map(a => a.length); else if (duel) {
      quotas[0] += extra / 2;
      quotas[1] -= extra / 2
    }
    let players = Array.from({length: n}, (_, id) => ({id, name: names[id], color: colors[id], human: id<r.humans, stockpile: null, resources: {gold: 0, iron: 0, coal: 0, timber: 0}}));
    let territories = m.territories.map(t => ({...t, owner: - 1, horse: false, weapon: false, city: false, catapult: false, boats: []}));
    let g = {
      version: 2,
      rules: r,
      map: m,
      territories,
      players,
      order,
      ...(rotateSurvivors ? {annualOrder: order.slice()} : {}),
      quotas,
      firstAttackPlayer: attack,
      activePlayer: order[0],
      year: 1,
      phase: "draft",
      history: []
    };
    if (hands && autoAssign)while (g.phase === "draft")move(g, hands[g.activePlayer].pop());
    return g
  }
  function counts(g) {
    let c = g.players.map(() => 0);
    for (let t of g.territories)if (t.owner>=0)c[t.owner]++;
    return c
  }
  function legal(g, id) {
    if (!Number.isInteger(id) || id<0 || id>=g.territories.length)return false;
    let t = g.territories[id];
    return g.phase === "draft" ? t.owner === - 1: g.phase === "stockpile" ? t.owner === g.activePlayer && g.players[g.activePlayer].stockpile === null: false
  }
  function move(g, id) {
    if (!legal(g, id))throw Error("Invalid selection");
    let p = g.activePlayer;
    g.history.push({phase: g.phase, player: p, territory: id});
    if (g.phase === "draft") {
      g.territories[id].owner = p;
      let c = counts(g);
      if (c.every((v, i) => v === g.quotas[i])) {
        g.phase = "stockpile";
        g.activePlayer = g.order[0]
      } else {
        let i = g.order.indexOf(p);
        for (let j = 1; j<=g.order.length; j++) {
          let next = g.order[(i + j) % g.order.length];
          if (c[next]<g.quotas[next]) {
            g.activePlayer = next;
            break
          }
        }
      }
    } else {
      g.players[p].stockpile = id;
      let next = g.order.find(i => g.players[i].stockpile === null);
      if (next === undefined) {
        g.phase = "production";
        g.activePlayer = g.order[0]
      } else g.activePlayer = next
    }
    return g
  }
  function choose(g) {
    let p = g.activePlayer, r = LOC.rng(g.map.settings.seed + "|AI|" + g.history.length + "|" + p), hasBoats = ["advanced", "expert"].includes(g.rules.complexity);
    let own = g.territories.filter(t => t.owner === p), resourceCounts = {};
    own.forEach(t => {
      if (t.resource)resourceCounts[t.resource] = (resourceCounts[t.resource] || 0) + 1
    });
    let best = - Infinity, id = - 1;
    for (let t of g.territories) {
      if (!legal(g, t.id))continue;
      let ns = t.neighbors.map(i => g.territories[i]), friendly = ns.filter(x => x.owner === p).length, enemy = ns.filter(x => x.owner>=0 && x.owner !== p).length, free = ns.filter(x => x.owner === - 1), degree = Math.max(1, ns.length), s;
      if (g.phase === "stockpile") {
        s = 6 * friendly - 9 * enemy + 3 * friendly / degree - (hasBoats && t.seas.length ? 3: 0) + r() * .1
      } else {
        let value = {gold: 1, pasture: .95, iron: .72, coal: .72, timber: hasBoats ? .78: .45}[t.resource] || 0;
        let diversity = t.resource ? 1 / (1 + (resourceCounts[t.resource] || 0) * .3): 0;
        s = 35 * value * (.65 + .35 * diversity) + 30 * Math.min(friendly / 2, 1) + 20 * (own.length ? (friendly + free.length * .35) / degree: (1 - Math.abs(degree - 4) / Math.max(4, degree))) - 12 * enemy / degree + 10 * free.filter(x => x.resource).length / degree + 5 * (hasBoats && t.seas.length ? 1: 0) + r() * 1.5
      }
      if (s>best) {
        best = s;
        id = t.id
      }
    }
    if (id<0)throw Error("No legal computer selection");
    return id
  }
  function restore(raw) {
    if (!raw || raw.version !== 2 || !Array.isArray(raw.history) || raw.history.length>58)throw Error("Invalid saved game");
    // Old histories must replay their original seat-based turn order.
    let g = create(raw.map, raw.rules, false, !Array.isArray(raw.annualOrder));
    if (raw.history.length>g.territories.length + g.players.length)throw Error("Invalid saved game");
    for (let h of raw.history) {
      if (g.phase !== h.phase || g.activePlayer !== h.player)throw Error("Invalid game history");
      move(g, h.territory)
    }
    return g
  }
  return {create, move, legal, choose, counts, restore, rules, prepare, handicaps};
})(typeof LOC !== 'undefined' ? LOC : require('./generator.js'));
if (typeof module !== 'undefined') module.exports = Game;
