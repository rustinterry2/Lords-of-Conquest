"use strict";
const $ = id => document.getElementById(id), canvas = $("map"), ctx = canvas.getContext("2d"), W = LOC.W, H = LOC.H, S = 4;
const colors = ClassicMap.colors;
let logOpen = false, logFocus = null, endGameOpen = false;
let reviewFrames = [], reviewIndex = - 1;
let screen = "splash", game = null, previewMap = null, previewRules = null, selected = - 1, flash = - 1, aiTimer = null, flashTimer = null, menu = "main", menuKey = "", message = "", kind = null, source = - 1, choice = 0, plan = null, result = null, shipCargo = null, shipCatCargo = null, boatShipCargo = {}, postState = null, postReport = null, postTimer = null, postDismissed = false, seenEliminated = new Set();
function show(name) {
  hideLog();
  hideEndGameDialog();
  resetPostgame();
  PixelPanel.cancel();
  clearTimeout(aiTimer);
  clearTimeout(flashTimer);
  aiTimer = null;
  flash = - 1;
  screen = name;
  resetMenu();
  menuKey = "";
  result = null;
  document.body.classList.toggle("splash-mode", name === "splash");
  document.body.classList.toggle("board-mode", name === "board");
  document.body.classList.toggle("setup-mode", name === "setup");
  const splash = $("splash");
  if (splash && name !== "splash") {
    splash.hidden = true;
    splash.style.setProperty("display", "none", "important");
    splash.remove()
  }
  for (let id of ["splash", "setup", "board"]) {
    let el = $(id);
    if (el)el.hidden = id !== name
  }
  $("globalError").textContent = "";
  if (name === "setup")syncOptions();
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0
}
const SETUP_FIELDS = [["humans", "Human Players", 1, [1, 2, 3, 4, 5, 6, 7, 8]], ["computers", "Computer Players", 7, [0, 1, 2, 3, 4, 5, 6, 7]], ["complexity", "Complexity", "expert", ["beginner", "intermediate", "advanced", "expert"]], ["difficulty", "Difficulty", 9, [1, 2, 3, 4, 5, 6, 7, 8, 9]], ["chance", "Chance", "high", ["low", "medium", "high"]], ["cities", "Cities to Win", "all", [3, 4, 5, 6, "all"]], ["count", "Territories", 50, [20, 30, 40, 50]], ["startingTerritories", "Starting Territories", "selected", ["random", "selected"]], ["water", "Water Area", "small", ["small", "medium", "large"]], ["islands", "Islands", "none", ["none", "some", "lots"]], ["boundary", "Water Boundary", false, [true, false]], ["shape", "Territory Sizes", "irregular", ["regular", "irregular"]], ["abundance", "Resources", "high", ["low", "medium", "high"]], ["speed", "Game Speed", "very fast", ["slow", "medium", "fast", "very fast"]]];
const setupState = Object.fromEntries(SETUP_FIELDS.map(([id, label, def]) => [id, def]));
function optionText(x) {
  return typeof x === "boolean" ? (x ? "Yes": "No"): typeof x === "string" ? x[0].toUpperCase() + x.slice(1): String(x)
}
function computerChoices(humans) {
  return [0, 1, 2, 3, 4, 5, 6, 7].filter(n => humans + n>=2 && humans + n<=8)
}
function cycleOption(id) {
  let field = SETUP_FIELDS.find(f => f[0] === id);
  if (!field)return;
  let choices = id === "computers" ? computerChoices(setupState.humans): field[3];
  setupState[id] = choices[(choices.indexOf(setupState[id]) + 1) % choices.length];
  if (id === "humans") {
    let valid = computerChoices(setupState.humans);
    if (!valid.includes(setupState.computers))setupState.computers = Math.max(valid[0], Math.min(valid.at( - 1), setupState.computers))
  }
  syncOptions()
}
// Render the exact same 5x7 glyphs as the gameplay panel, without a substitute web font.
function bitmapLabel(el, label, color) {
  const value = String(label).toUpperCase(), w = Math.max(1, value.length * 6 - 1);
  el.textContent = label;
  el.classList.add("setup-bitmap");
  const c = document.createElement("canvas");
  c.width = w;
  c.height = 7;
  c.setAttribute("aria-hidden", "true");
  c.style.width = (w * 2) + "px";
  PixelPanel.text(c.getContext("2d"), value, 0, 0, color);
  el.append(c);
}
function syncOptions() {
  for (let [id, label] of SETUP_FIELDS) {
    let btn = $(id);
    bitmapLabel(btn.querySelector("span"), label, "#b9b9b9");
    bitmapLabel(btn.querySelector("strong"), optionText(setupState[id]), "#d4e57d");
    btn.setAttribute("aria-label", label + " " + optionText(setupState[id]) + ". Tap to cycle.")
  }
  bitmapLabel($("setupTitle"), "Lords of Conquest", "#bfce72");
  bitmapLabel($("setupFooter"), "Original-inspired recreation • V0.5", "#787878");
  bitmapLabel($("preview"), "Select map", "#000000");
  let duel = setupState.humans === 1 && setupState.computers === 1;
  $("difficulty").title = duel ? (setupState.startingTerritories === "random" ? "AI decision strength and turn order; random starting territories are balanced.": "AI decision strength, turn order and draft handicap"): "AI decision strength for every computer player"
}
function options() {
  let {humans, computers, complexity, difficulty, chance, cities, startingTerritories, speed} = setupState;
  return Game.rules({humans, computers, complexity, difficulty, chance, cities, startingTerritories, speed, sound: false})
}
function randomSeed() {
  return Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join("-")
}
function mapOptions() {
  let {count, water, islands, boundary, shape, abundance} = setupState;
  return {count, water, islands, boundary, shape, abundance, seed: randomSeed()}
}
function makePreview() {
  try {
    $("setupError").textContent = "";
    $("boardError").textContent = "";
    previewRules = options();
    let lastError;
    for (let i = 0; i<4; i++) {
      try {
        previewMap = Game.prepare(LOC.generate(mapOptions()), previewRules);
        lastError = null;
        break
      } catch (e) {
        lastError = e
      }
    }
    if (lastError)throw lastError;
    selected = - 1;
    game = null;
    show("board");
    render()
  } catch (e) {
    $("setupError").textContent = e.message;
    if (screen === "board")$("boardError").textContent = e.message
  }
}
function mapGame() {
  return Economy.mapView(game, reviewFrames[reviewIndex])
}
function draw(view = mapGame()) {
  let m = view?.map || previewMap;
  if (!m)return;
  let grid = m.grid, ts = view?.territories || m.territories;
  const landColor = id => id === flash ? "#fff": ts[id].owner>=0 ? colors[ts[id].owner]: "#9f9f9f";
  ClassicMap.background(ctx, grid, W, H, S);
  for (let p = 0; p<grid.length; p++) {
    let id = grid[p];
    if (id<0)continue;
    let t = ts[id], x = p % W * S, y = (p / W | 0) * S;
    ctx.fillStyle = landColor(id);
    ctx.fillRect(x, y, S, S);
    if (t.city)RetroIcons.hatch(ctx, x, y, S);
  }
  ClassicMap.borders(ctx, grid, W, H, S, selected, landColor);
  RetroIcons.draw(ctx, grid, W, H, S, ts, view?.players || [], t => view ? Economy.multiplier(view, t): 1, colors, flash);
}

// Phase-specific menu state. Engine calls remain the sole authority for legal actions.
const panelCtx = $("controls").getContext("2d"), hits = $("controlHits");
function resetMenu(next = "main") {
  menu = next;
  message = "";
  kind = null;
  source = - 1;
  choice = 0;
  plan = null;
  selected = - 1;
  shipCargo = null;
  shipCatCargo = null;
  boatShipCargo = {}
}
function enter(next) {
  resetMenu(next);
  render()
}
function button(label, action, color) {
  return {label, action, color}
}
function active() {
  return game?.players[game.activePlayer]
}
function human() {
  return !!active()?.human
}
function phaseTitle() {
  if (!game)return "MAP SELECTION";
  if (game.phase === "draft")return "TERRITORY SELECTION";
  if (game.phase === "stockpile")return "LOCATE STOCKPILE";
  if (game.phase === "conquest")return "ATTACK #" + (game.combat.used + 1) + " - CONQUEST";
  return game.phase === "yearend" ? "YEAR " + game.year + " COMPLETE": game.phase.toUpperCase()
}
function stats(p, income = null, horseCount = null, view = mapGame()) {
  let v = income || p.resources, keys = game.rules.complexity === "beginner" ? ["gold"]: ["iron", "coal", "timber", "gold"];
  return keys.map(k => [k, v[k]]).concat([["horse", horseCount ?? view.territories.filter(t => t.owner === p.id && t.horse).length]])
}
function safe(fn) {
  return () => {
    try {
      $("boardError").textContent = "";
      fn()
    } catch (e) {
      $("boardError").textContent = e.message
    }
  }
}
function info() {
  enter("info")
}
function openLog() {
  if (!game || logOpen || endGameOpen || result || postState)return;
  const entries = CampaignLog.entries(game), list = $("logEntries"), frag = document.createDocumentFragment();
  let year = null;
  for (let entry of entries) {
    if (entry.year !== year) {
      year = entry.year;
      let h = document.createElement("h3");
      h.textContent = year === 0 ? "Campaign setup": "Year " + year;
      frag.append(h)
    }
    const el = document.createElement("div");
    el.className = "log-entry " + entry.type;
    el.textContent = entry.text;
    if (Number.isInteger(entry.player) && game.players[entry.player])el.style.setProperty("--player-color", game.players[entry.player].color);
    frag.append(el)
  }
  list.replaceChildren(frag);
  $("logCount").textContent = entries.length + " entries";
  clearTimeout(aiTimer);
  aiTimer = null;
  PixelPanel.cancel();
  logFocus = document.activeElement;
  logOpen = true;
  $("map").inert = true;
  $("controlHits").inert = true;
  $("campaignLog").hidden = false;
  syncEndgameExit();
  $("logClose").focus({preventScroll: true});
  list.scrollTop = list.scrollHeight
}
function hideLog() {
  if (!logOpen)return;
  logOpen = false;
  $("campaignLog").hidden = true;
  $("map").inert = false;
  $("controlHits").inert = false;
  syncEndgameExit();
  logFocus = null
}
function closeLog() {
  if (!logOpen)return;
  const label = logFocus?.getAttribute("aria-label") || "LOG";
  hideLog();
  // openLog cancels the pixel-panel generation; recreate its hit targets before resuming.
  render();
  const focus = Array.from(hits.children).find(b => b.getAttribute("aria-label") === label) || Array.from(hits.children).find(b => b.getAttribute("aria-label") === "LOG");
  focus?.focus({preventScroll: true});
  schedule()
}
function returnSetup(force = false) {
  if (!force && game && !["victory", "abandoned"].includes(game.phase)) {
    endGame();
    return
  }
  game = null;
  previewMap = null;
  show("setup")
}
function endGame() {
  if (!game || ["victory", "abandoned"].includes(game.phase)) {
    returnSetup(true);
    return
  }
  if (endGameOpen || logOpen || result || postState)return;
  clearTimeout(aiTimer);
  aiTimer = null;
  PixelPanel.cancel();
  endGameOpen = true;
  $("map").inert = true;
  hits.inert = true;
  $("endGameDialog").hidden = false;
  $("cancelEndGame").focus({preventScroll: true})
}
function hideEndGameDialog() {
  if (!endGameOpen)return;
  endGameOpen = false;
  $("endGameDialog").hidden = true;
  $("map").inert = false;
  hits.inert = false
}
function cancelEndGame() {
  if (!endGameOpen)return;
  hideEndGameDialog();
  render();
  Array.from(hits.children).find(b => b.getAttribute("aria-label") === "END GAME")?.focus({preventScroll: true});
  schedule()
}
function confirmEndGame() {
  if (!endGameOpen || !game)return;
  hideEndGameDialog();
  clearTimeout(aiTimer);
  clearTimeout(flashTimer);
  result = null;
  flash = - 1;
  Conquest.abandon(game);
  postDismissed = false;
  resetMenu();
  render()
}
function regenerate() {
  makePreview()
}
function redistribute() {
  if (previewRules.complexity === "beginner")return;
  LOC.distribute(previewMap, previewMap.settings.abundance, randomSeed());
  render()
}
function startGame() {
  resetPostgame();
  game = Game.create(previewMap, previewRules);
  resetMenu();
  render();
  schedule()
}
function actionBack() {
  enter("main")
}
function buildChoices(item, id = null) {
  let ts = id === null ? game.territories: [game.territories[id]].filter(Boolean), out = [];
  for (let t of ts)for (let payment of ["materials", "gold"])for (let sea of item === "boat" ? t.seas: [null])if (Economy.legalBuild(game, t.id, item, payment, sea))out.push({id: t.id, item, payment, sea});
  return out
}
function attackPlans(id) {
  return Conquest.plans(game, id)
}
function availableTargets() {
  return game.territories.some(t => attackPlans(t.id).length>0)
}
function shipChoices(type = kind, from = source, to = null) {
  return Conquest.shipments(game).filter(a => a.kind === type && (from<0 || (type === "stockpile" ? game.players[game.activePlayer].stockpile === from: a.from === from)) && (to === null || a.to === to) && (type !== "horse" || from !== source || shipCargo === null || (shipCargo ? a.weapon === source: a.weapon === null)) && (type !== "horse" || from !== source || shipCatCargo === null || (shipCatCargo ? a.catapult === source: a.catapult == null)) && (type !== "boat" || from !== source || Object.entries(boatShipCargo).every(([k, v]) => Boolean(a[k]) === v)))
}
const shipmentKinds = ["weapon", "horse", "boat", "catapult", "stockpile"];
function shipmentKindsAt(id) {
  if (game.territories[id]?.owner !== game.activePlayer)return [];
  let choices = Conquest.shipments(game), stockpile = game.players[game.activePlayer].stockpile;
  return shipmentKinds.filter(k => choices.some(a => a.kind === k && (k === "stockpile" ? id === stockpile: a.from === id)))
}
function beginShipmentFrom(id, k) {
  if (!shipmentKindsAt(id).includes(k)) {
    message = "NO SHIPMENT FROM HERE";
    return
  }
  let t = game.territories[id];
  kind = k;
  source = selected = id;
  choice = 0;
  message = "";
  shipCargo = null;
  shipCatCargo = null;
  boatShipCargo = {};
  menu = k === "horse" ? (t.weapon ? "ship-horse-cargo": t.catapult ? "ship-horse-catapult": "ship-target"): "ship-target"
}
function chooseShipmentFrom(id) {
  let ks = shipmentKindsAt(id);
  if (!ks.length) {
    source = - 1;
    selected = - 1;
    menu = "ship-kind";
    message = "NO SHIPMENT FROM HERE";
    return
  }
  if (ks.length === 1) {
    beginShipmentFrom(id, ks[0]);
    return
  }
  source = selected = id;
  kind = null;
  choice = 0;
  message = "";
  menu = "ship-kind-at"
}
function nextShipBoatCargo(after = - 1) {
  let list = shipChoices("boat", source, selected), key = cargoKeys.slice(after + 1).find(k => list.some(a => a[k]) && list.some(a => !a[k]));
  menu = key ? "ship-boat-" + key: "ship-confirm";
  choice = 0
}
function answerShipBoatCargo(key, yes) {
  boatShipCargo[key] = yes;
  message = "";
  nextShipBoatCargo(cargoKeys.indexOf(key));
  render()
}
function answerHorseShipment(withWeapon) {
  shipCargo = withWeapon;
  choice = 0;
  message = "";
  menu = game.territories[source].catapult ? "ship-horse-catapult": "ship-target";
  render()
}
function answerHorseCatapult(withCatapult) {
  shipCatCargo = withCatapult;
  choice = 0;
  message = "";
  menu = "ship-target";
  render()
}
function shipDescription(a) {
  if (a.kind === "catapult")return "CATAPULT";
  if (a.kind === "stockpile")return "MOVE STOCKPILE";
  if (a.kind === "horse")return "HORSE" + (a.weapon !== null ? " + WEAPON": "") + (a.catapult != null ? " + CATAPULT": "") + (a.via !== null ? " VIA " + (a.via + 1): "");
  if (a.kind === "boat")return "BOAT " + (a.sea + 1) + (a.horse ? " + HORSE": "") + (a.weapon ? " + WEAPON": "") + (a.catapult ? " + CATAPULT": "");
  return "WEAPON"
}
function costLabel(a) {
  return Object.entries(Economy.cost(game, a.item, a.payment)).map(([k, v]) => v + " " + k.toUpperCase()).join(" + ") + (a.sea !== null ? " W" + (a.sea + 1): "")
}
function samePlan(a, b) {
  return a.horse === b.horse && a.weapon === b.weapon && (a.boat ?? null) === (b.boat ?? null) && (a.sea ?? null) === (b.sea ?? null) && (a.catapult ?? null) === (b.catapult ?? null)
}
function planLabel(a) {
  return [a.horse !== null ? "H" + (a.horse + 1): "", a.weapon !== null ? "W" + (a.weapon + 1): "", a.boat != null ? "B" + (a.boat + 1) + "/" + (a.sea + 1): "", a.catapult != null ? "C" + (a.catapult + 1): ""].filter(Boolean).join(" ") || "NO ADDED FORCES"
}
function setPlan(a) {
  plan = a;
  menu = "forces";
  message = "";
  render()
}
// Boat cargo choices are independent but must stay on the selected legal route.
const cargoKeys = ["horse", "weapon", "catapult"];
function boatCargoChoices(a, key) {
  if (!a || a.boat == null)return null;
  let matching = attackPlans(a.id).filter(p => p.boat === a.boat && p.sea === a.sea && cargoKeys.every(k => k === key || (p[k] ?? null) === (a[k] ?? null)));
  let yes = matching.find(p => p[key] === a.boat), no = matching.find(p => (p[key] ?? null) === (key === "catapult" && a.catapult !== a.boat ? a.catapult ?? null: null));
  return yes && no ? {yes, no}: null
}
function nextBoatCargo(after = - 1) {
  let key = cargoKeys.slice(after + 1).find(k => boatCargoChoices(plan, k));
  menu = key ? "boat-" + key: "forces"
}
function beginBoatCargo(a) {
  let keep = a.catapult === a.boat ? null: a.catapult ?? null;
  let bare = attackPlans(a.id).find(p => p.boat === a.boat && p.sea === a.sea && p.horse === null && p.weapon === null && (p.catapult ?? null) === keep);
  plan = bare || a;
  message = "";
  nextBoatCargo()
}
function answerBoatCargo(key, yes) {
  let pair = boatCargoChoices(plan, key);
  if (pair)plan = yes ? pair.yes: pair.no;
  message = "";
  nextBoatCargo(cargoKeys.indexOf(key));
  render()
}
// Both choices must be legal engine plans for the same horse, boat and sea.
function horseCargoChoices(a, key) {
  if (!a || a.horse == null)return null;
  let matching = attackPlans(a.id).filter(p => p.horse === a.horse && (p.boat ?? null) === (a.boat ?? null) && (p.sea ?? null) === (a.sea ?? null) && ["weapon", "catapult"].every(k => k === key || (p[k] ?? null) === (a[k] ?? null)));
  let yes = matching.find(p => p[key] === a.horse), no = matching.find(p => (p[key] ?? null) !== a.horse && (p[key] ?? null) === (a[key] ?? null)) || matching.find(p => p[key] == null);
  return yes && no ? {yes, no}: null
}
function nextHorseCargo(after = - 1) {
  let keys = ["weapon", "catapult"], key = keys.slice(after + 1).find(k => horseCargoChoices(plan, k));
  menu = key ? "horse-" + key: "forces"
}
function beginHorseCargo(chosen, previous) {
  // Retain independent prior reinforcements where legal. Start with cargo
  // from this horse's territory declined until the player answers.
  let candidates = attackPlans(chosen.id).filter(a => a.horse === chosen.horse && (a.boat ?? null) === (chosen.boat ?? null) && (a.sea ?? null) === (chosen.sea ?? null) && a.weapon !== chosen.horse && a.catapult !== chosen.horse);
  let keep = k => (previous[k] ?? null) === chosen.horse ? null: previous[k] ?? null;
  plan = candidates.find(a => (a.weapon ?? null) === keep("weapon") && (a.catapult ?? null) === keep("catapult")) || candidates.find(a => a.weapon == null && a.catapult == null) || chosen;
  nextHorseCargo()
}
function answerHorseCargo(key, yes) {
  let pair = horseCargoChoices(plan, key);
  if (pair)plan = yes ? pair.yes: pair.no;
  message = "";
  nextHorseCargo(["weapon", "catapult"].indexOf(key));
  render()
}
function reinforcementKinds() {
  return plan?.attack === 0 ? ["boat"]: ["horse", "weapon", "boat", "catapult"]
}
function reinforcementChoices(id, k) {
  return attackPlans(selected).filter(a => k === "catapult" ? (a.catapult ?? null) === (plan.catapult === id ? null: id) && (a.boat ?? null) === (plan.boat ?? null) && (a.sea ?? null) === (plan.sea ?? null) && a.horse === plan.horse: a[k] === id)
}
function reinforcementKindsAt(id) {
  return reinforcementKinds().filter(k => reinforcementChoices(id, k).length)
}
function bringFrom(id, k) {
  let ps = reinforcementChoices(id, k);
  if (!ps.length) {
    message = "CHOOSE AN ELIGIBLE FORCE";
    return
  }
  let chosen = ps.find(a => ["horse", "weapon", "boat", "catapult", "sea"].every(key => key === k || (k === "boat" && key === "sea") || (a[key] ?? null) === (plan[key] ?? null))) || ps[0];
  choice = 0;
  source = - 1;
  kind = k;
  message = "";
  if (k === "boat")beginBoatCargo(chosen);
  else if (k === "horse")beginHorseCargo(chosen, plan)
  else {
    plan = chosen;
    menu = "forces"
  }
}
function select(id) {
  if (PixelPanel.busy() || postState || logOpen || endGameOpen)return;
  if (!game) {
    selected = id;
    render();
    return
  }
  if (result)return;
  message = "";
  let t = game.territories[id];
  if (menu === "info-force") {
    selected = t ? id : -1;
    render();
    return
  }
  if (menu === "info" || menu.startsWith("info-")) {
    selected = id;
    menu = "info-territory";
    render();
    return
  }
  if (!human() || ["production", "interlude", "yearend", "victory", "abandoned"].includes(game.phase))return;
  if (!t && game.phase === "shipment" && ["main", "ship-kind", "ship-kind-at", "ship-source"].includes(menu)) {
    if (menu === "ship-source") {
      selected = - 1;
      message = "NO SHIPMENT FROM HERE"
    } else chooseShipmentFrom(id);
    render();
    return
  }
  if (!t) {
    if (["draft", "stockpile"].includes(game.phase) || ["attack-target", "build-target", "ship-source", "relocate"].includes(menu)) {
      selected = - 1;
      render()
    }
    return
  }
  if (["draft", "stockpile"].includes(game.phase)) {
    if (!Game.legal(game, id)) {
      selected = - 1;
      message = game.phase === "draft" ? "CHOOSE UNCLAIMED LAND": "CHOOSE YOUR OWN LAND"
    } else selected = id
  }
  else if (menu === "build-target") {
    if (!buildChoices(kind, id).length) {
      message = "CANNOT BUILD HERE";
      selected = - 1
    } else {
      selected = id;
      choice = 0;
      menu = "build-pay"
    }
  }
  else if (game.phase === "shipment" && ["main", "ship-kind", "ship-kind-at"].includes(menu))chooseShipmentFrom(id);
  else if (menu === "ship-source")beginShipmentFrom(id, kind);
  else if (menu === "ship-target") {
    if (!shipChoices(kind, source, id).length)message = "CHOOSE A LEGAL DESTINATION"; else {
      selected = id;
      choice = 0;
      if (kind === "boat") {
        boatShipCargo = {};
        nextShipBoatCargo()
      } else menu = "ship-confirm"
    }
  }
  else if ((game.phase === "conquest" && menu === "main" && availableTargets()) || menu === "attack-target" || (["forces", "reinforce", "reinforce-kind-at"].includes(menu) && t.owner !== game.activePlayer && id !== selected)) {
    let ps = attackPlans(id);
    if (!ps.length) {
      message = "NO ATTACK HERE";
      if (menu === "main" || menu === "attack-target") {
        selected = - 1;
        menu = "attack-target"
      }
    }
    else {
      selected = id;
      kind = null;
      source = - 1;
      choice = 0;
      plan = ps.find(a => a.horse === null && a.weapon === null && a.boat == null && a.catapult == null) || {id, horse: null, weapon: null, boat: null, sea: null, catapult: null, attack: 0, defense: ps[0].defense, prob: 0};
      menu = "forces"
    }
  }
  else if (menu === "reinforce" || menu === "reinforce-kind-at") {
    let ks = reinforcementKindsAt(id);
    if (!ks.length) {
      source = - 1;
      menu = "reinforce";
      message = "NO ELIGIBLE FORCE HERE"
    }
    else if (ks.length === 1)bringFrom(id, ks[0]);
    else {
      source = id;
      menu = "reinforce-kind-at"
    }
  }
  else if (menu === "reinforce-source")bringFrom(id, kind);
  else if (menu === "relocate") {
    if (t.owner !== game.activePlayer || active().stockpile === id)message = "CHOOSE YOUR OWN LAND"; else {
      selected = id;
      menu = "relocate-confirm"
    }
  }
  render()
}
function render() {
  let m = game?.map || previewMap;
  if (!m)return;
  syncEndgameExit();
  let key = game ? game.phase + ":" + game.activePlayer + ":" + game.year: "preview";
  if (menuKey !== key) {
    resetMenu();
    menuKey = key
  }
  if (!result && game && checkPostgame())return;
  let title = phaseTitle(), p = active(), rows = [], resourceDisplay = null, view = mapGame();
  const B = (label, fn) => button(label, safe(fn)), exit = B("EXIT", actionBack), I = B("INFO", info);
  const prompt = s => [message || s];
  if (result) {
    title = result.title;
    p = game.players[result.player];
    rows = result.rows || [];
    resourceDisplay = result.stats || null
  }
  else if (!game) {
    rows = [[B("PROCEED", startGame)], [], [previewRules.complexity !== "beginner" ? B("REDISTRIBUTE", redistribute): button("REDISTRIBUTE", null, "#505050"), B("NEW MAP", regenerate), B("GAME OPTIONS", returnSetup)]]
  }
  else if (menu === "info") {
    title = "SCOUTING REPORT";
    rows = [[B("FORCE COUNT", () => enter("info-force")), B("STOCKPILES", () => enter("info-stock")), B("TERRITORY INFO", () => enter("info-territory"))], [], [B("END GAME", endGame), B("LOG", openLog), exit]]
  } else if (menu === "info-territory") {
    title = "TERRITORY INFO";
    let t = view.territories[selected];
    rows = t ? [[("T" + (t.id + 1) + " " + view.players[t.owner]?.name + " " + (t.resource || "EMPTY")).replace("undefined", "UNCLAIMED")], [["city", "horse", "weapon"].filter(k => t[k]).join(" ") + " " + (t.boats.length ? "BOATS " + t.boats.length: "")], [B("BACK", info), exit]]: [["TAP A TERRITORY"], [], [B("BACK", info), exit]]
  } else if (menu === "info-stock") {
    title = "STOCKPILES";
    // Players without land during the initial draft have not been eliminated.
    let eligible = view.phase === "draft" ? view.players: view.players.filter(p => view.territories.some(t => t.owner === p.id));
    if (eligible.length) {
      let q = eligible[choice % eligible.length];
      resourceDisplay = {values: stats(q, null, null, view), color: q.color, y: 13, scale: 1};
      rows = [[], [q.name + " STOCKPILE " + (q.stockpile === null ? "NONE": q.stockpile + 1)], [eligible.length>1 ? B("NEXT PLAYER", () => {
        choice++;
        render()
      }): "", B("BACK", info), exit]]
    } else rows = [["NO ACTIVE PLAYERS"], [], [B("BACK", info), exit]]
  } else if (menu === "info-force") {
    title = "FORCE COUNT";
    const nav = [B("BACK", info), exit];
    const target = view.territories[selected];
    const report = Conquest.forceCount(view, selected);
    if (!target) rows = [["SELECT A TERRITORY"], [], nav];
    else if (!report) rows = [["UNCLAIMED - NO DEFENDER"], [], nav];
    else {
      const defender = view.players[report.defender];
      const defense = button(defender.name + " DEFENSE = " + report.defense, null, defender.color);
      // The narrowest seven-player row allows five bitmap characters per
      // opponent. Preserve full numbers, using compact color labels as needed.
      const attacks = report.attackers.map(({player, attack}) => {
        const q = view.players[player];
        const full = q.name + " = " + attack;
        const short = q.name.slice(0, 2).toUpperCase();
        const label = report.attackers.length <= 3 ? full
          : (short + " " + attack).length <= 5 ? short + " " + attack
          : (short + attack).length <= 5 ? short + attack : String(attack);
        return {...button(label, null, q.color), ariaLabel: q.name + " ATTACK = " + attack}
      });
      rows = [[defense], attacks.length ? attacks : ["NO ADJACENT ENEMIES"], nav];
    }
  }
  else if (["victory", "abandoned"].includes(game.phase)) {
    const abandoned = game.phase === "abandoned";
    p = game.players[abandoned ? game.abandonedBy: game.combat.winner];
    title = (abandoned ? "DEFEAT": p.name.toUpperCase() + " VICTORIOUS") + " - YEAR " + view.year;
    const nav = (symbol, label, i) => ({
      ...((i>=0 && i<reviewFrames.length && i !== reviewIndex) ? B(symbol, () => reviewMap(i)): button(symbol, null, "#505050")),
      ariaLabel: label
    });
    rows = [[B("GAME STATS", () => openPostgame(1)), B("NEW GAME", () => returnSetup(true)), I],
    [],
    [nav("|<", "FIRST YEAR", 0), nav("<", "PREVIOUS YEAR", reviewIndex - 1), nav(">", "NEXT YEAR", reviewIndex + 1), nav(">|", "LAST YEAR", reviewFrames.length - 1)]]
  }
  else if (game.phase === "yearend") {
    rows = [["YEAR " + game.year + " COMPLETE"], [B("LOG", openLog)], [I, B("END YEAR", () => {
      Conquest.next(game);
      advance()
    })]]
  }
  else if (game.phase === "production" || game.phase === "interlude") {
    title = "PRODUCTION";
    rows = [["PRODUCTION..."], [], []]
  }
  else if (!human()) {
    rows = [[p.name + " THINKING..."], [], []]
  }
  else if (["draft", "stockpile"].includes(game.phase)) {
    let ok = Game.legal(game, selected);
    // Keep YES/NO together on the bottom row, with INFO centered above
    // them. Match the staggered Year Complete layout rather than stacking
    // two tappable controls directly above one another.
    rows = [prompt(ok ? (game.phase === "draft" ? "CLAIM THIS TERRITORY?": "PLACE STOCKPILE HERE?"): (game.phase === "draft" ? "SELECT AN UNCLAIMED TERRITORY": "SELECT YOUR STOCKPILE TERRITORY")), ok ? [I]: [], ok ? [B("YES", () => {
      if (Game.legal(game, selected))apply(selected)
    }), B("NO", () => {
      selected = - 1;
      message = "";
      render()
    })]: [I, ""]]
  } else if (game.phase === "development") {
    if (menu === "main") {
      resourceDisplay = {values: stats(p).filter(a => a[0] !== "horse"), color: p.color, y: 10, scale: 1, boxed: true};
      rows = [[], ["weapon", "city", "boat", "catapult"].filter(k => buildChoices(k).length).map(k => B(k.toUpperCase(), () => {
        resetMenu("build-target");
        kind = k;
        render()
      })), [I, B("END DEV", () => {
        Economy.end(game);
        advance()
      })]]
    }
    else if (menu === "build-target") {
      title = "DEVELOP " + kind.toUpperCase();
      rows = [prompt("SELECT A TERRITORY"), [], [exit]]
    }
    else if (menu === "build-pay") {
      title = "DEVELOP " + kind.toUpperCase();
      let list = buildChoices(kind, selected), a = list[choice % list.length];
      if (!a) {
        rows = [["CANNOT BUILD HERE"], [], [exit]]
      } else rows = [a.item === "catapult" ? ["10 GOLD + 10 IRON"]: [costLabel(a)], a.item === "catapult" ? ["10 COAL + 10 TIMBER"]: list.length>1 ? [B("CHANGE PAYMENT/PORT", () => {
        choice++;
        render()
      })]: [], [B("BUILD", () => {
        Economy.build(game, a.id, a.item, a.payment, a.sea);
        showResult("DEVELOPMENT", p.id, [[a.item.toUpperCase() + " BUILT"], [], []], 500, a.id)
      }), B("REPLAN", () => {
        menu = "build-target";
        selected = - 1;
        render()
      }), exit]]
    }
  } else if (game.phase === "shipment") {
    if (menu === "main") {
      let choices = Conquest.shipments(game);
      rows = [[], [...(choices.some(a => !["pass", "stockpile"].includes(a.kind)) ? [B("MAKE SHIPMENT", () => enter("ship-kind"))]: [""]), ...(choices.some(a => a.kind === "stockpile") ? [B("MOVE STOCKPILE", () => {
        beginShipmentFrom(game.players[game.activePlayer].stockpile, "stockpile");
        render()
      })]: [""])], [I, B("END SHIPMENT", () => doShip({kind: "pass"}))]]
    }
    else if (menu === "ship-kind") {
      rows = [prompt("WHAT DO YOU WANT TO SHIP?"), shipmentKinds.filter(k => k !== "stockpile" && shipChoices(k, - 1).length).map(k => B(k.toUpperCase(), () => {
        resetMenu("ship-source");
        kind = k;
        render()
      })), [...(Conquest.shipments(game).some(a => a.kind === "stockpile") ? [B("MOVE STOCKPILE", () => {
        beginShipmentFrom(game.players[game.activePlayer].stockpile, "stockpile");
        render()
      })]: []), exit]]
    }
    else if (menu === "ship-kind-at") {
      let ks = shipmentKindsAt(source), buttons = ks.map(k => B(k.toUpperCase(), () => {
        beginShipmentFrom(source, k);
        render()
      })), back = B("BACK", () => enter("ship-kind"));
      rows = [prompt("SHIP FROM TERRITORY " + (source + 1) + "?"), buttons.slice(0, ks.length>4 ? 3: 4), [...buttons.slice(ks.length>4 ? 3: 4), back, exit]]
    }
    else if (menu === "ship-source") {
      rows = [prompt("SELECT " + kind.toUpperCase() + " TO SHIP"), [], [exit]]
    }
    else if (menu === "ship-horse-cargo") {
      let canCarry = Conquest.shipments(game).some(a => a.kind === "horse" && a.from === source && a.weapon === source);
      rows = [["SHIP THE WEAPON TOO?"], canCarry ? ["HORSE CAN MOVE 1 OR 2 LANDS"]: ["NO LEGAL WEAPON DESTINATION"], [...(canCarry ? [B("YES", () => answerHorseShipment(true))]: []), B("NO", () => answerHorseShipment(false)), exit]]
    }
    else if (menu === "ship-horse-catapult") {
      let canCarry = shipChoices("horse", source).some(a => a.catapult === source);
      rows = [["SHIP THE CATAPULT TOO?"], canCarry ? ["HORSE CAN MOVE 1 OR 2 LANDS"]: ["NO LEGAL CATAPULT DESTINATION"], [...(canCarry ? [B("YES", () => answerHorseCatapult(true))]: []), B("NO", () => answerHorseCatapult(false)), exit]]
    }
    else if (menu === "ship-target") {
      rows = [prompt(kind === "horse" ? "SELECT DESTINATION (UP TO 2)": "SELECT DESTINATION"), [], [B("REPLAN", () => {
        if (kind === "stockpile") {
          enter("ship-kind");
          return
        }
        menu = "ship-source";
        selected = - 1;
        source = - 1;
        shipCargo = null;
        shipCatCargo = null;
        boatShipCargo = {};
        render()
      }), exit]]
    }
    else if (menu.startsWith("ship-boat-")) {
      let key = menu.slice(10);
      rows = [["SHIP THE " + key.toUpperCase() + " TOO?"], ["FROM TERRITORY " + (source + 1)], [B("YES", () => answerShipBoatCargo(key, true)), B("NO", () => answerShipBoatCargo(key, false)), exit]]
    }
    else if (menu === "ship-confirm") {
      let list = shipChoices(kind, source, selected), a = list[choice % list.length];
      rows = a ? [[a.kind === "boat" ? "BOAT " + (a.sea + 1) + [a.horse ? "H": "", a.weapon ? "W": "", a.catapult ? "CAT": ""].filter(Boolean).map(k => " + " + k).join("") + " TO " + (a.to + 1): a.kind === "horse" ? "HORSE" + (a.weapon != null ? " + W": "") + (a.catapult != null ? " + CAT": "") + (a.via != null ? " VIA " + (a.via + 1): "") + " TO " + (a.to + 1): shipDescription(a) + " TO " + (a.to + 1)], list.length>1 ? [B("CHANGE CARGO/ROUTE", () => {
        choice++;
        render()
      })]: [], [B("SHIP", () => doShip(a)), B("REPLAN", () => {
        menu = "ship-target";
        selected = source;
        boatShipCargo = {};
        render()
      }), exit]]: [["NO LEGAL SHIPMENT"], [], [exit]]
    }
    else rows = relocationRows(true, exit, B, prompt);
  } else if (game.phase === "conquest") {
    if (menu === "main") {
      rows = [[], [...(availableTargets() ? [B("PLAN ATTACK", () => enter("attack-target"))]: [""]), ...(game.territories.some(t => t.owner === p.id && t.id !== p.stockpile) ? [B("MOVE STOCKPILE", () => enter("relocate"))]: [""])], [I, B("END CONQUEST", () => {
        Conquest.pass(game);
        advance()
      })]]
    }
    else if (menu === "attack-target") {
      title = "CONQUEST - PLANNING";
      rows = [prompt("SELECT AN ENEMY TERRITORY"), [], [exit]]
    }
    else if (menu === "forces" && plan) {
      title = "ATTACK #" + (game.combat.used + 1) + " - CONQUEST - FORCES";
      rows = [[button("ATT = " + plan.attack, null, p.color), button("DEF = " + plan.defense, null, game.players[game.territories[selected].owner].color), message || planLabel(plan)], [B("BRING FORCES", () => {
        menu = "reinforce";
        render()
      })], [B("REPLAN", () => enter("attack-target")), plan.attack>0 && plan.prob>0 ? B("ATTACK", () => doAttack(plan)): button("ATTACK", null, "#505050"), exit]]
    }
    else if (menu === "reinforce") {
      let list = attackPlans(selected);
      let ks = reinforcementKinds().filter(k => list.some(a => a[k] != null));
      rows = [prompt("WHAT DO YOU WANT TO BRING?"), ks.map(k => B(k.toUpperCase(), () => {
        kind = k;
        menu = "reinforce-source";
        render()
      })), [B("NEXT PLAN", () => setPlan(list[(list.findIndex(a => samePlan(a, plan)) + 1) % list.length])), B("BACK", () => {
        menu = "forces";
        render()
      }), exit]]
    }
    else if (menu === "reinforce-kind-at") {
      let ks = reinforcementKindsAt(source);
      rows = [["BRING FROM TERRITORY " + (source + 1) + "?"], ks.map(k => B(k.toUpperCase(), () => {
        bringFrom(source, k);
        render()
      })), [B("BACK", () => {
        source = - 1;
        menu = "reinforce";
        render()
      }), exit]]
    }
    else if (["boat-horse", "boat-weapon", "boat-catapult"].includes(menu)) {
      title = "CONQUEST - FORCES";
      let key = menu.slice(5);
      let pair = boatCargoChoices(plan, key);
      rows = pair ? [["BRING THE " + key.toUpperCase() + " TOO?"], ["FROM TERRITORY " + (plan.boat + 1)], [B("YES", () => answerBoatCargo(key, true)), B("NO", () => answerBoatCargo(key, false))]]: [["NO LEGAL CARGO COMBINATION"], [], [B("BACK", () => setPlan(plan)), exit]];
    }
    else if (menu === "horse-weapon" || menu === "horse-catapult") {
      title = "CONQUEST - FORCES";
      let key = menu.slice(6), pair = horseCargoChoices(plan, key);
      rows = pair ? [["BRING THE " + key.toUpperCase() + " TOO?"], ["FROM TERRITORY " + (plan.horse + 1)], [B("YES", () => answerHorseCargo(key, true)), B("NO", () => answerHorseCargo(key, false))]]: [["NO LEGAL CARGO COMBINATION"], [], [B("BACK", () => setPlan(plan)), exit]];
    }
    else if (menu === "reinforce-source") {
      rows = [prompt("SELECT " + kind.toUpperCase() + " ON MAP"), [], [B("BACK", () => {
        menu = "reinforce";
        render()
      }), exit]]
    }
    else rows = relocationRows(false, exit, B, prompt);
  }
  // Fixed strip, never reflow the map when phase or menu changes.
  if (view !== game && menu.startsWith("info"))title += " - YEAR " + view.year;
  PixelPanel.render(panelCtx, hits, title, PixelPanel.turnRoster(view, Economy, Conquest), p, rows, resourceDisplay, moveDelay(PixelPanel.FLASH_MS));
  $("controlStatus").textContent = title + " " + rows.flat().map(c => typeof c === "string" ? c: (c.ariaLabel || c.label)).join(" ");
  draw(view)
}
function relocationRows(shipment, exit, B, prompt) {
  return menu === "relocate-confirm" ? [["MOVE STOCKPILE HERE?"], [], [B("YES", () => {
    if (shipment) {
      let a = Conquest.shipments(game).find(a => a.kind === "stockpile" && a.to === selected);
      if (a)doShip(a)
    } else {
      Conquest.relocate(game, selected);
      advance()
    }
  }), B("NO", () => enter("relocate")), exit]]: [prompt("SELECT NEW STOCKPILE LOCATION"), [], [exit]]
}
function advance() {
  resetMenu();
  render();
  schedule()
}
// Scale every automatic gameplay delay equally; input is never timed.
function moveDelay(ms) {
  return ms * ({slow: 2, medium: 1, fast: .5, "very fast": .1}[game?.rules.speed ?? setupState.speed] ?? 1)
}
function showResult(title, player, rows, delay, id = - 1, stats = null) {
  clearTimeout(aiTimer);
  clearTimeout(flashTimer);
  resetMenu();
  result = {title, player, rows, stats};
  flash = id;
  render();
  aiTimer = setTimeout(() => {
    if (screen !== "board" || !game)return;
    result = null;
    flash = - 1;
    advance()
  }, moveDelay(delay))
}
function apply(id) {
  let p = game.activePlayer, stock = game.phase === "stockpile";
  Game.move(game, id);
  showResult(stock ? "LOCATE STOCKPILE": "TERRITORY SELECTION", p, [[stock ? "STOCKPILE PLACED": "TERRITORY " + (id + 1) + " SELECTED"], [], []], 250, id)
}
function doShip(a) {
  let p = game.activePlayer;
  Conquest.ship(game, a);
  if (a.kind === "pass")advance(); else showResult("SHIPMENT", p, [[a.kind === "horse" ? "HORSE" + (a.weapon != null ? " + WEAPON": "") + (a.catapult != null ? " + CATAPULT": "") + " MOVED": shipDescription(a) + " MOVED"], [], []], 650, a.to)
}
function doAttack(a) {
  let p = game.activePlayer;
  Conquest.attack(game, a.id, a.horse, a.weapon, a.boat ?? null, a.sea ?? null, a.catapult ?? null);
  let last = game.combat.last;
  showResult("CONQUEST", p, [[button("ATT = " + a.attack, null, game.players[p].color), button("DEF = " + a.defense, null, game.players[last.defender].color)], [last.win ? "ATTACK SUCCEEDS": "ATTACK FAILS"], last.destroyed?.length ? ["SIEGE HIT " + last.destroyed.length + " TERRITORIES"]: []], 1000, a.id)
}
function harvest() {
  let p = game.activePlayer;
  Economy.harvest(game);
  let r = game.economy.lastHarvest;
  showResult("PRODUCTION", p, [], 1250, - 1, {values: stats(game.players[p], r.income, r.horses.length), color: game.players[p].color, y: 18, scale: 2})
}
function schedule() {
  clearTimeout(aiTimer);
  if (screen !== "board" || !game || result || postState || logOpen || endGameOpen || ["victory", "abandoned"].includes(game.phase))return;
  if (game.phase === "yearend") {
    if (!game.players.some(p => p.human && game.territories.some(t => t.owner === p.id)))aiTimer = setTimeout(() => {
      if (screen === "board" && game?.phase === "yearend" && !postState) {
        Conquest.next(game);
        advance()
      }
    }, moveDelay(1000));
    return
  }
  if (game.phase === "production") {
    aiTimer = setTimeout(() => {
      try {
        harvest()
      } catch (e) {
        $("boardError").textContent = e.message
      }
    }, moveDelay(350));
    return
  }
  if (game.phase === "interlude") {
    aiTimer = setTimeout(() => {
      try {
        Conquest.beginShipment(game);
        advance()
      } catch (e) {
        $("boardError").textContent = e.message
      }
    }, moveDelay(250));
    return
  }
  if (human())return;
  aiTimer = setTimeout(() => {
    if (screen !== "board" || !game || human())return;
    try {
      if (game.phase === "shipment")doShip(AIPlayer.choose(game));
      else if (game.phase === "conquest") {
        let a = AIPlayer.choose(game);
        if (a.type === "attack") {
          selected = a.id;
          result = {
            title: "CONQUEST - FORCES",
            player: game.activePlayer,
            rows: [[button("ATT = " + a.attack, null, active().color), button("DEF = " + a.defense, null, game.players[game.territories[a.id].owner].color)], ["PLANNING ATTACK"], []]
          };
          render();
          aiTimer = setTimeout(() => {
            result = null;
            if (screen === "board" && game)doAttack(a)
          }, moveDelay(700))
        } else if (a.type === "relocate") {
          Conquest.relocate(game, a.id);
          advance()
        } else {
          Conquest.pass(game);
          advance()
        }
      }
      else if (game.phase === "development") {
        let a = AIPlayer.choose(game);
        if (a) {
          let p = game.activePlayer;
          Economy.build(game, a.id, a.item, a.payment, a.sea);
          showResult("DEVELOPMENT", p, [[a.item.toUpperCase() + " BUILT"], [], []], 500, a.id)
        } else {
          Economy.end(game);
          advance()
        }
      }
      else apply(AIPlayer.choose(game))
    } catch (e) {
      $("boardError").textContent = e.message
    }
  }, moveDelay(450))
}

// Map review uses independent snapshots; never replace the authoritative game.
function resetMapReview() {
  reviewFrames = [];
  reviewIndex = - 1
}
function buildMapReview() {
  let snapshots = game.economy?.snapshots || [];
  const historical = s => s.year>=0 && s.year<game.year && s.mapState;
  // Year 0 is captured before the first harvest, after setup. Older saved
  // histories can be replayed to recover their exact map states.
  if (new Set(snapshots.filter(historical).map(s => s.year)).size<game.year) {
    try {
      snapshots = Conquest.restore(game).economy.snapshots || snapshots
    } catch (e) {/* Omit unavailable historical maps rather than fabricate them. */}
  }
  // If the game ended after the draft but before the first harvest, recover
  // the completed starting positions directly from the recorded setup moves.
  if (!snapshots.some(s => s.year === 0 && s.mapState)) {
    try {
      const initial = Game.restore(game);
      if (initial.phase !== "draft")snapshots = [Economy.snapshot(initial, 0), ...snapshots]
    } catch (e) {/* No completed starting map is available. */}
  }
  reviewFrames = snapshots.filter(historical).sort((a, b) => a.year - b.year).concat([{year: game.year}]);
  reviewIndex = reviewFrames.length - 1
}
function reviewMap(i) {
  if (!Number.isInteger(i) || i<0 || i>=reviewFrames.length)return;
  reviewIndex = i;
  resetMenu();
  render()
}
// One exit button spans the entire endgame flow, even while viewing map history.
function syncEndgameExit() {
  $("endgameExit").hidden = !(screen === "board" && game && !logOpen && !endGameOpen && (postState || (postDismissed && ["victory", "abandoned"].includes(game.phase))))
}
// Postgame overlay is a fixed pixel stage; statistics never change the final map.
function resetPostgame() {
  resetMapReview();
  $("endgameExit").hidden = true;
  clearTimeout(postTimer);
  postTimer = null;
  postState = null;
  postReport = null;
  postDismissed = false;
  seenEliminated = new Set();
  $("postgame").hidden = true;
  $("postHits").replaceChildren()
}
function closePostgame() {
  clearTimeout(postTimer);
  postTimer = null;
  postState = null;
  $("postgame").hidden = true;
  $("postHits").replaceChildren();
  syncEndgameExit()
}
function openPostgame(page = 0, eliminated = []) {
  resetMapReview();
  clearTimeout(aiTimer);
  clearTimeout(postTimer);
  PixelPanel.cancel();
  postState = {page, frame: page === 0 ? 0: 6, eliminated, filters: {}};
  postReport = Postgame.summarize(game, eliminated.length>0);
  draw();
  drawPostgame();
  animatePostgame()
}
function checkPostgame() {
  if (postState) {
    drawPostgame();
    return true
  }
  if (["victory", "abandoned"].includes(game.phase) && !postDismissed) {
    openPostgame();
    return true
  }
  if (["conquest", "yearend", "development", "production", "shipment", "interlude"].includes(game.phase) && game.phase !== "victory") {
    let out = game.players.filter(p => p.human && !seenEliminated.has(p.id) && !game.territories.some(t => t.owner === p.id)).map(p => p.id);
    if (out.length) {
      out.forEach(i => seenEliminated.add(i));
      openPostgame(0, out);
      return true
    }
  }
  return false
}
function animatePostgame() {
  if (!postState || postState.frame>=6)return;
  postTimer = setTimeout(() => {
    if (!postState)return;
    postState.frame++;
    drawPostgame();
    animatePostgame()
  }, 220)
}
function postAction(action) {
  if (!postState)return;
  if (Postgame.selectFilter(postState, action, game.players)) {
    drawPostgame();
    return
  }
  if (action === "next" && postState.page === 0 && postState.frame<6) {
    clearTimeout(postTimer);
    postTimer = null;
    postState.frame = 6;
    drawPostgame();
    return
  }
  if (action === "new") {
    closePostgame();
    returnSetup(true);
    return
  }
  if (action === "watch") {
    closePostgame();
    advance();
    return
  }
  if (action === "map") {
    if (postState.eliminated.length)return;
    postDismissed = true;
    closePostgame();
    buildMapReview();
    resetMenu();
    render();
    return
  }
  if (postState.eliminated.length && postState.page === 0 && action === "next") {
    postAction("watch");
    return
  }
  clearTimeout(postTimer);
  postTimer = null;
  if (action === "stats" && postState.eliminated.length && postState.page === 0)postState.page = 1;
  else if (action === "return" && postState.eliminated.length)postState.page = 0;
  else if (action === "next") {
    if (postState.page>=Postgame.LAST_PAGE) {
      postAction(postState.eliminated.length ? "return": "map");
      return
    }
    postState.page++
  }
  else if (action === "back")postState.page = Math.max(0, postState.page - 1);
  postState.frame = 6;
  drawPostgame()
}
function drawPostgame() {
  if (!postState)return;
  $("postgame").hidden = false;
  syncEndgameExit();
  let pc = $("postCanvas"), ph = $("postHits"), actions = Postgame.render(pc.getContext("2d"), game, postState, canvas, postReport);
  pc.setAttribute("aria-label", postState.page === 0 && !postState.eliminated.length ? "Campaign results. Tap to continue." : "Campaign results");
  ph.replaceChildren();
  for (let a of actions) {
    let b = document.createElement("button");
    b.type = "button";
    b.className = "pixel-hit";
    b.setAttribute("aria-label", a.label);
    b.title = a.label;
    if (typeof a.selected === "boolean")b.setAttribute("aria-pressed", String(a.selected));
    b.style.left = 100 * a.x / 304 + "%";
    b.style.top = 100 * a.y / 220 + "%";
    b.style.width = 100 * a.w / 304 + "%";
    b.style.height = 100 * a.h / 220 + "%";
    TapAction.bind(b, () => postAction(a.action), true);
    ph.append(b)
  }
  $("postStatus").textContent = postState.eliminated.length && postState.page === 0 ? "Eliminated. Watch game, view stats, or new game.": postState.page === 0 ? (game.phase === "abandoned" ? "Defeat. Game ended early. Tap to continue.": game.players[game.combat.winner].name + " victorious. Tap to continue."): "Game statistics page " + postState.page + " of " + Postgame.LAST_PAGE;
}
// Only the opening result announcement explicitly invites a tap anywhere.
TapAction.bind($("postCanvas"), () => {
  if (postState?.page === 0 && !postState.eliminated.length)postAction("next")
});
bitmapLabel($("endgameExit"), "X", "#fff");
TapAction.bind($("endgameExit"), safe(() => {
  if (!$("endgameExit").hidden)returnSetup(true)
}));
TapAction.bind($("logClose"), closeLog);
$("logLatest").addEventListener("click", () => {
  $("logEntries").scrollTop = $("logEntries").scrollHeight
});
for (let [id, label, color] of [["endGameTitle", "END THIS GAME?", "#bfce72"], ["endGameLine1", "THIS COUNTS AS A DEFEAT.", "#fff"], ["endGameLine2", "VIEW YOUR FINAL STATISTICS.", "#fff"], ["cancelEndGame", "CANCEL", "#fff"], ["confirmEndGame", "END GAME", "#fff"]])bitmapLabel($(id), label, color);
TapAction.bind($("cancelEndGame"), cancelEndGame);
TapAction.bind($("confirmEndGame"), safe(confirmEndGame));
document.addEventListener("keydown", e => {
  if (endGameOpen) {
    if (e.key === "Escape") {
      e.preventDefault();
      cancelEndGame()
    }
    else if (e.key === "Tab") {
      e.preventDefault();
      (document.activeElement === $("cancelEndGame") ? $("confirmEndGame"): $("cancelEndGame")).focus({preventScroll: true})
    }
  } else if (logOpen && e.key === "Escape") {
    e.preventDefault();
    closeLog()
  }
});

for (let [id] of SETUP_FIELDS)TapAction.bind($(id), () => cycleOption(id));
TapAction.bind($("preview"), makePreview);
canvas.addEventListener("click", e => {
  let m = game?.map || previewMap;
  if (!m)return;
  let b = canvas.getBoundingClientRect(), x = Math.floor((e.clientX - b.left) / b.width * W), y = Math.floor((e.clientY - b.top) / b.height * H);
  select(x>=0 && x<W && y>=0 && y<H ? m.grid[y * W + x]: - 1)
});
syncOptions();
TapAction.bind($("splash"), () => {
  if (screen === "splash")show("setup")
});
show("splash");
