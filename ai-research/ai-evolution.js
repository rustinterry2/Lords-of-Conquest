/* Reproducible staged genetic search; only training maps here. */
"use strict";
const LOC = require("../generator.js"), AI = require("../ai-strategies.js"), T = require("./ai-tournament.js");
function population(parents, gen, size = 100) {
  const rng = LOC.rng(gen === 0 ? "evolution-map": "evolution-generation-" + gen);
  return Array.from({length: size}, (_, i) => AI.mutate(parents[i % parents.length], "Evolved-" + gen + "-" + i, rng, parents[Math.floor(rng() * parents.length)]))
}
function select(children, s, n = 20) {
  return s.leaderboard.filter(x => children.some(c => c.name === x.name)).slice(0, n).map(x => children.find(c => c.name === x.name))
}
function generation(parents, opponents, gen, cfg, size = 100, maps = 4) {
  const children = population(parents, gen, size), seeds = Array.from({length: maps}, (_, i) => "evolution-map-" + gen + "-" + i);
  const games = T.versus(children, opponents, seeds, cfg), summary = T.summary(games), selected = select(children, summary);
  return {generation: gen, config: cfg, seeds, parents, opponents, population: children, summary, selected}
}
module.exports = {population, select, generation};
