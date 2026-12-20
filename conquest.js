/* Deterministic land conquest engine. */
const Conquest = (function conquest(Game, Economy, LOC) {
  const points = t => 1 + (t.horse ? 1: 0) + (t.weapon ? 3: 0) + (t.city ? 2: 0);
  const live = g => g.players.filter(p => g.territories.some(t => t.owner === p.id)).map(p => p.id);
  function order(g) {
    if (g.annualOrder)return Economy.yearlyOrder(g);
    let n = g.players.length, first = (g.firstAttackPlayer + g.year - 1) % n;
    return Array.from({length: n}, (_, i) => (first + i) % n).filter(p => live(g).includes(p))
  }
  function record(g, e) {
    Economy.init(g);
    g.economy.events.push({year: g.year, player: g.activePlayer, ...e})
  }
  function begin(g) {
    if (g.phase !== "interlude" && g.phase !== "shipment")throw Error("Production not complete");
    g.combat = {order: order(g), used: 0, last: null, winner: null};
    g.phase = "conquest";
    g.activePlayer = g.combat.order[0];
    record(g, {type: "conquest"});
    return g
  }
  function probability(a, d, chance) {
    if (a<=0)return 0;
    if (chance === "low")return a>=d ? 1: 0;
    if (chance === "medium") {
      const attack = a ** 3, defense = d ** 3;
      return attack / (attack + defense)
    }
    return a / (a + d)
  }
  // Shared battle-strength primitives. These are also used by the read-only
  // scouting inspector, independent of turn, chance, or optional cargo.
  function adjacentOwned(g, id, owner) {
    return g.territories[id].neighbors.filter(n => g.territories[n].owner === owner)
  }
  function landStrength(g, ids) {
    return ids.reduce((sum, n) => sum + points(g.territories[n]), 0)
  }
  function defenseStrength(g, id) {
    const t = g.territories[id];
    return points(t) + 2 * t.boats.length + landStrength(g, adjacentOwned(g, id, t.owner))
  }
  const siegeStrength = sources => 20 * sources.length;
  function forceCount(g, id) {
    const t = g.territories[id];
    if (!Number.isInteger(id) || !t || t.owner < 0) return null;
    const opponents = [...new Set(t.neighbors.map(n => g.territories[n].owner)
      .filter(owner => owner >= 0 && owner !== t.owner))].sort((a, b) => a - b);
    return {
      defender: t.owner,
      defense: defenseStrength(g, id),
      attackers: opponents.map(player => ({
        player,
        attack: landStrength(g, adjacentOwned(g, id, player)) +
          siegeStrength(catapultSources(g, id, player))
      }))
    }
  }
  function landPlans(g, id) {
    let t = g.territories[id], p = g.activePlayer;
    if (g.phase !== "conquest" || !Number.isInteger(id) || !t || t.owner === p || t.owner<0)return [];
    let adj = adjacentOwned(g, id, p);
    if (!adj.length)return [];
    let hs = [null], ws = [null], paths = new Map();
    for (let n of adj) {
      let u = g.territories[n];
      if (u.horse) {
        hs.push(n);
        paths.set(n, [n])
      }
      if (u.weapon)ws.push(n)
    }
    for (let n of adj)for (let v of g.territories[n].neighbors) {
      let u = g.territories[v];
      if (u.owner === p && u.horse && !adj.includes(v)) {
        if (!paths.has(v)) {
          hs.push(v);
          paths.set(v, [])
        }
        paths.get(v).push(n)
      }
    }
    let out = [];
    for (let h of hs) {
      let wset = new Set(ws);
      if (h !== null && g.territories[h].weapon)wset.add(h);
      for (let w of wset) {
        let a = landStrength(g, adj) + (h !== null && !adj.includes(h) ? 1: 0) + (w !== null && !adj.includes(w) ? 3: 0);
        let d = defenseStrength(g, id);
        out.push({id, horse: h, weapon: w, attack: a, defense: d, prob: probability(a, d, g.rules.chance)})
      }
    }
    return out
  }
  function basePlans(g, id) {
    let out = landPlans(g, id), t = g.territories[id], p = g.activePlayer;
    if (g.phase !== "conquest" || !Number.isInteger(id) || !t || t.owner === p || t.owner<0 || !["advanced", "expert"].includes(g.rules.complexity))return out;
    let adj = adjacentOwned(g, id, p), base = landStrength(g, adj), d = defenseStrength(g, id);
    for (let u of g.territories.filter(t => t.owner === p))for (let sea of new Set(u.boats)) {
      if (!t.seas.includes(sea))continue;
      for (let h of u.horse ? [null, u.id]: [null])for (let w of u.weapon ? [null, u.id]: [null]) {
        let a = base + 2 + (h !== null && !adj.includes(h) ? 1: 0) + (w !== null && !adj.includes(w) ? 3: 0);
        out.push({id, horse: h, weapon: w, boat: u.id, sea, attack: a, defense: d, prob: probability(a, d, g.rules.chance)})
      }
    }
    return out
  }
  function catapultSources(g, id, player = g.activePlayer) {
    return g.rules.complexity === "expert" ? (g.territories[id]?.neighbors || []).filter(i => g.territories[i].owner === player && g.territories[i].catapult): []
  }
  function defendingNetwork(g, id) {
    let t = g.territories[id];
    return [id, ...t.neighbors.filter(i => g.territories[i].owner === t.owner)]
  }
  function plans(g, id) {
    let out = basePlans(g, id), sources = catapultSources(g, id);
    return out.flatMap(a => {
      let eligible = sources.slice();
      if (g.rules.complexity === "expert")for (let source of [a.boat, a.horse])if (source != null && g.territories[source].catapult && !eligible.includes(source))eligible.push(source);
      if (!eligible.length)return [a];
      return [null, ...eligible].map(catapult => {
        let support = sources.slice();
        if (catapult !== null && !support.includes(catapult))support.push(catapult);
        let attack = a.attack + siegeStrength(support);
        return {...a, catapult, catapults: support, attack, prob: probability(attack, a.defense, g.rules.chance)}
      })
    })
  }
  function getPlan(g, id, horse = null, weapon = null, boat = null, sea = null, catapult = null) {
    return plans(g, id).find(a => a.horse === horse && a.weapon === weapon && (a.boat ?? null) === boat && (a.sea ?? null) === sea && (a.catapult ?? null) === catapult) || null
  }
  function bestStock(g, p) {
    let owned = g.territories.filter(t => t.owner === p), score = t => t.neighbors.reduce((s, n) => s + (g.territories[n].owner === p ? 3: - 5), 0) + (t.city ? 2: 0) + (t.weapon ? 3: 0) + (t.horse ? 1: 0);
    return owned.sort((a, b) => score(b) - score(a) || a.id - b.id)[0]?.id ?? null
  }
  function victory(g, yearEnd) {
    // All mode is total territorial conquest, irrespective of city count.
    if (g.rules.cities === "all") {
      let owner = g.territories[0]?.owner;
      return Number.isInteger(owner) && owner>=0 && g.territories.every(t => t.owner === owner) ? owner: null
    }
    let alive = live(g);
    if (alive.length === 1)return alive[0];
    if (!yearEnd)return null;
    let cities = g.players.map(p => g.territories.filter(t => t.owner === p.id && t.city).length), max = Math.max(...cities);
    return max>=g.rules.cities && cities.filter(n => n === max).length === 1 ? cities.indexOf(max): null
  }
  function finish(g) {
    let w = victory(g, false);
    if (w !== null) {
      g.combat.winner = w;
      g.phase = "victory";
      Economy.snapshot(g);
      return
    }
    let next = g.combat.order.slice(g.combat.order.indexOf(g.activePlayer) + 1).find(p => live(g).includes(p));
    g.combat.used = 0;
    if (next !== undefined) {
      g.activePlayer = next;
      return
    }
    w = victory(g, true);
    g.combat.winner = w;
    g.phase = w === null ? "yearend": "victory";
    Economy.snapshot(g)
  }
  function attack(g, id, horse = null, weapon = null, boat = null, sea = null, catapult = null) {
    return resolveAttack(g, id, horse, weapon, boat, sea, catapult)
  }
  function resolveAttack(g, id, horse, weapon, boat, sea, catapult, recordedCertain = false) {
    let a = getPlan(g, id, horse, weapon, boat, sea, catapult);
    // Older Medium campaigns recorded guaranteed wins for stronger attackers.
    // Honor those historical rolls on replay, without changing new battles.
    if (a && recordedCertain && g.rules.chance === "medium" && a.attack > a.defense)a.prob = 1;
    if (!a || a.prob<=0 || g.combat.used>=2)throw Error("Illegal attack");
    let p = g.activePlayer, t = g.territories[id], def = t.owner, hadCatapult = !!t.catapult, stockpileBefore = g.players[def].stockpile, targetBefore = {city: t.city, horse: t.horse, weapon: t.weapon, catapult: t.catapult, boats: t.boats.slice()};
    let rng = LOC.rng(g.map.settings.seed + "|battle|" + g.year + "|" + g.economy.events.length + "|" + p + "|" + id), win = rng()<a.prob, loot = {};
    if (boat !== null) {
      let b = g.territories[boat].boats;
      b.splice(b.indexOf(sea), 1)
    }
    if (horse !== null)g.territories[horse].horse = false;
    if (weapon !== null)g.territories[weapon].weapon = false;
    let catapults = a.catapults || [], destroyed = [];
    if (catapults.length) {
      if (win) {
        for (let i of defendingNetwork(g, id)) {
          let u = g.territories[i], items = ["weapon", "horse", "city", "catapult"].filter(k => u[k]);
          for (let k of items)u[k] = false;
          if (items.length)destroyed.push({id: i, items})
        }
      }
    }
    if (catapult !== null) {
      g.territories[catapult].catapult = false;
      if (win)t.catapult = true
    }
    if (win) {
      if (!catapults.length)t.catapult = false;
      t.owner = p;
      if (boat !== null)t.boats = [sea];
      if (horse !== null)t.horse = true;
      if (weapon !== null)t.weapon = true;
      if (g.players[def].stockpile === id) {
        for (let k of Economy.types) {
          let n = g.players[def].resources[k];
          loot[k] = n;
          g.players[p].resources[k] += n;
          g.players[def].resources[k] = 0
        }
        g.players[def].stockpile = bestStock(g, def)
      }
    }
    g.combat.used++;
    g.combat.last = {player: p, defender: def, ...a, win, loot, ...(catapults.length ? {destroyed}: {}), year: g.year};
    record(g, {
      type: "attack",
      id,
      horse,
      weapon,
      player: p,
      defender: def,
      win,
      prob: a.prob,
      year: g.year,
      attack: a.attack,
      defense: a.defense,
      loot: {...loot},
      destroyed: destroyed.map(u => ({id: u.id, items: u.items.slice()})),
      targetBefore,
      targetAfter: {city: t.city, horse: t.horse, weapon: t.weapon, catapult: t.catapult, boats: t.boats.slice()},
      ...(win && stockpileBefore === id ? {stockpileCaptured: true, stockpileAfter: g.players[def].stockpile}: {}),
      eliminated: win && !g.territories.some(u => u.owner === def),
      cityDestroyed: destroyed.filter(x => x.items.includes("city")).length,
      defenderCatapultsLost: catapults.length ? destroyed.filter(x => x.items.includes("catapult")).length: Number(win && hadCatapult),
      attackerCatapultsLost: Number(!win && catapult !== null),
      ...(boat !== null ? {boat, sea}: {}),
      ...(catapults.length ? {catapults: catapults.slice(), catapult}: {})
    });
    if (!win || g.combat.used>=2 || victory(g, false) !== null)finish(g);
    return g
  }
  function relocate(g, id) {
    if (g.phase !== "conquest" || !Number.isInteger(id) || g.territories[id]?.owner !== g.activePlayer || g.players[g.activePlayer].stockpile === id)throw Error("Invalid stockpile location");
    let from = g.players[g.activePlayer].stockpile;
    g.players[g.activePlayer].stockpile = id;
    record(g, {type: "relocate", id, from});
    finish(g);
    return g
  }
  function pass(g) {
    if (g.phase !== "conquest")throw Error("Not conquest");
    record(g, {type: "pass"});
    finish(g);
    return g
  }
  function next(g) {
    if (g.phase !== "yearend")throw Error("Conquest not complete");
    g.phase = "interlude";
    Economy.next(g);
    return g
  }
  function choose(g) {
    let p = g.activePlayer, best = null, value = 0;
    for (let t of g.territories) {
      if (t.owner === p)continue;
      for (let a of plans(g, t.id)) {
        if (!a.prob)continue;
        let gain = 4 + (t.resource ? 3: 0) + (t.city ? 12: 0) + (t.weapon ? 3: 0) + (t.horse ? 1: 0) + (g.players[t.owner].stockpile === t.id ? 8: 0);
        let n = a.catapults?.length || 0;
        if (n) {
          gain = 4 + (t.resource ? 3: 0) + (g.players[t.owner].stockpile === t.id ? 8: 0) + defendingNetwork(g, t.id).reduce((s, i) => {
            let u = g.territories[i];
            return s + 10 * Number(u.city) + 3 * Number(u.weapon) + Number(u.horse) + 12 * Number(u.catapult)
          }, 0)
        }
        let loss = (a.horse !== null ? 1.5: 0) + (a.weapon !== null ? 4: 0) + (a.boat != null ? 3: 0) + (a.catapult != null ? 12: 0);
        let support = t.neighbors.filter(n => g.territories[n].owner === p).length;
        let advanceValue = 0;
        if (a.catapult != null) {
          let source = g.territories[a.catapult], front = u => u.neighbors.filter(i => i !== t.id && g.territories[i].owner !== p).length;
          advanceValue = 4 * Math.max(0, front(t) - front(source))
        }
        let score = a.prob * (gain + support * .6 + advanceValue) - (1 - a.prob) * (9 + loss) - loss * .18;
        if (score>value) {
          value = score;
          best = a
        }
      }
    }
    if (best)return {type: "attack", ...best};
    let old = g.players[p].stockpile, id = bestStock(g, p);
    if (id !== null && old !== id && g.territories[old]?.neighbors.some(n => g.territories[n].owner !== p) && g.territories[id].neighbors.every(n => g.territories[n].owner === p))return {type: "relocate", id};
    return {type: "pass"}
  }
  function beginShipment(g) {
    if (g.phase !== "interlude")throw Error("Production not complete");
    g.shipment = {order: Economy.yearlyOrder(g), last: null};
    g.phase = "shipment";
    g.activePlayer = g.shipment.order[0];
    record(g, {type: "shipment"});
    return g
  }
  function shipments(g) {
    if (g.phase !== "shipment")return [];
    let p = g.activePlayer, own = g.territories.filter(t => t.owner === p), out = [{kind: "pass"}], old = g.players[p].stockpile;
    for (let t of own)if (t.id !== old)out.push({kind: "stockpile", to: t.id});
    if (g.rules.complexity !== "expert")return out;
    for (let u of own) {
      let near = u.neighbors.filter(i => g.territories[i].owner === p);
      for (let v of near)if (u.catapult && !g.territories[v].catapult)out.push({kind: "catapult", from: u.id, to: v});
      for (let v of near)if (u.weapon && !g.territories[v].weapon)out.push({kind: "weapon", from: u.id, to: v});
      if (u.horse) {
        let routes = near.map(v => [v]);
        for (let mid of near)for (let v of g.territories[mid].neighbors)if (v !== u.id && g.territories[v].owner === p)routes.push([mid, v]);
        for (let path of routes) {
          let to = path[path.length - 1], t = g.territories[to];
          if (t.horse)continue;
          let pickup = [u.id, ...path.slice(0, - 1)], weapons = [null, ...(!t.weapon ? pickup.filter(i => g.territories[i].weapon): [])], cats = [null, ...(!t.catapult ? pickup.filter(i => g.territories[i].catapult): [])];
          for (let w of weapons)for (let cat of cats)out.push({kind: "horse", from: u.id, to, via: path.length === 2 ? path[0]: null, weapon: w, ...(cat !== null ? {catapult: cat}: {})})
        }
      }
      for (let sea of new Set(u.boats))for (let t of own)if (t.id !== u.id && t.boats.length === 0 && t.seas.includes(sea))for (let h of u.horse && !t.horse ? [false, true]: [false])for (let w of u.weapon && !t.weapon ? [false, true]: [false])for (let cat of u.catapult && !t.catapult ? [false, true]: [false])out.push({kind: "boat", from: u.id, to: t.id, sea, horse: h, weapon: w, ...(cat ? {catapult: true}: {})});
    }
    return out
  }
  function ship(g, a) {
    let valid = shipments(g).find(x => JSON.stringify(x) === JSON.stringify(a));
    if (!valid)throw Error("Invalid shipment");
    let p = g.activePlayer, u = g.territories[a.from], t = g.territories[a.to];
    let stockpileFrom = g.players[p].stockpile;
    if (a.kind === "stockpile")g.players[p].stockpile = a.to;
    if (a.kind === "catapult") {
      u.catapult = false;
      t.catapult = true
    }
    if (a.kind === "weapon") {
      u.weapon = false;
      t.weapon = true
    }
    if (a.kind === "horse") {
      u.horse = false;
      t.horse = true;
      if (a.weapon !== null) {
        g.territories[a.weapon].weapon = false;
        t.weapon = true
      }
      if (a.catapult != null) {
        g.territories[a.catapult].catapult = false;
        t.catapult = true
      }
    }
    if (a.kind === "boat") {
      u.boats.splice(u.boats.indexOf(a.sea), 1);
      t.boats.push(a.sea);
      if (a.horse) {
        u.horse = false;
        t.horse = true
      }
      if (a.weapon) {
        u.weapon = false;
        t.weapon = true
      }
      if (a.catapult) {
        u.catapult = false;
        t.catapult = true
      }
    }
    g.shipment.last = {player: p, ...a};
    record(g, {type: "ship", action: a, ...(a.kind === "stockpile" ? {from: stockpileFrom}: {})});
    let next = g.shipment.order[g.shipment.order.indexOf(p) + 1];
    if (next !== undefined)g.activePlayer = next; else begin(g);
    return g
  }
  function chooseShipment(g) {
    let p = g.activePlayer, old = g.players[p].stockpile, owned = g.territories.filter(t => t.owner === p), risk = t => {
      let best = 0;
      for (let q of live(g)) {
        if (q === p)continue;
        let a = t.neighbors.filter(n => g.territories[n].owner === q).reduce((s, n) => s + points(g.territories[n]) + (g.territories[n].catapult ? 20: 0), 0);
        if (["advanced", "expert"].includes(g.rules.complexity)) {
          for (let u of g.territories.filter(x => x.owner === q))if (u.boats.some(sea => t.seas.includes(sea))) {
            a = Math.max(a, 2 + (u.horse ? 1: 0) + (u.weapon ? 3: 0) + (u.catapult ? 20: 0))
          }
        }
        let d = points(t) + 2 * t.boats.length + t.neighbors.filter(n => g.territories[n].owner === p).reduce((s, n) => s + points(g.territories[n]), 0);
        best = Math.max(best, probability(a, d, g.rules.chance))
      }
      return best
    };
    let risks = Object.fromEntries(owned.map(t => [t.id, risk(t)])), best = {kind: "pass"}, value = .15;
    let dist = new Map(), queue = owned.filter(t => t.neighbors.some(i => g.territories[i].owner !== p)).map(t => t.id);
    for (let id of queue)dist.set(id, 0);
    for (let j = 0; j<queue.length; j++)for (let i of g.territories[queue[j]].neighbors)if (g.territories[i].owner === p && !dist.has(i)) {
      dist.set(i, dist.get(queue[j]) + 1);
      queue.push(i)
    }
    for (let a of shipments(g)) {
      let s = 0;
      if (a.kind === "stockpile")s = 8 * ((risks[old] || 0) - risks[a.to]); else if (a.kind !== "pass") {
        let u = g.territories[a.from], t = g.territories[a.to], front = v => v.neighbors.filter(n => g.territories[n].owner !== p).length + (v.seas.length ? .3: 0);
        s = (front(t) - front(u)) * .3 + (risks[t.id] - risks[u.id]) * .6;
        if (a.kind === "catapult") {
          let delta = (dist.get(u.id) ?? 99) - (dist.get(t.id) ?? 99);
          let targetValue = v => Math.max(0, ...v.neighbors.filter(i => g.territories[i].owner !== p).map(i => defendingNetwork(g, i).reduce((s, j) => s + 1 + 5 * Number(g.territories[j].city) + 3 * Number(g.territories[j].catapult), 0)));
          s = delta * 3 + (targetValue(t) - targetValue(u)) * .25
        } else if (a.kind === "horse" && a.catapult != null) {
          let delta = (dist.get(a.catapult) ?? 99) - (dist.get(t.id) ?? 99);
          s += delta * 3
        } else if (a.kind === "boat") {
          let targets = v => g.territories.filter(x => x.owner !== p && x.seas.includes(a.sea)).length;
          s += (targets(t) - targets(u)) * .1;
          if (a.catapult) {
            let delta = (dist.get(u.id) ?? 99) - (dist.get(t.id) ?? 99);
            s += delta * 3 + (targets(t) - targets(u)) * .25
          }
        }
        if (a.from === old)s -= .8
      }
      if (s>value) {
        value = s;
        best = a
      }
    }
    return best
  }
  function abandon(g) {
    if (["victory", "abandoned"].includes(g.phase))throw Error("Campaign already finished");
    Economy.init(g);
    g.abandonedBy = g.activePlayer;
    Economy.snapshot(g);
    g.phase = "abandoned";
    record(g, {type: "abandon"});
    return g
  }
  function restore(raw) {
    let g = Game.restore(raw);
    Economy.init(g);
    let events = raw.economy?.events || [];
    if (!Array.isArray(events) || events.length>100000)throw Error("Invalid economy events");
    for (let e of events) {
      switch (e.type) {case "harvest":
      Economy.harvest(g);
      break; case "build":
      Economy.build(g, e.id, e.item, e.payment, e.sea);
      break; case "end":
      Economy.end(g);
      break; case "next":
      if (g.phase === "yearend")next(g); else Economy.next(g);
      break; case "conquest":
      if (g.phase !== "conquest")begin(g);
      break; case "attack":
      resolveAttack(g, e.id, e.horse ?? null, e.weapon ?? null, e.boat ?? null, e.sea ?? null, e.catapult ?? null, e.prob === 1);
      break; case "shipment":
      beginShipment(g);
      break; case "ship":
      ship(g, e.action);
      break; case "relocate":
      relocate(g, e.id);
      break; case "pass":
      pass(g);
      break; case "abandon":
      abandon(g);
      break; default:
      throw Error("Invalid event")}
    }
    return g
  }
  return {
    abandon,
    points,
    forceCount,
    probability,
    catapultSources,
    defendingNetwork,
    plans,
    getPlan,
    begin,
    attack,
    relocate,
    pass,
    next,
    choose,
    restore,
    victory,
    live,
    order,
    beginShipment,
    shipments,
    ship,
    chooseShipment
  };
})(typeof Game !== 'undefined' ? Game : require('./game.js'), typeof Economy !== 'undefined' ? Economy : require('./economy.js'), typeof LOC !== 'undefined' ? LOC : require('./generator.js'));
if (typeof module !== 'undefined') module.exports = Conquest;
