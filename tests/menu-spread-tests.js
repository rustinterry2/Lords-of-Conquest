/* Regression for the six menus with widely separated interactive rows. */
"use strict";
const assert = require("node:assert/strict");
const LOC = require("../generator"), Game = require("../game"), Economy = require("../economy"), Conquest = require("../conquest");
const {makeHarness} = require("./endgame-dialog-tests");
const near = (a,b) => Math.abs(a-b)<1e-8;
const g = Game.create(LOC.generate({count:20,seed:"spread-menus",water:"small"}),{
  humans:2,computers:0,complexity:"expert",startingTerritories:"random",cities:"all",chance:"high"
});
while (g.phase==="stockpile")Game.move(g,Game.choose(g));
g.activePlayer=0;
const own = g.territories.find(t=>t.owner===0 && t.neighbors.some(id=>g.territories[id].owner===0));
assert(own);
const destination=own.neighbors.map(id=>g.territories[id]).find(t=>t.owner===0);
for(const t of g.territories)Object.assign(t,{horse:false,weapon:false,catapult:false,city:false,boats:[]});
own.seas=[0]; destination.seas=[0];
Object.assign(g.players[0].resources,{gold:30,iron:30,coal:30,timber:30});
Economy.init(g);
function start(state) {
  const h=makeHarness(),e=h.evalUI;
  e(`let capturedRows,capturedStats;const panelRender=PixelPanel.render;
    PixelPanel.render=(ctx,hit,title,players,active,rows,stats,...rest)=>{
      capturedRows=rows;capturedStats=stats;return panelRender(ctx,hit,title,players,active,rows,stats,...rest)
    };game=${JSON.stringify(state)};show("board");render()`);
  return h
}
function layout(h,top,bottom) {
  const buttons=h.elements.get("controlHits").children;
  assert.deepEqual(buttons.map(b=>b.getAttribute("aria-label")),[...top,...bottom]);
  for(const b of buttons) {
    const label=b.getAttribute("aria-label"),y=parseFloat(b.style.top)*44/100,
      width=parseFloat(b.style.width)*304/100,height=parseFloat(b.style.height)*44/100;
    assert(near(y,top.includes(label)?11:33),label+" must be on its intended outer row");
    assert(near(width,label.length*6-1),label+" must fit without truncation");
    assert(near(height,7),label+" tight height");
  }
}
const e0=JSON.stringify(g);
g.phase="development";
const dev=start(g), d=dev.evalUI;
layout(dev,["WEAPON","CITY","BOAT","CATAPULT"],["INFO","END DEV"]);
assert.equal(d("capturedStats.y"),21);
dev.control("INFO");
layout(dev,["FORCE COUNT","STOCKPILES","TERRITORY INFO"],["END GAME","LOG","EXIT"]);
dev.control("EXIT");
dev.control("WEAPON");
d(`select(${own.id})`);
layout(dev,["CHANGE PAYMENT/PORT"],["BUILD","REPLAN","EXIT"]);
const materials=d("capturedRows[1][0]");
dev.control("CHANGE PAYMENT/PORT");
assert.notEqual(d("capturedRows[1][0]"),materials);
dev.control("REPLAN");
assert.equal(d("menu"),"build-target");
d('enter("main")');
dev.control("CATAPULT");
d(`select(${own.id})`);
layout(dev,[],["BUILD","REPLAN","EXIT"]);
assert.equal(d("capturedRows[0][0]"),"10 GOLD + 10 IRON");
assert.equal(d("capturedRows[1][0]"),"10 COAL + 10 TIMBER");
const ship=JSON.parse(e0);
ship.phase="interlude";Conquest.beginShipment(ship);ship.activePlayer=0;
Object.assign(ship.territories[own.id],{horse:true,weapon:true,catapult:true});
const s=start(ship),se=s.evalUI;
se(`menu="ship-confirm";kind="horse";source=${own.id};selected=${destination.id};choice=0;shipCargo=null;shipCatCargo=null;render()`);
assert(se("shipChoices(kind,source,selected).length>1"));
layout(s,["CHANGE CARGO/ROUTE"],["SHIP","REPLAN","EXIT"]);
const route=se("capturedRows[1][0]");
s.control("CHANGE CARGO/ROUTE");
assert.notEqual(se("capturedRows[1][0]"),route);
s.control("REPLAN");
assert.equal(se("menu"),"ship-target");
// Single-option confirmations do not create a phantom change button.
se(`kind="weapon";menu="ship-confirm";source=${own.id};selected=${destination.id};choice=0;render()`);
layout(s,[],["SHIP","REPLAN","EXIT"]);
const battle=JSON.parse(e0);
battle.phase="interlude";Conquest.begin(battle);battle.activePlayer=0;
const target=battle.territories.find(t=>t.owner===1&&t.neighbors.some(id=>battle.territories[id].owner===0));
assert(target);
const attacker=battle.territories[target.neighbors.find(id=>battle.territories[id].owner===0)];
Object.assign(attacker,{horse:true,weapon:true,catapult:true,boats:[0]});
target.seas=[0];attacker.seas=[0];
const b=start(battle),be=b.evalUI;
b.control("PLAN ATTACK");
be(`select(${target.id})`);
layout(b,["BRING FORCES"],["REPLAN","ATTACK","EXIT"]);
assert(be('capturedRows[1][0].label.startsWith("ATT = ")&&!capturedRows[1][0].action'));
assert(be('capturedRows[1][1].label.startsWith("DEF = ")&&!capturedRows[1][1].action'));
b.control("BRING FORCES");
layout(b,["HORSE","WEAPON","BOAT","CATAPULT"],["NEXT PLAN","BACK","EXIT"]);
assert.equal(be("capturedRows[1][0]"),"WHAT DO YOU WANT TO BRING?");
b.control("HORSE");
assert.equal(be("menu"),"reinforce-source");
b.control("BACK");
be(`select(${attacker.id})`);
assert.equal(be("menu"),"reinforce-kind-at");
layout(b,["HORSE","WEAPON","BOAT","CATAPULT"],["BACK","EXIT"]);
b.control("BACK");
assert.equal(be("menu"),"reinforce");
b.control("BACK");
assert.equal(be("menu"),"forces");
b.control("REPLAN");
assert.equal(be("menu"),"attack-target");
console.log("PASS: scouting, development, construction, shipment, attack planning and both reinforcement menus use separated button rows with precise hitboxes and working actions.");
