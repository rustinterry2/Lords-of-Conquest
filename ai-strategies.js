/* Shared deterministic AI scoring policies for gameplay and research. */
"use strict";
const ResearchAI = (function(LOC, Game, E, C) {
  const base = {economy: 1, land: 1, defense: 1, risk: 1, city: 1, siege: 1, naval: 1, stock: 1, disrupt: 1, threat: 1, advance: 1, save: 1, pass: 1};
  const profile = (name, w = {}) => ({name, weights: {...base, ...w}});
  const profiles = [{name: "Baseline", baseline: true}, {name: "Random", random: true},
  profile("Economic", {economy: 2.5, city: 1.6, save: .7, risk: 1.3}),
  profile("Expansionist", {land: 2.6, advance: 1.8, risk: .65, city: .8}),
  profile("Defensive", {defense: 3, stock: 2, risk: 1.6, advance: .6}),
  profile("Aggressive", {risk: .35, land: 1.9, advance: 1.5, pass: .35}),
  profile("Conservative", {risk: 2.8, stock: 1.5, pass: 1.3}),
  profile("Siege Master", {siege: 3.3, save: 2.1, advance: 1.9}),
  profile("Naval", {naval: 3.5, advance: 1.4}),
  profile("City Builder", {city: 3.2, economy: 1.4, siege: .6}),
  profile("Disruptor", {stock: 1.1, disrupt: 3, economy: 1.3}),
  profile("Strategic", {threat: 2.8, defense: 1.6, city: 1.8, advance: 1.5, risk: 1.2})];
  const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0);
  const cap = (v, a, b) => Math.max(a, Math.min(b, v));
  function context(g) {
    const p = g.activePlayer, ts = g.territories, own = ts.filter(t => t.owner === p), r = g.players[p].resources, stock = g.players[p].stockpile;
    const front = t => sum(t.neighbors, i => Number(ts[i].owner !== p)), friend = t => sum(t.neighbors, i => Number(ts[i].owner === p));
    const counts = g.players.map(q => ({land: 0, cities: 0}));
    for (let t of ts)if (t.owner>=0) {
      counts[t.owner].land++;
      counts[t.owner].cities += Number(t.city)
    }
    const supply = Object.fromEntries(E.types.map(k => [k, sum(own, t => t.resource === k ? E.multiplier(g, t): 0)]));
    const dist = new Map(), queue = own.filter(t => front(t)>0).map(t => t.id);
    for (let id of queue)dist.set(id, 0);
    for (let j = 0; j<queue.length; j++)for (let id of ts[queue[j]].neighbors)if (ts[id].owner === p && !dist.has(id)) {
      dist.set(id, dist.get(queue[j]) + 1);
      queue.push(id)
    }
    const coastal = (t, sea) => sum(ts, u => Number(u.owner>=0 && u.owner !== p && (sea == null ? t.seas.some(s => u.seas.includes(s)): u.seas.includes(sea))));
    const danger = t => {
      if (!t)return 0;
      let d = C.points(t) + 2 * t.boats.length + sum(t.neighbors, i => ts[i].owner === p ? C.points(ts[i]): 0), best = 0;
      for (let q of g.players) {
        if (q.id === p)continue;
        let a = sum(t.neighbors, i => ts[i].owner === q.id ? C.points(ts[i]) + 20 * Number(ts[i].catapult): 0);
        if (t.seas.length)for (let u of ts)if (u.owner === q.id && u.boats.some(s => t.seas.includes(s)))a = Math.max(a, 2 + Number(u.horse) + 3 * Number(u.weapon) + 20 * Number(u.catapult));
        best = Math.max(best, C.probability(a, d, g.rules.chance))
      }
      return best
    };
    const dangerById = new Map();
    const risk = t => {
      if (!t)return 0;
      if (!dangerById.has(t.id))dangerById.set(t.id, danger(t));
      return dangerById.get(t.id)
    };
    const siege = t => Math.max(0, ...t.neighbors.filter(i => ts[i].owner !== p && ts[i].owner>=0).map(i => sum(C.defendingNetwork(g, i), j => 1 + 5 * Number(ts[j].city) + 2 * Number(ts[j].weapon) + 6 * Number(ts[j].catapult))));
    return {p, ts, own, r, stock, front, friend, counts, supply, dist, coastal, risk, siege}
  }
  function choose(g, policy) {
    if (policy.baseline) {
      if (g.phase === "draft" || g.phase === "stockpile")return Game.choose(g);
      if (g.phase === "development")return E.choose(g);
      if (g.phase === "shipment")return C.chooseShipment(g);
      return C.choose(g)
    }
    const x = context(g), w = policy.adapt ? policy.adapt(g, x): policy.weights || base, {p, ts, own, r, stock, front, friend, counts, supply, dist, coastal, risk, siege} = x;
    const rng = LOC.rng(g.map.settings.seed + "|research|" + g.year + "|" + p + "|" + g.history.length + "|" + (g.economy?.events.length || 0) + "|" + g.phase);
    let candidates = [];
    const add = (a, s) => {
      if (policy.adjustScore)s = policy.adjustScore(g, x, w, a, s);
      if (!Number.isFinite(s))throw Error("Invalid score");
      candidates.push({a, s})
    };
    if (g.phase === "draft" || g.phase === "stockpile") {
      for (let t of ts)if (Game.legal(g, t.id)) {
        let ns = t.neighbors.map(i => ts[i]), en = sum(ns, u => Number(u.owner>=0 && u.owner !== p)), free = sum(ns, u => Number(u.owner<0)), f = friend(t), value = t.resource ? ({gold: 1, pasture: .95, iron: .75, coal: .75, timber: .8}[t.resource] || 0): 0;
        add(t.id, g.phase === "stockpile" ? w.stock * (3 * f - 5 * en - 2 * Number(t.seas.length>0)) + w.defense * 2 * f: w.economy * 9 * value * (1 + 1 / (1 + (supply[t.resource] || 0))) + w.land * (3 * f + free) + w.defense * (2 * f - 2 * en) + w.naval * Number(t.seas.length>0) * 2 + w.disrupt * en * .4)
      }
    } else if (g.phase === "development") {
      add(null, w.pass * 1.2);
      const reserve = g.rules.complexity === "expert" && g.year>=3 && own.some(t => t.city) && own.some(t => front(t) && !t.catapult) && E.types.every(k => r[k]>=10 || supply[k]>0);
      for (let t of own)for (let item of ["city", "weapon", "boat", "catapult"])for (let payment of ["materials", "gold"])for (let sea of item === "boat" ? t.seas: [null]) {
        if (!E.legalBuild(g, t.id, item, payment, sea))continue;
        let cost = E.cost(g, item, payment), border = front(t), boost = sum([t, ...t.neighbors.map(i => ts[i])], u => Number(u.owner === p && E.types.includes(u.resource) && E.multiplier(g, u) === 1));
        let spend = sum(Object.entries(cost), ([k, v]) => v / (1 + supply[k]) * .85);
        let reservePenalty = reserve && item !== "catapult" ? w.save * sum(Object.entries(cost), ([k, v]) => Math.max(0, Math.min(v, 10 - r[k] + v))) * 1.4: 0;
        let s = item === "city" ? w.city * 5 + w.economy * boost * 4 + w.defense * (border + friend(t) * .4):
        item === "weapon" ? w.defense * (2 + border * 1.6 + risk(t) * 2) + w.land * border * .6:
        item === "boat" ? w.naval * (2 + Math.min(8, coastal(t, sea)) * .8) + w.defense * border * .3:
        w.siege * (border ? 12 + siege(t) * .65: 1) + w.advance * (border ? 3: 0);
        if (item === "city" && typeof g.rules.cities === "number" && counts[p].cities<g.rules.cities)s += w.city * 2;
        add({id: t.id, item, payment, sea}, s - spend - reservePenalty + (payment === "materials" ? .4: 0))
      }
    } else if (g.phase === "shipment") {
      for (let a of C.shipments(g)) {
        if (a.kind === "pass") {
          add(a, w.pass * .35);
          continue
        }
        let t = ts[a.to];
        if (a.kind === "stockpile") {
          add(a, w.stock * (risk(ts[stock]) - risk(t)) * 10 + w.defense * (friend(t) - friend(ts[stock])) * .25);
          continue
        }
        let u = ts[a.from], delta = (dist.get(u.id) ?? 20) - (dist.get(t.id) ?? 20), power = a.kind === "weapon" ? 3: a.kind === "horse" ? 1: a.kind === "boat" ? 2: 0;
        let cat = a.kind === "catapult" || a.kind === "horse" && a.catapult != null || a.kind === "boat" && a.catapult;
        let cargoW = a.kind === "horse" ? a.weapon != null: a.kind === "boat" && a.weapon, cargoH = a.kind === "boat" && a.horse;
        power += 3 * Number(cargoW) + Number(cargoH);
        let s = w.advance * (front(t) - front(u)) * .35 + w.defense * (risk(t) - risk(u)) * power * .7 + w.land * delta * .2 * power;
        if (cat) {
          let origin = a.kind === "horse" ? ts[a.catapult]: u;
          s += w.siege * ((dist.get(origin.id) ?? 20) - (dist.get(t.id) ?? 20)) * 2 + w.siege * (siege(t) - siege(origin)) * .3
        }
        if (a.kind === "boat")s += w.naval * (coastal(t, a.sea) - coastal(u, a.sea)) * .2;
        if (a.from === stock)s -= w.stock * .9;
        add(a, s)
      }
    } else if (g.phase === "conquest") {
      add({type: "pass"}, w.pass * .4);
      for (let t of own)if (t.id !== stock)add({type: "relocate", id: t.id}, w.stock * (risk(ts[stock]) - risk(t)) * 7 + w.defense * (friend(t) - friend(ts[stock])) * .2);
      for (let t of ts)if (t.owner>=0 && t.owner !== p)for (let a of C.plans(g, t.id)) {
        if (a.prob<=0)continue;
        let siegeAttack = Boolean(a.catapults?.length), network = siegeAttack ? C.defendingNetwork(g, t.id): [], enemy = counts[t.owner], leader = Math.max(...counts.filter((_, i) => i !== p).map(v => v.cities));
        let gain = 4 * w.land + (t.resource ? w.economy * (2 + 1 / (1 + (supply[t.resource] || 0))): 0) + w.defense * friend(t) * .65;
        if (!siegeAttack)gain += w.city * 9 * Number(t.city) + 3 * Number(t.weapon) + Number(t.horse);
        else gain += w.siege * sum(network, i => 7 * Number(ts[i].city) + 2 * Number(ts[i].weapon) + Number(ts[i].horse) + 8 * Number(ts[i].catapult));
        if (g.players[t.owner].stockpile === t.id)gain += w.disrupt * (5 + Math.min(12, sum(Object.values(g.players[t.owner].resources), v => v) * .25));
        gain += w.threat * (enemy.cities === leader ? 2: 0) + w.threat * (typeof g.rules.cities === "number" && enemy.cities>=g.rules.cities ? 4: 0) + w.land * (enemy.land === 1 ? 8: 0);
        if (a.boat != null)gain += w.naval * .8;
        let loss = 1.5 * Number(a.horse != null) + 4 * Number(a.weapon != null) + 3 * Number(a.boat != null) + 12 * Number(a.catapult != null);
        let advance = a.catapult != null ? w.advance * 2 * Math.max(0, front(t) - front(ts[a.catapult])): 0;
        let score = a.prob * (gain + advance) - (1 - a.prob) * w.risk * (8 + loss) - loss * .14;
        add({type: "attack", ...a}, score)
      }
    } else throw Error("Unexpected phase " + g.phase);
    if (!candidates.length)throw Error("No legal candidates");
    // Research difficulty: independently seeded decision mistakes, never altered battle odds.
    if (policy.randomRate !== undefined && (!Number.isFinite(policy.randomRate) || policy.randomRate<0 || policy.randomRate>1))throw Error("Invalid randomRate");
    const mistake = policy.randomRate>0 && LOC.rng(g.map.settings.seed + "|difficulty|" + g.year + "|" + p + "|" + g.history.length + "|" + (g.economy?.events.length || 0) + "|" + g.phase)()<policy.randomRate;
    if (policy.random || mistake)return candidates[Math.floor(rng() * candidates.length)].a;
    let best = candidates[0];
    for (let a of candidates)if (a.s>best.s)best = a;
    return best.a
  }
  function mutate(parent, name, rng, other = parent) {
    let weights = {};
    for (let k of Object.keys(base)) {
      let a = parent.weights?.[k] ?? 1, b = other.weights?.[k] ?? 1;
      weights[k] = + cap((rng()<.5 ? a: b) * Math.exp((rng() - .5) * 1.1), .15, 5).toFixed(4)
    }
    return profile(name, weights)
  }
  return {profiles, profile, choose, mutate, base};
})(typeof LOC !== "undefined" ? LOC: require("./generator.js"), typeof Game !== "undefined" ? Game: require("./game.js"), typeof Economy !== "undefined" ? Economy: require("./economy.js"), typeof Conquest !== "undefined" ? Conquest: require("./conquest.js"));
if (typeof module !== "undefined")module.exports = ResearchAI;
