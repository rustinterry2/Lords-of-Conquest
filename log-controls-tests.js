/* Node: node log-controls-tests.js. Exercise real UI, pixel-panel and tap handlers with a deterministic DOM/timer harness. */
"use strict";
function run(uiSource,panelSource,tapSource){
 let assertions=0;
 function check(ok,msg){if(!ok)throw Error(msg);assertions++}
 function exercise(source){
  let doc,queue=new Map(),serial=0,actions=0;
  const setTimeout=fn=>{let id=++serial;queue.set(id,fn);return id},clearTimeout=id=>queue.delete(id);
  function flush(){let n=0;while(queue.size){let [id,fn]=queue.entries().next().value;queue.delete(id);fn();if(++n>50)throw Error("Unexpected timer loop")}}
  const ctx={fillRect(){},drawImage(){}};
  function element(){
   return {children:[],style:{setProperty(){}},hidden:false,inert:false,attrs:{},events:{},scrollHeight:100,scrollTop:0,
    setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]??null},
    append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes},
    getContext(){return ctx},focus(){doc.activeElement=this},addEventListener(k,fn){this.events[k]=fn},
    getBoundingClientRect(){return {left:0,right:100,top:0,bottom:100}}}
  }
  const elements=new Map();
  doc={activeElement:null,getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id)},createElement:element,createDocumentFragment:element,addEventListener(){}};
  const players=[{id:0,name:"Blue",human:true,color:"#7FD3DE",resources:{gold:0,iron:0,coal:0,timber:0},stockpile:0},{id:1,name:"Red",human:false,color:"#DE8B87",resources:{gold:0,iron:0,coal:0,timber:0},stockpile:1}];
  const g={phase:"yearend",year:1,activePlayer:0,players,order:[0,1],territories:[{id:0,owner:0,boats:[],neighbors:[],seas:[]},{id:1,owner:1,boats:[],neighbors:[],seas:[]},{id:2,owner:0,boats:[],neighbors:[],seas:[]}],map:{grid:[]},rules:{speed:"medium",complexity:"expert",cities:3},combat:{order:[0,1],winner:null,used:0},shipment:{order:[0,1]},economy:{events:[]}};
  const E={yearlyOrder(g){return g.order},legalBuild(g,id,item){return id===0&&item==="weapon"},multiplier(){return 1},end(g){actions++;g.phase="shipment"}},C={order(g){return g.order},next(g){actions++;g.year++;g.phase="development"},shipments(g){return [{kind:"pass"},{kind:"horse",from:0,to:2},{kind:"stockpile",to:2}]},plans(g,id){return id===1?[{id:1}]:[]},ship(g,a){if(a.kind!=="pass")throw Error("Expected pass");actions++;g.phase="conquest"},pass(g){actions++;g.phase="yearend"}},classic={colors:players.map(p=>p.color),background(){},borders(){}},icons={draw(){},hatch(){},sprite(){}},log={entries(){return [{year:1,text:"Test entry",player:0,type:"event"}]}};
  // Bind the real scripts, suppress only the splash/setup initialization.
  const ui=source.slice(0,source.lastIndexOf('syncOptions();TapAction.bind($("splash")'));
  const api=new Function("document","setTimeout","clearTimeout","LOC","ClassicMap","RetroIcons","Economy","Conquest","CampaignLog",tapSource+"\n"+panelSource+"\n"+ui+"\nreturn {start(){game=arguments[0];screen='board';render()},state(){return {menu,logOpen,phase:game.phase,year:game.year}},setPhase(phase){game.phase=phase;resetMenu();render()}}") (doc,setTimeout,clearTimeout,{W:76,H:44},classic,icons,E,C,log);
  api.start(g);
  const hits=doc.getElementById("controlHits"),overlay=doc.getElementById("campaignLog");
  function tap(label){let b=hits.children.find(x=>x.getAttribute("aria-label")===label);if(!b)throw Error("Missing button: "+label);if(hits.inert)throw Error("Controls still inert");b.focus();b.onclick({detail:0});flush()}
  function bounds(label){let b=hits.children.find(x=>x.getAttribute("aria-label")===label);if(!b)throw Error("Missing button: "+label);return ["left","top","width","height"].map(k=>parseFloat(b.style[k]))}
  function layout(end){let a=bounds("INFO"),b=bounds(end);check(a[1]===b[1]&&a[1]>65,"Bottom row "+end);check(Math.abs(a[0]+a[2]-b[0])<1e-6,"Info immediately left of "+end);check(b[0]>50&&b[0]+b[2]>98,"End right aligned "+end);return [a,b]}
  function close(){doc.getElementById("logClose").onclick({detail:0});flush()}
  function openAndClose(){tap("LOG");check(api.state().logOpen&&!overlay.hidden&&hits.inert,"Log opened and controls blocked");close();check(!api.state().logOpen&&overlay.hidden&&!hits.inert,"Log closed and controls enabled")}
  let anchor=layout("END YEAR");check(bounds("LOG")[1]<anchor[0][1],"Log remains above bottom controls");
  openAndClose();tap("INFO");check(api.state().menu==="info","Info works after closing year-end log");check(bounds("END GAME")[0]>bounds("EXIT")[0],"Scouting End Game on right");
  openAndClose();check(api.state().menu==="info","Scouting screen preserved");tap("FORCE COUNT");check(api.state().menu==="info-force","Force count works after log");tap("BACK");check(api.state().menu==="info","Back works");
  openAndClose();openAndClose();tap("EXIT");check(api.state().menu==="main","Exit works after repeated log opens");
  openAndClose();tap("END YEAR");check(actions===1&&api.state().year===2&&api.state().phase==="development","End Year works exactly once");
  tap("INFO");openAndClose();tap("EXIT");check(api.state().menu==="main"&&api.state().phase==="development","Normal phase controls still work");
  check(JSON.stringify(layout("END DEVELOPMENT"))===JSON.stringify(anchor),"Development fixed layout");
  check(bounds("WEAPON")[1]<anchor[0][1],"Build options above bottom row");
  // Advance through the actual end-button handlers. Suppress scheduled automatic actions
  // for this synthetic fixture; the active human stays in control.
  tap("END DEVELOPMENT");check(actions===2&&api.state().phase==="shipment","End development works");
  check(JSON.stringify(layout("END SHIPMENT"))===JSON.stringify(anchor),"Shipment fixed layout");
  check(bounds("MAKE SHIPMENT")[1]<anchor[0][1]&&bounds("MOVE STOCKPILE")[1]<anchor[0][1],"Shipment options above bottom row");
  tap("INFO");tap("EXIT");tap("END SHIPMENT");check(actions===3&&api.state().phase==="conquest","End shipment works");
  check(JSON.stringify(layout("END CONQUEST"))===JSON.stringify(anchor),"Conquest fixed layout");
  check(bounds("PLAN ATTACK")[1]<anchor[0][1]&&bounds("MOVE STOCKPILE")[1]<anchor[0][1],"Conquest options above bottom row");
  tap("INFO");tap("EXIT");tap("END CONQUEST");check(actions===4&&api.state().phase==="yearend","End conquest works");
  check(JSON.stringify(layout("END YEAR"))===JSON.stringify(anchor),"Year-end fixed layout after cycle");
 }
 exercise(uiSource);
 // Demonstrate that the test catches the original generation-invalidation defect.
 let broken=uiSource.replace(/hideLog\(\);\n \/\/ openLog cancels[^\n]*\n render\(\);/,"hideLog();");
 check(broken!==uiSource,"Regression mutation found");
 let rejected=false;try{exercise(broken)}catch(e){rejected=/Info works after closing year-end log/.test(String(e))}
 check(rejected,"Original bug must fail the regression test");
 return {assertions,originalBugReproduced:rejected}
}
module.exports={run};
if(require.main===module){const fs=require("node:fs"),path=require("node:path");console.log(run(...["ui.js","pixel-panel.js","tap-action.js"].map(p=>fs.readFileSync(path.join(__dirname,p),"utf8"))))}
