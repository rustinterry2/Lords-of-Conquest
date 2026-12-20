/* Regression for the information-first gameplay menus, with tight hit targets. */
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
  e(`let capturedRows,capturedStats,raster=[];const panelRender=PixelPanel.render;
    const testCtx={fillStyle:"#000",fillRect(x,y,w,h){raster.push({x,y,w,h,c:this.fillStyle})}};
    PixelPanel.render=(ctx,hit,title,players,active,rows,stats,...rest)=>{
      capturedRows=rows;capturedStats=stats;raster=[];return panelRender(testCtx,hit,title,players,active,rows,stats,...rest)
    };game=${JSON.stringify(state)};show("board");render()`);
  return h
}
function layout(h,top,bottom,firstY=11) {
  const buttons=h.elements.get("controlHits").children;
  assert.deepEqual(buttons.map(b=>b.getAttribute("aria-label")),[...top,...bottom]);
  for(const b of buttons) {
    const label=b.getAttribute("aria-label"),y=parseFloat(b.style.top)*44/100,
      width=parseFloat(b.style.width)*304/100,height=parseFloat(b.style.height)*44/100;
    assert(near(y,top.includes(label)?firstY:33),label+" must be on its intended row");
    assert(near(width,label.length*6-1),label+" must fit without truncation");
    assert(near(height,7),label+" tight height");
  }
}
function inverted(h,label,row=0) {
  const raster=JSON.parse(h.evalUI("JSON.stringify(raster)")), y=11+row*11;
  const box=raster.find(p=>p.c==="#ccc"&&p.y===y-1&&p.h===9&&p.w===label.length*6+1);
  assert(box,"Tight light gray background for "+label);
  assert(raster.some(p=>p.c==="#000"&&p.y>=y&&p.y<y+7&&p.x>box.x&&p.x<box.x+box.w-1),"Black glyphs for "+label);
  for(const b of h.elements.get("controlHits").children)assert(parseFloat(b.style.top)*44/100>=y+11,"Status is above all actions");
}
const e0=JSON.stringify(g);
g.phase="development";
const dev=start(g), d=dev.evalUI;
layout(dev,["WEAPON","CITY","BOAT","CATAPULT"],["INFO","END DEV"],22);
assert.equal(d("capturedStats.y"),10);
assert(d('raster.some(p=>p.y===9&&p.h===9&&p.c===game.players[0].color)'));
dev.control("INFO");
layout(dev,["FORCE COUNT","STOCKPILES","TERRITORY INFO"],["END GAME","LOG","EXIT"]);
dev.control("EXIT");
dev.control("WEAPON");
d(`select(${own.id})`);
layout(dev,["CHANGE PAYMENT/PORT"],["BUILD","REPLAN","EXIT"],22);
const materials=d("capturedRows[0][0]");
inverted(dev,materials);
dev.control("CHANGE PAYMENT/PORT");
assert.notEqual(d("capturedRows[0][0]"),materials);
inverted(dev,d("capturedRows[0][0]"));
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
layout(s,["CHANGE CARGO/ROUTE"],["SHIP","REPLAN","EXIT"],22);
const route=se("capturedRows[0][0]");
inverted(s,route);
s.control("CHANGE CARGO/ROUTE");
assert.notEqual(se("capturedRows[0][0]"),route);
inverted(s,se("capturedRows[0][0]"));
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
layout(b,["BRING FORCES"],["REPLAN","ATTACK","EXIT"],22);
assert(be('capturedRows[0][0].label.startsWith("ATT = ")&&!capturedRows[0][0].action'));
assert(be('capturedRows[0][1].label.startsWith("DEF = ")&&!capturedRows[0][1].action'));
inverted(b,be("capturedRows[0][2]"));
assert(be('raster.some(p=>p.y===11&&p.c===game.players[0].color)'));
assert(be('raster.some(p=>p.y===11&&p.c===game.players[1].color)'));
b.control("BRING FORCES");
layout(b,["HORSE","WEAPON","BOAT","CATAPULT"],["NEXT PLAN","BACK","EXIT"],22);
assert.equal(be("capturedRows[0][0]"),"WHAT DO YOU WANT TO BRING?");
inverted(b,"WHAT DO YOU WANT TO BRING?");
b.control("HORSE");
assert.equal(be("menu"),"reinforce-source");
b.control("BACK");
be(`select(${attacker.id})`);
assert.equal(be("menu"),"reinforce-kind-at");
layout(b,["HORSE","WEAPON","BOAT","CATAPULT"],["BACK","EXIT"],22);
inverted(b,be("capturedRows[0][0]"));
b.control("BACK");
assert.equal(be("menu"),"reinforce");
b.control("BACK");
assert.equal(be("menu"),"forces");
b.control("REPLAN");
assert.equal(be("menu"),"attack-target");
console.log("PASS: scouting, development, construction, shipment, attack planning and both reinforcement menus place read-only information above actions; reverse-video labels, precise hitboxes and working actions.");
