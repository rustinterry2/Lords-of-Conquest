/* Annual economy engine; deterministic, replayable events. */
const Economy = (function economy(Game, LOC) {
  const types = ["gold", "iron", "coal", "timber"], zero = () => Object.fromEntries(types.map(k => [k, 0]));
  const recipes = {
    catapult: {materials: {gold: 10, iron: 10, coal: 10, timber: 10}},
    weapon: {gold: {gold: 2}, materials: {iron: 1, coal: 1}},
    city: {gold: {gold: 4}, materials: {gold: 1, iron: 1, coal: 1, timber: 1}},
    boat: {gold: {gold: 3}, materials: {timber: 3}}
  };
  function init(g) {
    if (!g.economy)g.economy = {events: [], lastHarvest: null};
    return g
  }
  // Keep the static geography once on g.map. Copy only the changing map and
  // player state, including nested boats/resources, at each existing snapshot.
  function mapState(g) {
    return {
      territories: g.territories.map(t => ({owner: t.owner, city: !!t.city, horse: !!t.horse, weapon: !!t.weapon, catapult: !!t.catapult, boats: (t.boats || []).slice()})),
      players: g.players.map(p => ({stockpile: p.stockpile, resources: {...p.resources}}))
    }
  }
  function mapView(g, snapshot) {
    if (!snapshot?.mapState)return g;
    const state = snapshot.mapState;
    return {
      ...g,
      year: snapshot.year,
      phase: "yearend",
      ...(snapshot.annualOrder ? {annualOrder: snapshot.annualOrder.slice()} : {}),
      territories: g.territories.map((t, i) => ({...t, ...state.territories[i], boats: state.territories[i].boats.slice()})),
      players: g.players.map((p, i) => ({...p, ...state.players[i], resources: {...state.players[i].resources}}))
    }
  }
  function snapshot(g, year = g.year) {
    init(g);
    let a = g.economy.snapshots || (g.economy.snapshots = []), values = g.players.map((p, i) => {
      let own = g.territories.filter(t => t.owner === i);
      let catapults = own.filter(t => t.catapult).length, weapons = own.filter(t => t.weapon).length, horses = own.filter(t => t.horse).length, boats = own.reduce((n, t) => n + (t.boats?.length || 0), 0);
      let gold = p.resources.gold || 0, iron = p.resources.iron || 0, coal = p.resources.coal || 0, timber = p.resources.timber || 0;
      return {
        land: own.length,
        cities: own.filter(t => t.city).length,
        military: catapults + weapons + horses + boats,
        catapults,
        weapons,
        horses,
        boats,
        economic: gold + iron + coal + timber,
        gold,
        iron,
        coal,
        timber
      }
    });
    let s = {year, values, mapState: mapState(g), ...(g.annualOrder ? {annualOrder: g.annualOrder.slice()} : {})};
    if (a.at( - 1)?.year === year)a[a.length - 1] = s; else a.push(s);
    return s
  }
  function log(g, e) {
    g.economy.events.push({year: g.year, player: g.activePlayer, ...e});
    return g
  }
  function livingOrder(g, order) {
    return order.filter(p => g.territories.some(t => t.owner === p))
  }
  function yearlyOrder(g) {
    if (g.annualOrder)return livingOrder(g, g.annualOrder);
    // Retain the original rotation for duels and previously recorded games.
    let n = g.order.length, offset = (g.year - 1) % n;
    return livingOrder(g, g.order.slice(offset).concat(g.order.slice(0, offset)))
  }
  function nextYearOrder(g) {
    if (!g.annualOrder)return yearlyOrder({...g, year: g.year + 1});
    if (g.year === 0)return livingOrder(g, g.annualOrder);
    // Advance past the year's original first player, even if eliminated.
    // Remove eliminated seats after rotating so the next survivor isn't skipped.
    return livingOrder(g, g.annualOrder.slice(1).concat(g.annualOrder.slice(0, 1)))
  }
  function advance(g, next) {
    let o = yearlyOrder(g), i = o.indexOf(g.activePlayer);
    if (i<o.length - 1)g.activePlayer = o[i + 1]; else {
      g.phase = next;
      g.activePlayer = o[0]
    }
  }
  function multiplier(g, t) {
    return t.city || t.neighbors.some(id => g.territories[id].owner === t.owner && g.territories[id].city) ? 2: 1
  }
  function harvest(g) {
    if (g.phase !== "production")throw Error("Not production");
    init(g);
    if (!g.economy.snapshots?.length)snapshot(g, 0);
    let p = g.activePlayer, owned = g.territories.filter(t => t.owner === p), income = zero(), horses = [], sources = [], r = LOC.rng(g.map.settings.seed + "|harvest|" + g.year + "|" + p);
    for (let t of owned) {
      if (types.includes(t.resource)) {
        let n = multiplier(g, t);
        income[t.resource] += n;
        sources.push(t.id)
      }
    }
    // One new horse per pasture per year, occupying its own site first, then nearest reachable vacancy.
    for (let t of owned.filter(t => t.resource === "pasture")) {
      let seen = new Set([t.id]), front = [t.id], chosen = - 1;
      while (front.length) {
        let free = front.filter(id => !g.territories[id].horse);
        if (free.length) {
          chosen = free[Math.floor(r() * free.length)];
          break
        }
        let next = [];
        for (let id of front)for (let n of g.territories[id].neighbors)if (!seen.has(n) && g.territories[n].owner === p) {
          seen.add(n);
          next.push(n)
        }
        front = next
      }
      if (chosen>=0) {
        g.territories[chosen].horse = true;
        horses.push(chosen);
        sources.push(t.id)
      }
    }
    for (let k of types)g.players[p].resources[k] += income[k];
    g.economy.lastHarvest = {player: p, year: g.year, income, horses, sources};
    log(g, {type: "harvest", player: p, year: g.year, income: {...income}, horses: horses.length, horseSites: horses.slice()});
    advance(g, "interlude");
    return g
  }
  function cost(g, item, payment) {
    if (!Object.hasOwn(recipes, item) || !["gold", "materials"].includes(payment))return null;
    if (item === "catapult" && g.rules.complexity !== "expert")return null;
    if (item === "boat" && !["advanced", "expert"].includes(g.rules.complexity))return null;
    if (payment === "materials" && g.rules.complexity === "beginner")return null;
    return recipes[item][payment] || null
  }
  function affordable(g, item, payment) {
    let c = cost(g, item, payment);
    return !!c && Object.entries(c).every(([k, v]) => g.players[g.activePlayer].resources[k]>=v)
  }
  function legalBuild(g, id, item, payment, sea = null) {
    let t = g.territories[id];
    if (g.phase !== "development" || !Number.isInteger(id) || !t || t.owner !== g.activePlayer || !affordable(g, item, payment))return false;
    if (item === "boat")return Number.isInteger(sea) && t.seas.includes(sea) && t.boats.length === 0;
    return !t[item]
  }
  function build(g, id, item, payment, sea = null) {
    if (!legalBuild(g, id, item, payment, sea))throw Error("Invalid construction");
    let t = g.territories[id], p = g.players[g.activePlayer];
    for (let [k, v] of Object.entries(cost(g, item, payment)))p.resources[k] -= v;
    if (item === "boat")t.boats.push(sea); else t[item] = true;
    log(g, {type: "build", id, item, payment, sea, player: g.activePlayer, year: g.year});
    return g
  }
  function end(g) {
    if (g.phase !== "development")throw Error("Not development");
    log(g, {type: "end"});
    advance(g, "production");
    return g
  }
  function next(g) {
    if (g.phase !== "interlude")throw Error("Finish production first");
    snapshot(g);
    log(g, {type: "next"});
    if (g.annualOrder)g.annualOrder = nextYearOrder(g);
    g.year++;
    g.phase = "development";
    g.activePlayer = yearlyOrder(g)[0];
    return g
  }
  function choose(g) {
    if (g.phase !== "development")return null;
    let p = g.activePlayer, best = null, score = - Infinity, owned = g.territories.filter(t => t.owner === p), r = g.players[p].resources;
    let fronts = owned.filter(t => !t.catapult && t.neighbors.some(i => g.territories[i].owner !== p));
    let reserve = g.rules.complexity === "expert" && g.year>=4 && fronts.length>0 && owned.some(t => t.city) && types.every(k => r[k]>=10 || owned.some(t => t.resource === k));
    if (g.rules.complexity === "expert" && affordable(g, "catapult", "materials") && fronts.length) {
      let value = t => Math.max(...t.neighbors.filter(i => g.territories[i].owner !== p).map(i => {
        let v = g.territories[i];
        return [v, ...v.neighbors.map(j => g.territories[j]).filter(u => u.owner === v.owner)].reduce((s, u) => s + 1 + 8 * Number(u.city) + 3 * Number(u.weapon) + Number(u.horse) + 10 * Number(u.catapult), 0)
      }));
      let t = fronts.sort((a, b) => value(b) - value(a) || a.id - b.id)[0];
      return {id: t.id, item: "catapult", payment: "materials", sea: null}
    }
    for (let t of owned) {
      let ns = t.neighbors.map(i => g.territories[i]), border = ns.filter(x => x.owner !== p).length, boost = [t, ...ns].filter(x => x.owner === p && types.includes(x.resource) && multiplier(g, x) === 1).length;
      for (let item of ["city", "weapon", "boat"])for (let payment of ["materials", "gold"])for (let sea of item === "boat" ? t.seas: [null]) {
        if (!legalBuild(g, t.id, item, payment, sea))continue;
        if (reserve && Object.entries(cost(g, item, payment)).some(([k, v]) => r[k] - v<10))continue;
        let v = item === "city" ? 12 + boost * 4 + border * .8: item === "weapon" ? 5 + border * 2.5: 2 + border;
        v += payment === "materials" ? 1: 0;
        if (v>score) {
          score = v;
          best = {id: t.id, item, payment, sea}
        }
      }
    }
    return best
  }
  function restore(raw) {
    let g = Game.restore(raw);
    init(g);
    if (!raw.economy)return g;
    let events = raw.economy.events;
    if (!Array.isArray(events) || events.length>100000)throw Error("Invalid economy history");
    for (let e of events) {
      if (e.type === "harvest")harvest(g); else if (e.type === "build")build(g, e.id, e.item, e.payment, e.sea); else if (e.type === "end")end(g); else if (e.type === "next")next(g); else throw Error("Invalid economy event")
    }
    return g
  }
  return {init, snapshot, mapView, harvest, cost, affordable, legalBuild, build, end, next, choose, restore, multiplier, yearlyOrder, nextYearOrder, types};
})(typeof Game !== 'undefined' ? Game : require('./game.js'), typeof LOC !== 'undefined' ? LOC : require('./generator.js'));
if (typeof module !== 'undefined') module.exports = Economy;
