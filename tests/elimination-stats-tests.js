/* Elimination stats are navigable without ending or modifying the campaign. */
"use strict";
const assert = require("node:assert/strict");
const LOC = require("../generator"), Game = require("../game"), E = require("../economy"), C = require("../conquest");
const {makeHarness} = require("./endgame-dialog-tests");
const g=Game.create(LOC.generate({count:20,seed:"elimination-stats",water:"small"}),{
  humans:1,computers:2,complexity:"expert",startingTerritories:"random",cities:"all"
});
while(g.phase==="stockpile")Game.move(g,Game.choose(g));
while(g.phase==="development")E.end(g);
while(g.phase==="production")E.harvest(g);
C.begin(g);
g.territories.forEach(t=>{if(t.owner===0)t.owner=1});
g.players[0].stockpile=null;
g.activePlayer=1;
assert.equal(g.phase,"conquest");
assert(!g.territories.some(t=>t.owner===0));
function open(){
  const h=makeHarness(),e=h.evalUI;
  e(`game=${JSON.stringify(g)};show("board");render()`);
  assert(e("postState.eliminated.includes(0)"));
  return h
}
function buttons(h){return h.elements.get("postHits").children}
function labels(h){return buttons(h).map(b=>b.getAttribute("aria-label"))}
function click(h,label){
  const b=buttons(h).find(b=>b.getAttribute("aria-label")===label);
  assert(b,"Missing "+label);b.onclick({detail:0})
}
let h=open(),e=h.evalUI;
const before=e("JSON.stringify(game)");
assert.deepEqual(labels(h),["WATCH GAME","VIEW STATS","NEW GAME"]);
const rects=buttons(h).map(b=>({
  x:parseFloat(b.style.left)*304/100,w:parseFloat(b.style.width)*304/100,
  y:parseFloat(b.style.top)*220/100,h:parseFloat(b.style.height)*220/100,
  label:b.getAttribute("aria-label")
}));
const near=(a,b)=>Math.abs(a-b)<1e-8;
for(const r of rects){
  assert(near(r.w,r.label.length*6-1)&&near(r.h,7));
  assert(near(r.y,203));
}
assert(rects[0].x+rects[0].w<rects[1].x&&rects[1].x+rects[1].w<rects[2].x);
assert.equal(e("postReport.history.at(-1).year"),g.year);
assert.equal(e("postReport.history.at(-1).values[0].land"),0);
assert.equal(e("postReport.final[0].land"),0);
assert.equal(e("JSON.stringify(game)"),before);
click(h,"VIEW STATS");
assert.equal(e("postState.page"),1);
assert.equal(e("postState.frame"),6);
assert.equal(h.timers.size,0,"Game and animation paused during stats");
assert.match(h.elements.get("postStatus").textContent,/Game statistics page 1/);
click(h,"BACK");
assert.equal(e("postState.page"),0);
assert.deepEqual(labels(h),["WATCH GAME","VIEW STATS","NEW GAME"]);
click(h,"VIEW STATS");
for(let page=1;page<8;page++){
  assert.equal(e("postState.page"),page);
  assert.equal(e("JSON.stringify(game)"),before);
  click(h,"NEXT");
}
assert.equal(e("postState.page"),8);
assert.deepEqual(labels(h),["RETURN TO ELIMINATION","WATCH GAME","NEW GAME","BACK"]);
assert(!labels(h).includes("VIEW FINAL MAP"));
click(h,"BACK");
assert.equal(e("postState.page"),7);
click(h,"BLUE");
assert.equal(e("postState.filters[7]"),"player:0");
click(h,"NEXT");
click(h,"RETURN TO ELIMINATION");
assert.equal(e("postState.page"),0);
assert.equal(e("JSON.stringify(game)"),before);
assert.equal(e("postDismissed"),false);
click(h,"WATCH GAME");
assert(e("!postState&&game.phase==='conquest'"));
assert.equal(e("JSON.stringify(game)"),before);
assert(h.timers.size>0,"Watch resumes AI");
h=open();click(h,"VIEW STATS");h.click("endgameExit");
assert.equal(h.evalUI("screen"),"setup");
h=open();click(h,"NEW GAME");assert.equal(h.evalUI("screen"),"setup");
console.log("PASS: elimination View Stats, tight hit targets, all report pages and filters, current position, return, watch, new game, X, and unchanged live campaign.");
