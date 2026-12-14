/* Adaptive AI research. No live-game integration. */
"use strict";
const T=require("./ai-tournament.js"),A=require("./ai-strategies.js"),D=require("./ai-difficulty.js"),LOC=require("./generator.js"),C=require("./conquest.js"),E=require("./economy.js");
const champion=A.profile("Champion",D.champion),find=n=>A.profiles.find(p=>p.name===n);
const configs={...D.configurations,scarce:{...D.configurations.default,abundance:"low"},conquest:{...D.configurations.conquest,maxYears:80}};
const variants=["Measured","Mobilize","Pressure","Objective-only"];
function signals(g,x){
 const settings=g.map.settings,land=x.own.length,total=x.ts.length,enemy=x.counts.filter((_,i)=>i!==x.p),largest=Math.max(0,...enemy.map(v=>v.land)),cities=Math.max(0,...enemy.map(v=>v.cities)),target=g.rules.cities;
 const missing=E.types.filter(k=>x.supply[k]===0).length,coastal=x.own.filter(t=>t.seas.length).length/Math.max(1,land);
 return {totalConquest:target==="all",short:typeof target==="number"&&target<=4,naval:settings.islands==="lots"||settings.water==="large",scarce:settings.abundance==="low"||missing>=2,low:g.rules.chance==="low",urgent:typeof target==="number"&&cities>=target-1,dominant:land>largest*1.5,late:g.year>=15,land,total,coastal,missing};
}
function weights(kind,g,x){
 let s=signals(g,x),w={...D.champion},dynamic=kind!=="Objective-only";
 if(s.totalConquest){
  const p=kind==="Pressure"?{land:5,city:.75,siege:1.7,naval:1.6,risk:.28,advance:2.8,pass:.12,defense:.9,save:1.5,disrupt:2.2}:kind==="Mobilize"?{land:3.8,city:1.25,siege:2.4,naval:2.5,risk:.65,advance:3.4,pass:.18,defense:1.3,save:2,disrupt:1.5}:{land:3.4,city:1.1,siege:1.4,naval:1.7,risk:.7,advance:2,pass:.2,defense:1.15,save:1.3,disrupt:1.8};
  Object.assign(w,p);
 }else if(s.short){w.city*=kind==="Pressure"?1.65:1.25;w.siege*=.7;w.economy*=1.1}
 if(!dynamic)return w;
 if(s.naval){w.naval*=kind==="Mobilize"?2.5:1.65;w.advance*=1.25}
 if(s.scarce){w.economy*=1.4;w.save*=1.15;w.disrupt*=1.2}
 if(s.low){w.defense*=1.35;w.siege*=1.5;w.advance*=1.35}
 if(s.urgent){w.threat*=1.8;w.disrupt*=1.35;w.city*=1.15}
 if(s.totalConquest&&(s.dominant||s.late)){w.land*=1.3;w.pass*=.5;w.advance*=1.25;w.risk*=.8}
 return w
}
function adjustment(kind,g,x,w,a,score){
 const s=signals(g,x);if(kind==="Objective-only")return score;
 if(g.phase==="development"&&a){
  // No economic reason to keep building cities on tiles that add no output in conquest.
  if(s.totalConquest&&a.item==="city"){let t=x.ts[a.id],boost=[t,...t.neighbors.map(i=>x.ts[i])].filter(u=>u.owner===x.p&&E.types.includes(u.resource)&&E.multiplier(g,u)===1).length;if(!boost)score-=kind==="Mobilize"?9:12}
  if((s.totalConquest||s.naval)&&a.item==="boat"){let t=x.ts[a.id],targets=x.ts.filter(u=>u.owner!==x.p&&u.owner>=0&&u.seas.includes(a.sea));let friendlyBoats=x.own.filter(u=>u.boats.includes(a.sea)).length;if(targets.length)score+=Math.min(8,targets.length)*1.2/(1+friendlyBoats);else score-=8}
  if(s.totalConquest&&a.item==="catapult"&&x.front(x.ts[a.id])>0)score+=kind==="Mobilize"?12:5;
 }
 if(g.phase==="conquest"&&a?.type==="attack"){
  const t=x.ts[a.id],enemy=x.counts[t.owner];
  if(s.totalConquest){
   // Favor progress and high-odds transfers rather than destruction for its own sake.
   score+=a.prob*(kind==="Pressure"?12:7);
   if(enemy.land<=3)score+=a.prob*(4-enemy.land)*4;
   if(a.catapults?.length)score-=a.prob*C.defendingNetwork(g,a.id).filter(i=>x.ts[i].city).length*2;
   if(a.catapult!=null)score+=a.prob*3;
  }else if(s.urgent&&typeof g.rules.cities==="number"&&enemy.cities>=g.rules.cities-1){
   const cities=a.catapults?.length?C.defendingNetwork(g,a.id).filter(i=>x.ts[i].city).length:Number(t.city);
   score+=a.prob*cities*(kind==="Pressure"?12:7);
  }
  if(s.low)score+=Math.min(5,Math.max(0,a.attack-a.defense))*.25;
 }
 return score;
}
function policy(kind){if(!variants.includes(kind))throw Error("Unknown variant");return {name:kind,adapt:(g,x)=>weights(kind,g,x),adjustScore:(g,x,w,a,score)=>adjustment(kind,g,x,w,a,score)}}
// Evidence-gated recommendation: retain the champion for city objectives.
function recommended(name="Adaptive champion",randomRate=0){
 if(!Number.isFinite(randomRate)||randomRate<0||randomRate>1)throw Error("Invalid randomRate");
 return {name,randomRate,adapt:(g,x)=>g.rules.cities==="all"?weights("Measured",g,x):D.champion,adjustScore:(g,x,w,a,score)=>g.rules.cities==="all"?adjustment("Measured",g,x,w,a,score):score};
}
function run({scenario="default",stage="train",start=0,maps=4,candidates=variants,mode="duel"}={}){
 const cfg=configs[scenario];if(!cfg)throw Error("Unknown scenario");
 const ps=candidates.map(policy),opponents=[champion,find(scenario==="conquest"?"Aggressive":scenario==="naval"?"Naval":scenario==="low"?"Expansionist":"City Builder")],games=[];
 for(let i=start;i<start+maps;i++){let map=T.mapFor("adaptive-"+stage+"-"+scenario+"-"+i,cfg);
  const record=(seats,kind)=>{let g=T.simulate(seats,map,cfg);games.push({seed:g.seed,seats:g.seats,winner:g.winner,year:g.year,kind,land:g.metrics.map(m=>m.land),cities:g.metrics.map(m=>m.cities)})};
  if(mode==="duel"){for(let p of ps)for(let q of opponents){record([p,q],q.name);record([q,p],q.name)}}
  else if(mode==="four"){for(let p of [...ps,champion]){let seats=[p,find("Baseline"),find("Aggressive"),find("City Builder")];for(let j=0;j<4;j++)record(seats.slice(j).concat(seats.slice(0,j)),"four")}}
  else throw Error("Invalid mode")
 }
 return {scenario,stage,start,maps,mode,candidates,config:cfg,opponents:opponents.map(p=>p.name),games}
}
function analyze(batches){
 const b=batches[0],games=batches.flatMap(x=>x.games),seeds=[...new Set(games.map(g=>g.seed))];
 if(batches.some(x=>JSON.stringify([x.scenario,x.stage,x.mode,x.candidates,x.config])!==JSON.stringify([b.scenario,b.stage,b.mode,b.candidates,b.config])))throw Error("Mixed batches");
 if(new Set(games.map(g=>JSON.stringify([g.seed,g.seats]))).size!==games.length)throw Error("Duplicate game");
 const names=b.mode==="four"?[...b.candidates,"Champion"]:b.candidates;
 const stats=(gs,n)=>{let wins=gs.filter(g=>g.winner===n).length,draws=gs.filter(g=>g.winner===null).length;return {games:gs.length,wins,draws,losses:gs.length-wins-draws,winRate:wins/gs.length,meanLand:gs.reduce((a,g)=>a+g.land[g.seats.indexOf(n)],0)/gs.length}};
 let rows=names.map(n=>{let gs=games.filter(g=>g.seats.includes(n));let a={name:n,...stats(gs,n),byOpponent:b.mode==="duel"?Object.fromEntries(b.opponents.map(o=>[o,stats(gs.filter(g=>g.kind===o),n)])):null};
 const per=seeds.map(s=>stats(gs.filter(g=>g.seed===s),n).winRate),rng=LOC.rng("adaptive-ci-"+b.stage+"-"+b.scenario),z=[];for(let i=0;i<2000;i++){let v=0;for(let j=0;j<per.length;j++)v+=per[Math.floor(rng()*per.length)];z.push(v/per.length)}z.sort((x,y)=>x-y);a.ci95=[z[49],z[1949]];return a});
 return {scenario:b.scenario,stage:b.stage,mode:b.mode,maps:seeds.length,games:games.length,finished:games.filter(g=>g.winner!==null).length,rows}
}
module.exports={variants,configs,champion,signals,weights,policy,recommended,run,analyze};
if(require.main===module){const scenario=process.argv[2]||"default",stage=process.argv[3]||"train",maps=Number(process.argv[4]||4),candidates=process.argv[5]?process.argv[5].split(","):variants,mode=process.argv[6]||"duel";const b=run({scenario,stage,maps,candidates,mode});console.log(JSON.stringify({batch:b,summary:analyze([b])},null,2))}
