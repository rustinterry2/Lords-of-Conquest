/* Keep drafting and stockpile confirmation controls staggered like Year Complete. */
"use strict";
const assert = require("node:assert/strict");
const LOC = require("../generator"), Game = require("../game"), E = require("../economy"), C = require("../conquest"), {makeHarness} = require("./endgame-dialog-tests");
const clone = g => JSON.parse(JSON.stringify(g));
const opts = {humans:2,computers:0,complexity:"expert",startingTerritories:"selected",cities:"all"};
const draft = Game.create(LOC.generate({count:20,seed:"confirm-spacing"}),opts);
const stockpile = clone(draft);
while(stockpile.phase==="draft")Game.move(stockpile,Game.choose(stockpile));
const yearend=clone(stockpile);
while(yearend.phase==="stockpile")Game.move(yearend,Game.choose(yearend));
while(yearend.phase==="production")E.harvest(yearend);
C.beginShipment(yearend);
while(yearend.phase==="shipment")C.ship(yearend,{kind:"pass"});
while(yearend.phase==="conquest")C.pass(yearend);
assert.equal(yearend.phase,"yearend");
function open(g) {
  const h=makeHarness();
  h.evalUI(`game=${JSON.stringify(g)};show("board");render()`);
  return h
}
const buttons=h=>h.elements.get("controlHits").children;
function bounds(h,label) {
  const b=buttons(h).find(b=>b.getAttribute("aria-label")===label);
  assert(b,label+" should be visible");
  const x=parseFloat(b.style.left)*304/100, y=parseFloat(b.style.top)*44/100,
    w=parseFloat(b.style.width)*304/100, height=parseFloat(b.style.height)*44/100;
  return {x,y,w,h:height,cx:x+w/2}
}
function samePosition(a,b) {
  assert(Math.abs(a.cx-b.cx)<1e-6);
  assert(Math.abs(a.y-b.y)<1e-6);
  assert(Math.abs(a.h-b.h)<1e-6)
}
const reference=open(yearend);
const positions=["LOG","INFO","END YEAR"].map(label=>bounds(reference,label));
for(const [g,prompt] of [[draft,"CLAIM THIS TERRITORY?"],[stockpile,"PLACE STOCKPILE HERE?"]]) {
  const h=open(g),e=h.evalUI;
  const before=e("JSON.stringify(game)");
  assert.deepEqual(buttons(h).map(b=>b.getAttribute("aria-label")),["INFO"]);
  const territory=g.territories.find(t=>Game.legal(g,t.id));
  assert(territory);
  const choose=()=>e("select("+territory.id+")");
  choose();
  assert(h.elements.get("controlStatus").textContent.includes(prompt));
  assert.deepEqual(buttons(h).map(b=>b.getAttribute("aria-label")),["INFO","YES","NO"]);
  // Exact centers and rows of the reference: middle center, bottom left/right.
  for(const [i,label] of ["INFO","YES","NO"].entries())samePosition(bounds(h,label),positions[i]);
  const a=bounds(h,"INFO"),b=bounds(h,"YES"),c=bounds(h,"NO");
  assert(a.x>b.x+b.w&&a.x+a.w<c.x);
  assert(a.y+a.h<b.y&&a.y+a.h<c.y);
  // INFO opens scouting, NO clears the selection, YES makes the requested move.
  h.control("INFO");assert.equal(e("menu"),"info");assert.equal(e("JSON.stringify(game)"),before);
  h.control("EXIT");choose();h.control("NO");
  assert.equal(e("selected"),-1);assert.equal(e("JSON.stringify(game)"),before);
  assert.deepEqual(buttons(h).map(b=>b.getAttribute("aria-label")),["INFO"]);
  choose();h.control("YES");
  assert.equal(e("game.history.length"),g.history.length+1);
  assert.equal(e("game.history.at(-1).territory"),territory.id);
  assert.equal(e("game.history.at(-1).phase"),g.phase);
  assert.equal(e(g.phase==="draft"?"game.territories["+territory.id+"].owner":"game.players["+g.activePlayer+"].stockpile"),g.phase==="draft"?g.activePlayer:territory.id);
}
console.log("PASS: both confirmation layouts match Year Complete, blank gaps stay inactive, INFO and NO preserve state, YES commits exactly one selection.");
