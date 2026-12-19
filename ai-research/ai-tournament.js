/* Run: node ai-research/ai-tournament.js [pilot|full] > ai-results.json
 * Research only: live engine remains untouched. All seats are externally
 * controlled, avoiding the human/computer duel handicap. Actual wins only.
 */
"use strict";
const LOC = require("../generator.js"), Game = require("../game.js"), E = require("../economy.js"), C = require("../conquest.js"), AI = require("../ai-strategies.js");
const defaultConfig = {
  count: 50,
  water: "small",
  islands: "none",
  boundary: false,
  shape: "irregular",
  abundance: "high",
  complexity: "expert",
  chance: "high",
  cities: 6,
  startingTerritories: "random",
  maxYears: 30
};
function mapFor(seed, cfg) {
  return LOC.generate({...cfg, seed})
}
function simulate(seats, map, cfg = defaultConfig) {
  let g = Game.create(map, {
    humans: cfg.humanSetup ? 1: seats.length,
    computers: cfg.humanSetup ? seats.length - 1: 0,
    complexity: cfg.complexity,
    chance: cfg.chance,
    cities: cfg.cities,
    startingTerritories: cfg.startingTerritories,
    difficulty: cfg.humanSetup ? cfg.difficulty: 5
  });
  let decisions = 0;
  const setup = cfg.diagnostics ? {order: g.order.slice(), quotas: g.quotas.slice(), firstAttackPlayer: g.firstAttackPlayer}: null;
  while (g.phase === "draft" || g.phase === "stockpile") {
    Game.move(g, AI.choose(g, seats[g.activePlayer]));
    decisions++
  }
  E.init(g);
  for (let y = 1; y<=cfg.maxYears && g.phase !== "victory"; y++) {
    let guard = 0;
    while (g.phase === "development") {
      let a = AI.choose(g, seats[g.activePlayer]);
      decisions++;
      if (a)E.build(g, a.id, a.item, a.payment, a.sea); else E.end(g);
      if (++guard>seats.length * (cfg.count * 4 + 1))throw Error("Development loop")
    }
    while (g.phase === "production")E.harvest(g);
    C.beginShipment(g);
    while (g.phase === "shipment") {
      C.ship(g, AI.choose(g, seats[g.activePlayer]));
      decisions++
    }
    while (g.phase === "conquest") {
      let a = AI.choose(g, seats[g.activePlayer]);
      decisions++;
      if (a.type === "attack")C.attack(g, a.id, a.horse, a.weapon, a.boat ?? null, a.sea ?? null, a.catapult ?? null); else if (a.type === "relocate")C.relocate(g, a.id); else C.pass(g)
    }
    if (g.phase === "yearend" && y<cfg.maxYears)C.next(g)
  }
  const metrics = seats.map((s, i) => ({
    name: s.name,
    seat: i,
    land: 0,
    cities: 0,
    production: 0,
    attacks: 0,
    wins: 0,
    expected: 0,
    sieges: 0,
    siegeWins: 0,
    catapultsBuilt: 0,
    catapultsLost: 0,
    unitsLost: 0,
    cityDestroyed: 0
  }));
  for (let t of g.territories) {
    metrics[t.owner].land++;
    metrics[t.owner].cities += Number(t.city)
  }
  for (let e of g.economy.events) {
    let m = metrics[e.player];
    if (!m)continue;
    if (e.type === "harvest")m.production += Object.values(e.income).reduce((s, n) => s + n, 0);
    if (e.type === "build" && e.item === "catapult")m.catapultsBuilt++;
    if (e.type === "attack") {
      m.attacks++;
      m.wins += Number(e.win);
      m.expected += e.prob;
      m.sieges += Number(!!e.catapults?.length);
      m.siegeWins += Number(!!e.catapults?.length && e.win);
      m.catapultsLost += e.attackerCatapultsLost || 0;
      metrics[e.defender].catapultsLost += e.defenderCatapultsLost || 0;
      m.unitsLost += !e.win ? Number(e.horse != null) + Number(e.weapon != null) + Number(e.boat != null) + Number(e.catapult != null): 0;
      m.cityDestroyed += e.cityDestroyed || 0
    }
  }
  let winner = g.phase === "victory" ? g.combat.winner: null;
  const compare = (a, b) => cfg.cities === "all" ? b.land - a.land || b.cities - a.cities: b.cities - a.cities || b.land - a.land;
  let order = metrics.slice().sort((a, b) => Number(b.seat === winner) - Number(a.seat === winner) || compare(a, b));
  for (let m of metrics) {
    let first = order.findIndex(x => x.seat === m.seat);
    if (m.seat !== winner) {
      while (first>0 && order[first - 1].seat !== winner && compare(order[first - 1], m) === 0)first--
    }
    let tied = order.filter(x => x.seat !== winner && m.seat !== winner && compare(x, m) === 0).length;
    m.rank = first + 1 + Math.max(0, tied - 1) / 2
  }
  return {
    seed: map.settings.seed,
    seats: seats.map(s => s.name),
    winner: winner === null ? null: seats[winner].name,
    year: g.year,
    decisions,
    metrics,
    ...(cfg.diagnostics ? {
      setup,
      lastTenYears: g.economy.events.filter(e => e.type === "attack" && e.year>g.year - 10).reduce((v, e) => {
        v.attacks++;
        v.captures += Number(e.win);
        return v
      }, {attacks: 0, captures: 0}),
      survivors: metrics.filter(m => m.land>0).length
    }: {})
  }
}
function roundRobin(policies, seeds, cfg = defaultConfig) {
  let games = [];
  for (let seed of seeds) {
    let map = mapFor(seed, cfg);
    for (let i = 0; i<policies.length; i++)for (let j = i + 1; j<policies.length; j++)for (let seats of [[policies[i], policies[j]], [policies[j], policies[i]]])games.push(simulate(seats, map, cfg))
  }
  return games
}
function versus(policies, opponents, seeds, cfg = defaultConfig) {
  let games = [];
  for (let seed of seeds) {
    let map = mapFor(seed, cfg);
    for (let a of policies)for (let b of opponents)if (a.name !== b.name)for (let seats of [[a, b], [b, a]])games.push(simulate(seats, map, cfg))
  }
  return games
}
function multiplayer(policies, seeds, cfg = defaultConfig) {
  let games = [];
  for (let i = 0; i<seeds.length; i++) {
    let map = mapFor(seeds[i], cfg);
    let seats = Array.from({length: 4}, (_, j) => policies[(i + j) % policies.length]);
    for (let rot = 0; rot<4; rot++)games.push(simulate(seats.slice(rot).concat(seats.slice(0, rot)), map, cfg))
  }
  return games
}
function summary(games) {
  let by = {}, matrix = {}, ratings = {};
  for (let g of games) {
    let old = {};
    for (let m of g.metrics) {
      let a = by[m.name] ??= ( {
        name: m.name,
        games: 0,
        wins: 0,
        draws: 0,
        rank: 0,
        winYears: 0,
        land: 0,
        cities: 0,
        production: 0,
        attacks: 0,
        battleWins: 0,
        expected: 0,
        sieges: 0,
        siegeWins: 0,
        catapultsBuilt: 0,
        catapultsLost: 0,
        unitsLost: 0,
        cityDestroyed: 0
      });
      a.games++;
      a.wins += Number(g.winner === m.name);
      a.draws += Number(g.winner === null);
      a.rank += m.rank;
      if (g.winner === m.name)a.winYears += g.year;
      for (let k of ["land", "cities", "production", "attacks", "expected", "sieges", "siegeWins", "catapultsBuilt", "catapultsLost", "unitsLost", "cityDestroyed"])a[k] += m[k];
      a.battleWins += m.wins;
      old[m.name] = ratings[m.name] ?? 1500
    }
    if (g.seats.length === 2) {
      let [a, b] = g.seats;
      for (let [x, y] of [[a, b], [b, a]]) {
        let m = (matrix[x] ??= {})[y] ??= {games: 0, wins: 0, draws: 0};
        m.games++;
        m.wins += Number(g.winner === x);
        m.draws += Number(g.winner === null);
        let actual = g.winner === null ? .5: Number(g.winner === x), expected = 1 / (1 + 10 ** ((old[y] - old[x]) / 400));
        ratings[x] = old[x] + 16 * (actual - expected)
      }
    }
  }
  let leaderboard = Object.values(by).map(a => ({
    ...a,
    winRate: a.wins / a.games,
    pointsRate: (a.wins + .5 * a.draws) / a.games,
    meanRank: a.rank / a.games,
    meanWinYears: a.wins ? a.winYears / a.wins: null,
    elo: ratings[a.name] ?? null
  })).sort((a, b) => b.winRate - a.winRate || a.meanRank - b.meanRank || b.pointsRate - a.pointsRate);
  return {
    games: games.length,
    finished: games.filter(g => g.winner !== null).length,
    decisions: games.reduce((n, g) => n + g.decisions, 0),
    leaderboard,
    matrix
  }
}
function evolve(parents, opponents, seedPrefix, cfg, {population = 8, generations = 2, maps = 2} = {}) {
  let pool = parents.slice(), rng = LOC.rng(seedPrefix), history = [], champions = [];
  for (let gen = 0; gen<generations; gen++) {
    let children = Array.from({length: population}, (_, i) => AI.mutate(pool[i % pool.length], "Evolved-" + gen + "-" + i, rng, pool[Math.floor(rng() * pool.length)]));
    let seeds = Array.from({length: maps}, (_, i) => seedPrefix + "-" + gen + "-" + i), games = versus(children, opponents, seeds, cfg), s = summary(games), rank = s.leaderboard.filter(x => children.some(c => c.name === x.name));
    pool = rank.slice(0, Math.min(3, rank.length)).map(x => children.find(c => c.name === x.name));
    history.push({generation: gen, summary: s, selected: pool});
    champions.push(...pool)
  }
  return {history, champions, pool}
}
function run(mode = "pilot") {
  const full = mode === "full", cfg = {...defaultConfig, maxYears: full ? 40: 20};
  const seeds = Array.from({length: full ? 100: 1}, (_, i) => "train-map-" + i);
  const train = summary(roundRobin(AI.profiles, seeds, cfg));
  const top = train.leaderboard.filter(x => !["Baseline", "Random"].includes(x.name)).slice(0, 3).map(x => AI.profiles.find(p => p.name === x.name));
  const opponents = [AI.profiles[0], ...top.slice(0, 2)];
  const evolution = evolve(top, opponents, "evolution-map", cfg, {population: full ? 100: 6, generations: full ? 5: 2, maps: full ? 8: 1});
  const finalists = [AI.profiles[0], ...top, ...evolution.pool];
  const holdout = summary(roundRobin(finalists, Array.from({length: full ? 30: 2}, (_, i) => "holdout-map-" + i), cfg));
  const four = summary(multiplayer(finalists, Array.from({length: full ? 70: finalists.length}, (_, i) => "four-holdout-" + i), cfg));
  return {mode, cfg, train, evolution, holdout, four, finalists}
}
module.exports = {defaultConfig, mapFor, simulate, roundRobin, versus, multiplayer, summary, evolve, run};
if (typeof require !== "undefined" && typeof module !== "undefined" && require.main === module)console.log(JSON.stringify(run(process.argv[2] || "pilot"), null, 2));
