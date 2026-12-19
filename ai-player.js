/* Shared, deterministic AI policy for the playable game and research. */
"use strict";
const AIPlayer = (function(A, C, E) {
  const champion = {
    economy: 1.5486,
    land: 1.2295,
    defense: .8017,
    risk: .7736,
    city: 2.8024,
    siege: .5536,
    naval: .7441,
    stock: .8287,
    disrupt: 1.5917,
    threat: .9754,
    advance: 1.2055,
    save: .8932,
    pass: .6662
  };
  const rates = [.95, .85, .75, .65, .53, .40, .28, .15, 0];
  const variants = ["Measured", "Mobilize", "Pressure", "Objective-only"];
  function signals(g, x) {
    const settings = g.map.settings, land = x.own.length, total = x.ts.length, enemy = x.counts.filter((_, i) => i !== x.p), largest = Math.max(0, ...enemy.map(v => v.land)), cities = Math.max(0, ...enemy.map(v => v.cities)), target = g.rules.cities;
    const missing = E.types.filter(k => x.supply[k] === 0).length, coastal = x.own.filter(t => t.seas.length).length / Math.max(1, land);
    return {
      totalConquest: target === "all",
      short: typeof target === "number" && target<=4,
      naval: settings.islands === "lots" || settings.water === "large",
      scarce: settings.abundance === "low" || missing>=2,
      low: g.rules.chance === "low",
      urgent: typeof target === "number" && cities>=target - 1,
      dominant: land>largest * 1.5,
      late: g.year>=15,
      land,
      total,
      coastal,
      missing
    };
  }
  function weights(kind, g, x) {
    let s = signals(g, x), w = {...champion}, dynamic = kind !== "Objective-only";
    if (s.totalConquest) {
      const p = kind === "Pressure" ? {land: 5, city: .75, siege: 1.7, naval: 1.6, risk: .28, advance: 2.8, pass: .12, defense: .9, save: 1.5, disrupt: 2.2}: kind === "Mobilize" ? {land: 3.8, city: 1.25, siege: 2.4, naval: 2.5, risk: .65, advance: 3.4, pass: .18, defense: 1.3, save: 2, disrupt: 1.5}: {land: 3.4, city: 1.1, siege: 1.4, naval: 1.7, risk: .7, advance: 2, pass: .2, defense: 1.15, save: 1.3, disrupt: 1.8};
      Object.assign(w, p);
    } else if (s.short) {
      w.city *= kind === "Pressure" ? 1.65: 1.25;
      w.siege *= .7;
      w.economy *= 1.1
    }
    if (!dynamic)return w;
    if (s.naval) {
      w.naval *= kind === "Mobilize" ? 2.5: 1.65;
      w.advance *= 1.25
    }
    if (s.scarce) {
      w.economy *= 1.4;
      w.save *= 1.15;
      w.disrupt *= 1.2
    }
    if (s.low) {
      w.defense *= 1.35;
      w.siege *= 1.5;
      w.advance *= 1.35
    }
    if (s.urgent) {
      w.threat *= 1.8;
      w.disrupt *= 1.35;
      w.city *= 1.15
    }
    if (s.totalConquest && (s.dominant || s.late)) {
      w.land *= 1.3;
      w.pass *= .5;
      w.advance *= 1.25;
      w.risk *= .8
    }
    return w
  }
  function adjustment(kind, g, x, w, a, score) {
    const s = signals(g, x);
    if (kind === "Objective-only")return score;
    if (g.phase === "development" && a) {
      // No economic reason to keep building cities on tiles that add no output in conquest.
      if (s.totalConquest && a.item === "city") {
        let t = x.ts[a.id], boost = [t, ...t.neighbors.map(i => x.ts[i])].filter(u => u.owner === x.p && E.types.includes(u.resource) && E.multiplier(g, u) === 1).length;
        if (!boost)score -= kind === "Mobilize" ? 9: 12
      }
      if ((s.totalConquest || s.naval) && a.item === "boat") {
        let t = x.ts[a.id], targets = x.ts.filter(u => u.owner !== x.p && u.owner>=0 && u.seas.includes(a.sea));
        let friendlyBoats = x.own.filter(u => u.boats.includes(a.sea)).length;
        if (targets.length)score += Math.min(8, targets.length) * 1.2 / (1 + friendlyBoats); else score -= 8
      }
      if (s.totalConquest && a.item === "catapult" && x.front(x.ts[a.id])>0)score += kind === "Mobilize" ? 12: 5;
    }
    if (g.phase === "conquest" && a?.type === "attack") {
      const t = x.ts[a.id], enemy = x.counts[t.owner];
      if (s.totalConquest) {
        // Favor progress and high-odds transfers rather than destruction for its own sake.
        score += a.prob * (kind === "Pressure" ? 12: 7);
        if (enemy.land<=3)score += a.prob * (4 - enemy.land) * 4;
        if (a.catapults?.length)score -= a.prob * C.defendingNetwork(g, a.id).filter(i => x.ts[i].city).length * 2;
        if (a.catapult != null)score += a.prob * 3;
      } else if (s.urgent && typeof g.rules.cities === "number" && enemy.cities>=g.rules.cities - 1) {
        const cities = a.catapults?.length ? C.defendingNetwork(g, a.id).filter(i => x.ts[i].city).length: Number(t.city);
        score += a.prob * cities * (kind === "Pressure" ? 12: 7);
      }
      if (s.low)score += Math.min(5, Math.max(0, a.attack - a.defense)) * .25;
    }
    return score;
  }
  function policy(kind) {
    if (!variants.includes(kind))throw Error("Unknown variant");
    return {name: kind, adapt: (g, x) => weights(kind, g, x), adjustScore: (g, x, w, a, score) => adjustment(kind, g, x, w, a, score)}
  }
  // Evidence-gated recommendation: retain the champion for city objectives.
  function recommended(name = "Adaptive champion", randomRate = 0) {
    if (!Number.isFinite(randomRate) || randomRate<0 || randomRate>1)throw Error("Invalid randomRate");
    return {
      name,
      randomRate,
      adapt: (g, x) => g.rules.cities === "all" ? weights("Measured", g, x): champion,
      adjustScore: (g, x, w, a, score) => g.rules.cities === "all" ? adjustment("Measured", g, x, w, a, score): score
    };
  }

  function forDifficulty(difficulty) {
    if (!Number.isInteger(difficulty) || difficulty<1 || difficulty>9)throw Error("Invalid difficulty");
    return recommended("Computer", rates[difficulty - 1])
  }
  function choose(g) {
    return A.choose(g, forDifficulty(g.rules.difficulty))
  }
  return {champion, rates, variants, signals, weights, policy, recommended, forDifficulty, choose};
})(typeof ResearchAI !== "undefined" ? ResearchAI: require("./ai-strategies.js"), typeof Conquest !== "undefined" ? Conquest: require("./conquest.js"), typeof Economy !== "undefined" ? Economy: require("./economy.js"));
if (typeof module !== "undefined")module.exports = AIPlayer;
