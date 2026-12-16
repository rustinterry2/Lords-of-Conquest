/* Node: node unit-history-tests.js */
"use strict";
const LOC=require("./generator.js"),G=require("./game.js"),E=require("./economy.js"),C=require("./conquest.js"),PG=require("./postgame.js");
function run(){
 let checks=0;const check=(v,m)=>{checks++;if(!v)throw Error(m)},equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 let game=G.create(LOC.generate({count:20,seed:"unit-history"}),{humans:1,computers:1,complexity:"expert",startingTerritories:"random",cities:"all"});
 while(game.phase==="stockpile")G.move(game,G.choose(game));
 function validate(s,g){for(let p of g.players){let v=s.values[p.id],own=g.territories.filter(t=>t.owner===p.id);for(let [k,field] of [["catapults","catapult"],["weapons","weapon"],["horses","horse"]])check(v[k]===own.filter(t=>t[field]).length,k);check(v.boats===own.reduce((n,t)=>n+t.boats.length,0),"boats");check(v.military===v.catapults+v.weapons+v.horses+v.boats,"military sum");for(let k of E.types)check(v[k]===p.resources[k],"resource balance "+k);check(v.economic===E.types.reduce((n,k)=>n+p.resources[k],0),"economic sum")}}
 validate(E.snapshot(game,0),game);
 let years=0;
 for(let year=1;year<=8&&game.phase!=="victory";year++){
  while(game.phase==="development"){let a=E.choose(game);if(a)E.build(game,a.id,a.item,a.payment,a.sea);else E.end(game)}
  while(game.phase==="production")E.harvest(game);C.beginShipment(game);while(game.phase==="shipment")C.ship(game,C.chooseShipment(game));
  while(game.phase==="conquest"){let a=C.choose(game);if(a.type==="attack")C.attack(game,a.id,a.horse,a.weapon,a.boat??null,a.sea??null,a.catapult??null);else if(a.type==="relocate")C.relocate(game,a.id);else C.pass(game)}
  validate(game.economy.snapshots.at(-1),game);years++;
  if(game.phase==="yearend"&&year<8)C.next(game)
 }
 check(equal(game.economy.snapshots,C.restore(JSON.parse(JSON.stringify(game))).economy.snapshots),"replay snapshots");
 const legacy=JSON.parse(JSON.stringify(game));for(let s of legacy.economy.snapshots)for(let v of s.values)for(let k of ["catapults","weapons","horses","boats","economic","gold","iron","coal","timber"])delete v[k];
 check(equal(PG.summarize(legacy).history,game.economy.snapshots),"legacy reconstruction");
 const synthetic={players:[{id:0,name:"Blue",color:"#7FD3DE"},{id:1,name:"Red",color:"#DE8B87"}],phase:"abandoned",abandonedBy:0};
 const history=[{year:0,values:[{military:0,catapults:0,weapons:0,horses:0,boats:0,economic:0,gold:0,iron:0,coal:0,timber:0},{military:0,catapults:0,weapons:0,horses:0,boats:0,economic:0,gold:0,iron:0,coal:0,timber:0}]},{year:1,values:[{military:10,catapults:1,weapons:2,horses:3,boats:4,economic:100,gold:10,iron:20,coal:30,timber:40},{military:4,catapults:1,weapons:1,horses:1,boats:1,economic:10,gold:1,iron:2,coal:3,timber:4}]}];
 let texts=[],lines=[],old=globalThis.PixelPanel;
 globalThis.PixelPanel={text(ctx,str,x,y,color,scale,center,max){texts.push({str:String(str),x,y,color,scale,max})}};
 try{
  const ctx={fillRect(){},beginPath(){},moveTo(){},lineTo(x,y){lines.push({color:this.strokeStyle,x,y})},stroke(){}};
  let state={page:6,filters:{}};
  for(let [page,keys,labels] of [[6,["military","catapults","weapons","horses","boats"],["ALL","CATAPULTS","WEAPONS","HORSES","BOATS"]],[7,["economic","gold","iron","coal","timber"],["ALL","GOLD","IRON","COAL","TIMBER"]]]){
   state.page=page;
   for(let i=0;i<keys.length;i++){
    if(i)check(PG.selectFilter(state,"filter:"+keys[i]),"select filter");
    texts=[];lines=[];let actions=PG.render(ctx,synthetic,state,null,{history});
    check(texts.some(t=>t.str===(page===6?"MILITARY UNITS":"ECONOMIC UNITS")),"title");
    for(let j=0;j<labels.length;j++){let t=texts.find(t=>t.str===labels[j]);check(t&&t.color===(i===j?"#fff":"#aaa"),"selected label color");check(actions.some(a=>a.action==="filter:"+keys[j]&&a.selected===(i===j)),"hit target selection")}
    check(actions.filter(a=>a.action.startsWith("filter:")).every(a=>a.x>=0&&a.x+a.w<=304),"hit target bounds");
    check(actions.some(a=>a.action==="next")&&actions.some(a=>a.action==="back"),"navigation");
    let value=history[1].values[0][keys[i]],max=Math.max(1,Math.ceil(value/4))*4;
    check(lines.some(l=>l.color==="#7FD3DE"&&Math.abs(l.y-(159-106*value/max))<1e-8),"filter data "+keys[i]);
   }
   check(!PG.selectFilter(state,"filter:invalid"),"invalid filter rejected");
  }
  check(state.filters[6]==="boats"&&state.filters[7]==="timber","independent selections");check(PG.LAST_PAGE===9,"10 pages");
 }finally{if(old===undefined)delete globalThis.PixelPanel;else globalThis.PixelPanel=old}
 return {checks,years}
}
module.exports={run};if(require.main===module)console.log(run());
