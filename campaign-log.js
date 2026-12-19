/* Human-readable chronological view of the replayable campaign history. */
"use strict";
const CampaignLog = (function() {
  const title = s => String(s || "").replace(/\b\w/g, x => x.toUpperCase());
  const territory = id => Number.isInteger(id) ? "T" + (id + 1): "none";
  const resources = o => Object.entries(o || {}).filter(([, n]) => n>0).map(([k, n]) => n + " " + k).join(", ") || "none";
  const assets = o => o ? ["city", "horse", "weapon", "catapult"].filter(k => o[k]).concat(o.boats?.length ? ["boat"]: []): [];
  const present = id => Number.isInteger(id);
  function entries(g) {
    if (!g)return [];
    const list = [], name = id => g.players[id]?.name || "Unknown player";
    const push = (year, text, player = null, type = "event") => list.push({year, text, player, type});
    const r = g.rules;
    push(0, "Campaign started: " + g.players.map(p => p.name + " (" + (p.human ? "human": "computer") + ")").join(", ") + ".", null, "heading");
    push(0, g.territories.length + " territories; " + title(r.complexity) + " complexity; difficulty " + r.difficulty + "; " + title(r.chance) + " chance; " + (r.cities === "all" ? "total conquest": r.cities + " cities to win") + ". " + title(r.startingTerritories) + " territory assignment.");
    for (const h of g.history || []) {
      if (h.phase === "draft")push(0, name(h.player) + (r.startingTerritories === "random" ? " received ": " selected ") + territory(h.territory) + (g.territories[h.territory]?.resource ? " (" + g.territories[h.territory].resource + ")": "") + ".", h.player, "draft");
      else if (h.phase === "stockpile")push(0, name(h.player) + " placed their stockpile at " + territory(h.territory) + ".", h.player, "stockpile");
      else push(0, name(h.player) + ": " + title(h.phase) + " at " + territory(h.territory) + ".", h.player);
    }
    let year = 1, lastYear = 0, phase = "";
    const mark = (y, label) => {
      if (phase !== label || lastYear !== y) {
        push(y, label, null, "heading");
        phase = label;
        lastYear = y
      }
    };
    const complete = y => {
      let snap = g.economy?.snapshots?.find(s => s.year === y);
      push(y, "Year " + y + " complete.", null, "heading");
      if (snap)push(y, snap.values.map((v, i) => name(i) + ": " + v.land + " land, " + v.cities + " cities, " + v.military + " military").join(" | ") + ".", null, "summary");
      phase = ""
    };
    for (const e of g.economy?.events || []) {
      const y = e.year ?? year, p = e.player, n = name(p);
      switch (e.type) {
      case "harvest":
      mark(y, "Production");
      push(y, n + " collected " + resources(e.income) + "; " + (e.horses || 0) + " new horse" + (e.horses === 1 ? "": "s") + (e.horseSites?.length ? " at " + e.horseSites.map(territory).join(", "): "") + ".", p, "harvest");
      break;
      case "build":
      mark(y, "Development");
      push(y, n + " built a " + e.item + " at " + territory(e.id) + " using " + e.payment + (present(e.sea) ? " (water " + (e.sea + 1) + ")": "") + ".", p, "build");
      break;
      case "end":
      mark(y, "Development");
      push(y, n + " ended development.", p, "end");
      break;
      case "shipment":
      mark(y, "Shipment");
      break;
      case "ship":
      {
        mark(y, "Shipment");
        let a = e.action || {};
        if (a.kind === "pass")push(y, n + " ended shipment without moving anything.", p, "ship");
        else if (a.kind === "stockpile")push(y, n + " moved their stockpile" + (present(e.from) ? " from " + territory(e.from): "") + " to " + territory(a.to) + ".", p, "ship");
        else {
          let cargo = [];
          if (a.kind === "horse") {
            if (present(a.weapon))cargo.push("weapon from " + territory(a.weapon));
            if (present(a.catapult))cargo.push("catapult from " + territory(a.catapult))
          }
          if (a.kind === "boat") {
            for (let k of ["horse", "weapon", "catapult"])if (a[k])cargo.push(k)
          }
          push(y, n + " shipped a " + a.kind + " from " + territory(a.from) + " to " + territory(a.to) + (present(a.via) ? " via " + territory(a.via): "") + (present(a.sea) ? " (water " + (a.sea + 1) + ")": "") + (cargo.length ? " carrying " + cargo.join(", "): "") + ".", p, "ship");
        }
        break;
      }
      case "conquest":
      mark(y, "Conquest");
      break;
      case "attack":
      {
        mark(y, "Conquest");
        let forces = [];
        for (let k of ["horse", "weapon", "boat", "catapult"])if (present(e[k]))forces.push(k + " from " + territory(e[k]));
        let details = [Number.isFinite(e.attack) && Number.isFinite(e.defense) ? e.attack + " ATT vs " + e.defense + " DEF": null, Number.isFinite(e.prob) ? (e.prob * 100).toFixed(1).replace(/\.0$/, "") + "% chance": null].filter(Boolean);
        push(y, n + " attacked " + name(e.defender) + " at " + territory(e.id) + (details.length ? " (" + details.join(", ") + ")": "") + ": " + (e.win ? "captured territory": "attack failed") + ".", p, "attack");
        if (forces.length)push(y, (e.win ? "Committed and moved ": "Committed and lost ") + forces.join(", ") + ".", p, "detail");
        if (e.catapults?.length)push(y, "Catapult support: " + e.catapults.map(territory).join(", ") + ".", p, "detail");
        if (e.destroyed?.length)for (let d of e.destroyed)push(y, "Siege destroyed " + d.items.join(", ") + " at " + territory(d.id) + ".", p, "detail");
        else if (e.cityDestroyed)push(y, "Siege destroyed " + e.cityDestroyed + " cities.", p, "detail");
        if (e.win && e.targetBefore && e.targetAfter) {
          let before = assets(e.targetBefore), after = assets(e.targetAfter);
          if (before.length || after.length)push(y, "Target assets before: " + (before.join(", ") || "none") + "; after capture: " + (after.join(", ") || "none") + ".", p, "detail");
        }
        if (e.stockpileCaptured || Object.keys(e.loot || {}).length) {
          push(y, n + " captured " + name(e.defender) + "’s stockpile; loot: " + resources(e.loot) + ".", p, "detail");
          if (present(e.stockpileAfter))push(y, name(e.defender) + "’s stockpile relocated to " + territory(e.stockpileAfter) + ".", e.defender, "detail")
        }
        if (e.eliminated)push(y, name(e.defender) + " was eliminated.", e.defender, "elimination");
        break;
      }
      case "relocate":
      mark(y, "Conquest");
      push(y, n + " relocated their stockpile" + (present(e.from) ? " from " + territory(e.from): "") + " to " + territory(e.id) + ".", p, "relocate");
      break;
      case "pass":
      mark(y, "Conquest");
      push(y, n + " ended their conquest turn.", p, "pass");
      break;
      case "next":
      complete(y);
      year = y + 1;
      break;
      case "abandon":
      push(y, n + " ended the campaign early.", p, "ending");
      break;
      default:
      push(y, title(e.type) + " recorded.", p);
      break;
      }
      if (e.type !== "next")year = y;
    }
    if (g.phase === "yearend")complete(g.year);
    if (g.phase === "victory")push(g.year, name(g.combat?.winner) + " won the campaign.", g.combat?.winner, "ending");
    return list
  }
  return {entries};
})();
if (typeof module !== "undefined")module.exports = CampaignLog;
