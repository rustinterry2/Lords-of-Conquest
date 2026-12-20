/* Node: node tests/menu-spacing-tests.js. */
"use strict";
const assert = require("node:assert/strict"), LOC = require("../generator"), Game = require("../game"), E = require("../economy"), C = require("../conquest"), {makeHarness} = require("./endgame-dialog-tests");
const rowY = [11, 22, 33].map(y => 100 * y / 44);
function button(h, label, row) {
  const b = h.elements.get("controlHits").children.find(b => b.getAttribute("aria-label") === label);
  assert(b, "Missing " + label);
  assert.equal(parseFloat(b.style.top), rowY[row], label + " row");
  return b;
}
function run() {
  // Test canvas text and touch targets together, including empty placeholders.
  const h = makeHarness(), e = h.evalUI;
  e(`let raster=[],selectedMenuAction="";
 const testCtx={fillStyle:"#000",fillRect(x,y,w,h){raster.push({x,y,w,h,c:this.fillStyle})}};
 const testB=name=>({label:name,action:()=>{selectedMenuAction=name}});
 function testMenu(rows,stats=null,title="TEST"){
  raster=[];PixelPanel.render(testCtx,hits,title,[],null,rows,stats,0);
 }
 testMenu([[""],[testB("MOVE"),""],[testB("INFO"),testB("END")]])`);
  button(h, "MOVE", 0);
  button(h, "INFO", 2);
  button(h, "END", 2);
  let white = JSON.parse(e('JSON.stringify(raster.filter(p=>p.c==="#fff"))'));
  assert(white.some(p => p.y === 11));
  assert(!white.some(p => p.y>=22 && p.y<=28));
  assert(white.some(p => p.y === 33));
  h.control("MOVE");
  assert.equal(e("selectedMenuAction"), "MOVE");
  // Preserve a middle-only status, populated top rows and resource displays.
  e('testMenu([[],[testB("THINKING")],[]])');
  button(h, "THINKING", 1);
  e('testMenu([[testB("FIRST")],[testB("SECOND")],[testB("THIRD")]])');
  button(h, "FIRST", 0);
  button(h, "SECOND", 1);
  button(h, "THIRD", 2);
  e('testMenu([[],[testB("BUILD")],[testB("END")]],{values:[["gold",2]],color:"#fff",y:10,scale:1,boxed:true})');
  button(h, "BUILD", 1);
  button(h, "END", 2);
  e('testMenu([[testB("FIRST")],[],[testB("LAST")]])');
  button(h, "FIRST", 0);
  button(h, "LAST", 2);
  e('testMenu([[],["",""],[testB("END")]])');
  button(h, "END", 2);

  // Exercise the actual conquest and shipment menus as well.
  let g = Game.create(LOC.generate({count: 20, seed: "menu-spacing-test", islands: "none", water: "small"}), {humans: 2, computers: 0, complexity: "expert", startingTerritories: "random"});
  while (g.phase === "stockpile")Game.move(g, Game.choose(g));
  while (g.phase === "production")E.harvest(g);
  C.beginShipment(g);
  const own = g.territories.find(t => t.owner === g.activePlayer && t.neighbors.some(id => g.territories[id].owner === t.owner));
  assert(own);
  own.horse = true;
  const sh = makeHarness();
  sh.evalUI(`game=${JSON.stringify(g)};show("board");render()`);
  button(sh, "MAKE SHIPMENT", 0);
  button(sh, "MOVE STOCKPILE", 0);
  button(sh, "INFO", 2);
  button(sh, "END SHIPMENT", 2);
  sh.control("MAKE SHIPMENT");
  assert.equal(sh.evalUI("menu"), "ship-kind");
  while (g.phase === "shipment")C.ship(g, {kind: "pass"});
  assert.equal(g.phase, "conquest");
  const co = makeHarness();
  co.evalUI(`game=${JSON.stringify(g)};show("board");render()`);
  const plan = button(co, "PLAN ATTACK", 0), move = button(co, "MOVE STOCKPILE", 0), info = button(co, "INFO", 2), end = button(co, "END CONQUEST", 2);
  const center = b => parseFloat(b.style.left) + parseFloat(b.style.width) / 2;
  assert(Math.abs(center(plan) - center(info)) <= 100 / 304);
  assert(Math.abs(center(move) - center(end)) <= 100 / 304);
  co.control("PLAN ATTACK");
  assert.equal(co.evalUI("menu"), "attack-target");
  button(co, "EXIT", 2);
  console.log("PASS: two-row spacing, unchanged bottom controls, raster text, touch actions, resource and three-row exceptions, actual shipment and conquest menus.");
}
if (require.main === module)run();
