/* Regression for accidental taps between visible pixel-menu labels. */
"use strict";
const assert = require("node:assert/strict");
const LOC = require("../generator"), Game = require("../game"), E = require("../economy"), C = require("../conquest");
const Panel = require("../pixel-panel"), TapAction = require("../tap-action"), {makeHarness} = require("./endgame-dialog-tests");
function rectFor(b, w = 304, h = 44) {
  const x = parseFloat(b.style.left) * w / 100, y = parseFloat(b.style.top) * h / 100,
    width = parseFloat(b.style.width) * w / 100, height = parseFloat(b.style.height) * h / 100;
  return {left: x, top: y, right: x + width, bottom: y + height}
}
const near = (a, b) => Math.abs(a - b) < 1e-8;
const hit = (r, x, y) => x >= r.left && x < r.right && y >= r.top && y < r.bottom;
function development() {
  const g = Game.create(LOC.generate({count: 20, seed: "tight-hit-dev", water: "small"}), {
    humans: 2, computers: 0, complexity: "expert", startingTerritories: "random", cities: "all"
  });
  while (g.phase === "stockpile")Game.move(g, Game.choose(g));
  g.phase = "development";
  g.activePlayer = 0;
  Object.assign(g.players[0].resources, {gold: 8, iron: 2, coal: 2, timber: 2});
  const territory = g.territories.find(t => t.owner === 0);
  territory.seas = [0]; // Ensure the test has the same three build options as the screenshot.
  E.init(g);
  const h = makeHarness(), e = h.evalUI;
  e(`game=${JSON.stringify(g)};show("board");render()`);
  const buttons = () => h.elements.get("controlHits").children;
  const get = label => {
    const b = buttons().find(x => x.getAttribute("aria-label") === label);
    assert(b, "Missing " + label);
    b.getBoundingClientRect = () => rectFor(b);
    return b
  };
  const city = get("CITY"), end = get("END DEV"), info = get("INFO"), boat = get("BOAT"), weapon = get("WEAPON");
  assert(!buttons().some(b => b.getAttribute("aria-label") === "END DEV."));
  for (const b of [city, end, info, boat, weapon]) {
    const r = rectFor(b), label = b.getAttribute("aria-label");
    assert(near(r.right - r.left, label.length * 6 - 1), label + " exact width");
    assert(near(r.bottom - r.top, 7), label + " exact height");
  }
  assert(near(rectFor(city).top, 11));
  assert(near(rectFor(end).top, 33));
  const before = e("JSON.stringify(game)");
  // The old bottom-right cell would claim this point below the right half of CITY.
  const gaps = [[176, 19], [176, 25], [176, 30.5], [176, 34], [200, 34], [290, 35], [235, 31]];
  for (const [x,y] of gaps) {
    assert(!buttons().some(b => hit(rectFor(b), x, y)), "Whitespace is not a button: " + [x,y]);
    // Simulate a browser choosing the nearest button even outside its rect.
    end.onclick({detail: 1, clientX: x, clientY: y});
    city.onclick({detail: 1, clientX: x, clientY: y});
    assert.equal(e("JSON.stringify(game)"), before);
    assert.equal(e("menu"), "main");
    assert.equal(e("PixelPanel.busy()"), false)
  }
  city.onclick({detail: 1, clientX: 170.5, clientY: 14.5});
  h.flush();
  assert.equal(e("menu"), "build-target");
  assert.equal(e("kind"), "city");
  assert.equal(e("JSON.stringify(game)"), before);
  e('resetMenu();render()');
  const selected = get("END DEV"), r = rectFor(selected);
  selected.onclick({detail: 1, clientX: (r.left + r.right) / 2, clientY: (r.top + r.bottom) / 2});
  h.flush();
  assert.notEqual(e("JSON.stringify(game)"), before);
}
function touchsafety() {
  function fixture() {
    const listeners = {}, count = {n: 0};
    const el = {
      addEventListener: (name, fn) => listeners[name] = fn,
      getBoundingClientRect: () => ({left: 100, top: 200, right: 150, bottom: 225})
    };
    TapAction.bind(el, () => count.n++, true);
    const start = (x,y) => listeners.touchstart({touches:[{identifier:1,clientX:x,clientY:y}]});
    const end = (x,y) => listeners.touchend({changedTouches:[{identifier:1,clientX:x,clientY:y}],cancelable:true,preventDefault(){}});
    return {el, count, start, end}
  }
  let t=fixture();
  t.el.onclick({detail:1,clientX:125,clientY:225});
  t.el.onclick({detail:1,clientX:151,clientY:213});
  assert.equal(t.count.n,0);
  t.el.onclick({detail:1,clientX:125,clientY:213});
  assert.equal(t.count.n,1);
  t=fixture();
  t.start(125,199);t.end(125,202); // near-button touch retargeted by browser
  t.el.onclick({detail:1,clientX:125,clientY:211}); // synthetic click must still be ignored
  assert.equal(t.count.n,0);
  t.start(125,223);t.end(125,226); // release in the gap
  t.el.onclick({detail:1,clientX:125,clientY:223});
  assert.equal(t.count.n,0);
  t.start(125,212);t.end(125,212);
  t.el.onclick({detail:1,clientX:125,clientY:212});
  assert.equal(t.count.n,1,"A valid tap fires only once");
  t.el.onclick({detail:0});
  assert.equal(t.count.n,2,"Keyboard activation remains supported")
}
function otherMenus() {
  const h=makeHarness(), e=h.evalUI;
  e(`const testB=label=>({label,action:()=>{}});
    PixelPanel.render(panelCtx,hits,"MAP SELECTION",[],null,[[testB("PROCEED")],[],[testB("BACK")]],null,0)`);
  const find=label=>h.elements.get("controlHits").children.find(b=>b.getAttribute("aria-label")===label);
  let r=rectFor(find("PROCEED"));
  assert(near(r.bottom-r.top,14));
  assert(near(r.right-r.left,(7*6-1)*2));
  assert(near(r.top,12));
  e(`PixelPanel.render(panelCtx,hits,"TEST",[],null,[[testB("THIS IS AN EXCESSIVELY LONG LABEL"),testB("B"),testB("C"),testB("D")],[],[testB("|<"),testB("<"),testB(">"),testB(">|")]],null,0)`);
  const box=Panel.textBounds("THIS IS AN EXCESSIVELY LONG LABEL",40+261/8,11,1,true,261/4-3);
  assert(box.str.endsWith("."));
  r=rectFor(find("THIS IS AN EXCESSIVELY LONG LABEL"));
  assert(near(r.left,box.x)&&near(r.right-r.left,box.w));
  for(const label of ["|<","<",">",">|"]) {
    r=rectFor(find(label));
    assert(near(r.right-r.left,label.length*6-1));
    assert(near(r.top,33)&&near(r.bottom,40));
  }
}
function postgame() {
  const g=Game.create(LOC.generate({count:20,seed:"tight-stats"}),{humans:1,computers:7,startingTerritories:"random"});
  while(g.phase==="stockpile")Game.move(g,Game.choose(g));
  C.abandon(g);
  const h=makeHarness(), e=h.evalUI;
  e(`game=${JSON.stringify(g)};show("board");render();postState.frame=6;drawPostgame()`);
  const canvas=h.elements.get("postCanvas");
  canvas.onclick({detail:0}); // retain the explicitly announced opening tap
  assert.equal(e("postState.page"),1);
  for(let page=1;page<=8;page++) {
    e(`postState.page=${page};drawPostgame()`);
    canvas.onclick({detail:0});
    assert.equal(e("postState.page"),page,"Stats whitespace is inactive");
    const buttons=h.elements.get("postHits").children;
    for(const b of buttons) {
      const r=rectFor(b,304,220);
      assert(near(r.bottom-r.top,7));
      assert(near(r.right-r.left,b.getAttribute("aria-label").length*6-1));
      assert(r.left>=0&&r.right<=304&&r.top>=0&&r.bottom<=220)
    }
  }
  const back=h.elements.get("postHits").children.find(b=>b.getAttribute("aria-label")==="BACK");
  back.onclick({detail:0});
  assert.equal(e("postState.page"),7)
}
development();touchsafety();otherMenus();postgame();
console.log("PASS: precise text hitboxes, inactive gaps below CITY, valid taps, rejected nearby touches and synthetic clicks, keyboard, scaled and truncated labels, map arrows and statistics navigation.");
