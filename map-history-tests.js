/* Node: node map-history-tests.js — replay, stored snapshots, map rendering, and endgame controls. */
"use strict";
const assert=require("node:assert/strict"),LOC=require("./generator.js"),Game=require("./game.js"),Economy=require("./economy.js"),Conquest=require("./conquest.js"),{makeHarness}=require("./endgame-dialog-tests.js");
const pack=g=>({
 territories:g.territories.map(t=>({owner:t.owner,city:!!t.city,horse:!!t.horse,weapon:!!t.weapon,catapult:!!t.catapult,boats:t.boats.slice()})),
 players:g.players.map(p=>({stockpile:p.stockpile,resources:{...p.resources}}))
});
function campaign(victory){
 const map=LOC.generate({count:30,water:"small",islands:"none",shape:"regular",boundary:false,abundance:"high",seed:victory?"history-win":"history-quit"});
 const g=Game.create(map,{humans:1,computers:2,startingTerritories:"random",complexity:"expert",difficulty:5,chance:"high",cities:victory?3:"all",speed:"medium"});
 while(g.phase==="stockpile")Game.move(g,Game.choose(g));
 const observed=new Map();
 for(let i=0;i<200&&!["victory","abandoned"].includes(g.phase);i++){
  if(!victory&&g.year===4&&g.phase==="development"){Conquest.abandon(g);break}
  if(g.phase==="production")Economy.harvest(g);
  else if(g.phase==="development"){
   if(g.activePlayer===0){
    const item=victory&&g.year>=3?"city":"weapon";
    for(const t of g.territories)if(Economy.legalBuild(g,t.id,item,"materials")){Economy.build(g,t.id,item,"materials");break}else if(Economy.legalBuild(g,t.id,item,"gold")){Economy.build(g,t.id,item,"gold");break}
   }
   Economy.end(g)
  }else if(g.phase==="interlude")Conquest.beginShipment(g);
  else if(g.phase==="shipment"){
   const opts=Conquest.shipments(g),choice=opts.find(a=>a.kind==="horse")||opts.find(a=>a.kind==="stockpile")||opts[0];
   Conquest.ship(g,choice)
  }else if(g.phase==="conquest"){
   let a=g.activePlayer===0&&g.year===1&&!g.combat.used&&g.territories.flatMap(t=>Conquest.plans(g,t.id)).filter(a=>a.prob>.6).sort((a,b)=>b.prob-a.prob)[0];
   if(a)Conquest.attack(g,a.id,a.horse,a.weapon,a.boat??null,a.sea??null,a.catapult??null);else Conquest.pass(g)
  }else if(g.phase==="yearend"){observed.set(g.year,pack(g));Conquest.next(g)}else throw Error(g.phase)
 }
 assert.equal(g.phase,victory?"victory":"abandoned");assert(g.year>=4);
 observed.set(g.year,pack(g));
 for(const [year,state] of observed)assert.deepEqual(g.economy.snapshots.find(s=>s.year===year).mapState,state);
 assert.deepEqual(Conquest.restore(g).economy.snapshots,g.economy.snapshots);
 const first=g.economy.snapshots.find(s=>s.year===1),view=Economy.mapView(g,first);
 assert.equal(view.year,1);assert.deepEqual(pack(view),observed.get(1));assert.notDeepEqual(pack(view),pack(g));
 // Changing the reconstructed view cannot change saved unit or stockpile values.
 view.players[0].resources.gold=-1;view.territories[0].boats.push(999);
 assert.deepEqual(first.mapState,observed.get(1));
 return {g,observed}
}
function uiTest(g,observed,legacy=false){
 const {evalUI,control,elements}=makeHarness();
 const input=JSON.parse(JSON.stringify(g));if(legacy)for(const s of input.economy.snapshots)delete s.mapState;
 evalUI(`game=${JSON.stringify(input)};show("board");
  let shownMap,shownRows,shownStats,shownTitle;
  const drawIcons=RetroIcons.draw,drawPanel=PixelPanel.render;
  RetroIcons.draw=(ctx,grid,w,h,s,territories,players,multiplier,colors,flash)=>{
   shownMap={territories:territories.map(t=>({owner:t.owner,city:!!t.city,horse:!!t.horse,weapon:!!t.weapon,catapult:!!t.catapult,boats:t.boats.slice()})),players:players.map(p=>({stockpile:p.stockpile,resources:{...p.resources}}))};
   return drawIcons(ctx,grid,w,h,s,territories,players,multiplier,colors,flash)
  };
  PixelPanel.render=(ctx,hit,title,players,active,rows,stats,delay)=>{
   shownTitle=title;shownRows=rows.map(row=>row.map(c=>typeof c==="string"?c:c.label));shownStats=stats;
   return drawPanel(ctx,hit,title,players,active,rows,stats,delay)
  };render();`);
 const parsed=expr=>JSON.parse(evalUI("JSON.stringify("+expr+")"));
 const finalBefore=evalUI("JSON.stringify(game)");
 const assertYear=(year,final=false)=>{
  assert.deepEqual(parsed("shownMap"),observed.get(year));
  const rows=parsed("shownRows");
  assert.equal(rows[0][0],g.phase==="victory"?g.players[g.combat.winner].name+" VICTORIOUS":"DEFEAT - ENDED EARLY");
  assert.equal(rows[0][1],"YEAR "+year+(final?" FINAL":""));
  assert.deepEqual(rows[1],["GAME STATS","NEW GAME","INFO"]);
  assert.deepEqual(rows[2],["|<","<",">",">|"]);
  assert.equal(evalUI("shownTitle"),final?(g.phase==="victory"?"VICTORY":"CAMPAIGN ENDED"):"YEAR-END MAP");
  assert.equal(evalUI("JSON.stringify(game)"),finalBefore)
 };
 const has=label=>elements.get("controlHits").children.some(b=>b.getAttribute("aria-label")===label);
 const openMap=()=>{
  evalUI('while(postState.page<Postgame.LAST_PAGE)postAction("next")');
  const hit=elements.get("postHits").children.find(b=>b.getAttribute("aria-label")==="VIEW FINAL MAP");assert(hit);hit.onclick({detail:0})
 };
 openMap();assertYear(g.year,true);assert(has("FIRST YEAR"));assert(has("PREVIOUS YEAR"));assert(!has("NEXT YEAR"));assert(!has("LAST YEAR"));
 control("FIRST YEAR");assertYear(1);assert(!has("FIRST YEAR"));assert(!has("PREVIOUS YEAR"));assert(has("LAST YEAR"));control("LAST YEAR");assertYear(g.year,true);
 for(let y=g.year-1;y>=1;y--){control("PREVIOUS YEAR");assertYear(y)}
 assert(!has("FIRST YEAR"));assert(!has("PREVIOUS YEAR"));assert(has("NEXT YEAR"));assert(has("LAST YEAR"));
 // Inspect historical information, not final stockpiles/territory ownership.
 control("INFO");control("STOCKPILES");assert.equal(evalUI("shownTitle"),"STOCKPILES - YEAR 1");
 assert.equal(parsed("shownStats").values.find(([k])=>k==="gold")[1],observed.get(1).players[0].resources.gold);
 control("BACK");control("TERRITORY INFO");evalUI("select(0)");assert.equal(evalUI("shownTitle"),"TERRITORY INFO - YEAR 1");
 assert(parsed("shownRows")[0][0].includes(g.players[observed.get(1).territories[0].owner].name));
 control("EXIT");assertYear(1);
 for(let y=2;y<=g.year;y++){control("NEXT YEAR");assertYear(y,y===g.year)}
 control("PREVIOUS YEAR");control("LAST YEAR");assertYear(g.year,true);
 // Game Stats always opens final statistics and reopening the map resets to final.
 control("PREVIOUS YEAR");control("GAME STATS");assert.equal(evalUI("postState.page"),1);
 assert.deepEqual(parsed("shownMap"),observed.get(g.year));assert.equal(evalUI("JSON.stringify(game)"),finalBefore);
 openMap();assertYear(g.year,true);
 control("NEW GAME");assert.equal(evalUI("reviewIndex"),-1);assert.equal(evalUI("reviewFrames.length"),0);assert.equal(evalUI("game"),null);
}
function run(){
 for(const victory of [false,true]){const {g,observed}=campaign(victory);uiTest(g,observed);uiTest(g,observed,true)}
 // A first-year quit has only one (final) map with both directions disabled.
 const {evalUI,control,elements}=makeHarness();evalUI('show("setup")');elements.get("preview").onclick({detail:0});control("PROCEED");control("INFO");control("END GAME");elements.get("confirmEndGame").onclick({detail:0});evalUI('while(postState.page<Postgame.LAST_PAGE)postAction("next");postAction("map")');
 assert.equal(evalUI("reviewFrames.length"),1);
 assert(!elements.get("controlHits").children.some(b=>["FIRST YEAR","PREVIOUS YEAR","NEXT YEAR","LAST YEAR"].includes(b.getAttribute("aria-label"))));
 const Panel=require("./pixel-panel.js"),pixels=[];Panel.text({fillRect:(x,y)=>pixels.push([x,y])},"|",0,0);assert.deepEqual(pixels,Array.from({length:7},(_,i)=>[2,i]));
 return "PASS: four navigation symbols and hit targets, first/last jumps, year-by-year navigation, exact snapshots, historical info, immutable final stats, and first-year exit"
}
module.exports={run};if(require.main===module)console.log(run());
