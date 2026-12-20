/* Node: node tests/endgame-dialog-tests.js — game engine + UI logic, using a minimal DOM/canvas test double. */
"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const read = name => fs.readFileSync(path.join(__dirname, "..", name), "utf8");
function makeHarness(seed = [42, 123]) {
  const html = read("index.html"), elements = new Map(), listeners = {}, timers = new Map();
  let timerId = 0, document;
  const noop = () => {}, canvasCtx = new Proxy({}, {get: (o, k) => k in o ? o[k]: noop});
  function element(id = "") {
    const attributes = {}, events = {}, children = [], selectors = {};
    return {
      id,
      hidden: false,
      inert: false,
      style: {setProperty: noop},
      classList: {add: noop, toggle: noop},
      children,
      set textContent(v) {
        this.text = v;
        children.length = 0
      },
      get textContent() {
        return this.text || ""
      },
      append(...els) {
        children.push(...els)
      },
      replaceChildren(...els) {
        children.length = 0;
        children.push(...els)
      },
      querySelector(sel) {
        return selectors[sel] || (selectors[sel] = element())
      },
      setAttribute(k, v) {
        attributes[k] = v
      },
      getAttribute(k) {
        return attributes[k] ?? null
      },
      addEventListener(k, fn) {
        events[k] = fn
      },
      focus() {
        document.activeElement = this
      },
      remove() {
        elements.delete(id)
      },
      getContext() {
        return canvasCtx
      }
    }
  }
  for (let match of html.matchAll(/id="([^"]+)"/g))elements.set(match[1], element(match[1]));
  document = {
    getElementById: id => elements.get(id) || null,
    createElement: () => element(),
    createDocumentFragment: () => element(),
    body: element("body"),
    documentElement: element("html"),
    activeElement: null,
    addEventListener: (k, fn) => listeners[k] = fn
  };
  for (let id of ["endGameDialog", "postgame", "campaignLog"])elements.get(id).hidden = true;
  const context = vm.createContext({
    document,
    window: {scrollTo: noop, confirm() {
      throw Error("Native confirmation invoked")
    }},
    crypto: {getRandomValues: a => {
      a[0] = seed[0];
      a[1] = seed[1];
      return a
    }},
    setTimeout: fn => {
      timers.set(++timerId, fn);
      return timerId
    },
    clearTimeout: id => timers.delete(id)
  });
  const evalUI = s => vm.runInContext(s, context);
  for (let file of ["generator.js", "game.js", "economy.js", "conquest.js", "ai-strategies.js", "ai-player.js", "map-render.js", "map-icons.js", "tap-action.js", "pixel-panel.js", "postgame.js", "campaign-log.js", "ui.js"])vm.runInContext(read(file), context, {filename: file});
  const click = id => elements.get(id).onclick({detail: 0}), flush = () => {
    let item = timers.entries().next().value;
    assert(item);
    timers.delete(item[0]);
    item[1]()
  };
  const control = label => {
    let hit = elements.get("controlHits").children.find(b => b.getAttribute("aria-label") === label);
    assert(hit, label);
    hit.onclick({detail: 0});
    flush()
  };
  return {html, elements, timers, document, evalUI, click, control, flush, key: key => listeners.keydown({key, preventDefault: noop})};
}
function run() {
  // Use a map seed that starts Blue, so the test opens the dialog before any draft picks.
  const {html, elements, timers, document, evalUI, click, control, key} = makeHarness([2, 123]);
  const dialog = elements.get("endGameDialog");
  assert.match(html, /id="endGameDialog" role="alertdialog" aria-modal="true"/);
  assert.match(html, /id="cancelEndGame"[^>]*>Cancel<\/button><button id="confirmEndGame"/);
  assert.doesNotMatch(read("ui.js"), /window\.confirm\(/);
  evalUI('show("setup")');
  click("preview");
  control("PROCEED");
  control("INFO");
  const initial = evalUI("JSON.stringify(game)");
  control("END GAME");
  assert.equal(dialog.hidden, false);
  assert.equal(document.activeElement.id, "cancelEndGame");
  assert(evalUI('endGameOpen&&$("map").inert&&hits.inert'));
  assert.equal(timers.size, 0);
  evalUI('select(0);schedule();endGame()');
  assert.equal(evalUI("JSON.stringify(game)"), initial);
  assert.equal(timers.size, 0);
  key("Tab");
  assert.equal(document.activeElement.id, "confirmEndGame");
  key("Tab");
  assert.equal(document.activeElement.id, "cancelEndGame");
  click("cancelEndGame");
  assert.equal(dialog.hidden, true);
  assert.equal(evalUI("JSON.stringify(game)"), initial);
  assert(evalUI('!endGameOpen&&!$("map").inert&&!hits.inert&&menu==="info"'));
  assert.equal(document.activeElement.getAttribute("aria-label"), "END GAME");
  control("END GAME");
  key("Escape");
  assert.equal(dialog.hidden, true);
  assert.equal(evalUI("JSON.stringify(game)"), initial);
  control("END GAME");
  click("confirmEndGame");
  assert.equal(dialog.hidden, true);
  assert.equal(evalUI("game.phase"), "abandoned");
  assert.equal(elements.get("postgame").hidden, false);
  assert.equal(evalUI("postState.page"), 0);
  assert.equal(elements.get("postStatus").textContent, "Defeat. Game ended early. Tap to continue.");
  evalUI('postAction("next");postAction("next")');
  assert.equal(evalUI("postState.page"), 1);
  // Repeated confirmation cannot abandon the already-ended campaign.
  click("confirmEndGame");
  assert.equal(evalUI("game.phase"), "abandoned");
  // New-game transitions clear the modal and restore board interactivity.
  evalUI('postAction("new")');
  assert.equal(evalUI("game"), null);
  assert.equal(evalUI("screen"), "setup");
  assert.equal(dialog.hidden, true);
  return "PASS: custom dialog open/focus, modal input blocking, cancel/escape, action dispatch, defeat and statistics, and new game";
}
module.exports = {run, makeHarness};
if (require.main === module)console.log(run());
