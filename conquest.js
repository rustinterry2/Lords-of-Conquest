/* Deterministic land conquest engine. */
const Conquest = (function conquest(Game,Economy,LOC){
 const points=t=>1+(t.horse?1:0)+(t.weapon?3:0)+(t.city?2:0);
 const live=g=>g.players.filter(p=>g.territories.some(t=>t.owner===p.id)).map(p=>p.id);
 function order(g){let n=g.players.length,first=(g.firstAttackPlayer+g.year-1)%n;return Array.from({length:n},(_,i)=>(first+i)%n).filter(p=>live(g).includes(p))}
 function record(g,e){Economy.init(g);g.economy.events.push(e)}
 function begin(g){if(g.phase!=="interlude")throw Error("Production not complete");g.combat={order:order(g),used:0,last:null,winner:null};g.phase="conquest";g.activePlayer=g.combat.order[0];record(g,{type:"conquest"});return g}
 function probability(a,d,chance){if(a<=0)return 0;if(chance==="low")return a>=d?1:0;if(chance==="medium")return a>d?1:a===d?.5:0;return a/(a+d)}
 function plans(g,id){let t=g.territories[id],p=g.activePlayer;if(g.phase!=="conquest"||!Number.isInteger(id)||!t||t.owner===p||t.owner<0)return [];let adj=t.neighbors.filter(n=>g.territories[n].owner===p);if(!adj.length)return [];
 let hs=[null],ws=[null],paths=new Map();for(let n of adj){let u=g.territories[n];if(u.horse){hs.push(n);paths.set(n,[n])}if(u.weapon)ws.push(n)}
 for(let n of adj)for(let v of g.territories[n].neighbors){let u=g.territories[v];if(u.owner===p&&u.horse&&!adj.includes(v)){if(!paths.has(v)){hs.push(v);paths.set(v,[])}paths.get(v).push(n)}}
 let out=[];for(let h of hs){let wset=new Set(ws);if(h!==null&&g.territories[h].weapon)wset.add(h);for(let w of wset){let a=adj.reduce((sum,n)=>sum+points(g.territories[n]),0)+(h!==null&&!adj.includes(h)?1:0)+(w!==null&&!adj.includes(w)?3:0);
 let d=points(t)+2*t.boats.length+t.neighbors.filter(n=>g.territories[n].owner===t.owner).reduce((sum,n)=>sum+points(g.territories[n]),0);
 out.push({id,horse:h,weapon:w,attack:a,defense:d,prob:probability(a,d,g.rules.chance)})}}return out}
 function getPlan(g,id,horse=null,weapon=null){return plans(g,id).find(a=>a.horse===horse&&a.weapon===weapon)||null}
 function bestStock(g,p){let owned=g.territories.filter(t=>t.owner===p),score=t=>t.neighbors.reduce((s,n)=>s+(g.territories[n].owner===p?3:-5),0)+(t.city?2:0)+(t.weapon?3:0)+(t.horse?1:0);return owned.sort((a,b)=>score(b)-score(a)||a.id-b.id)[0]?.id??null}
 function victory(g,yearEnd){let alive=live(g);if(alive.length===1)return alive[0];if(!yearEnd)return null;let cities=g.players.map(p=>g.territories.filter(t=>t.owner===p.id&&t.city).length),max=Math.max(...cities);return max>=g.rules.cities&&cities.filter(n=>n===max).length===1?cities.indexOf(max):null}
 function finish(g){let w=victory(g,false);if(w!==null){g.combat.winner=w;g.phase="victory";return}let next=g.combat.order.slice(g.combat.order.indexOf(g.activePlayer)+1).find(p=>live(g).includes(p));g.combat.used=0;if(next!==undefined){g.activePlayer=next;return}w=victory(g,true);g.combat.winner=w;g.phase=w===null?"yearend":"victory"}
 function attack(g,id,horse=null,weapon=null){let a=getPlan(g,id,horse,weapon);if(!a||a.prob<=0||g.combat.used>=2)throw Error("Illegal attack");let p=g.activePlayer,t=g.territories[id],def=t.owner;
 let rng=LOC.rng(g.map.settings.seed+"|battle|"+g.year+"|"+g.economy.events.length+"|"+p+"|"+id),win=rng()<a.prob,loot={};
 if(horse!==null)g.territories[horse].horse=false;if(weapon!==null)g.territories[weapon].weapon=false;
 if(win){t.owner=p;if(horse!==null)t.horse=true;if(weapon!==null)t.weapon=true;
 if(g.players[def].stockpile===id){for(let k of Economy.types){let n=g.players[def].resources[k];loot[k]=n;g.players[p].resources[k]+=n;g.players[def].resources[k]=0}g.players[def].stockpile=bestStock(g,def)}}
 g.combat.used++;g.combat.last={player:p,defender:def,...a,win,loot,year:g.year};record(g,{type:"attack",id,horse,weapon});
 if(!win||g.combat.used>=2||victory(g,false)!==null)finish(g);return g}
 function relocate(g,id){if(g.phase!=="conquest"||!Number.isInteger(id)||g.territories[id]?.owner!==g.activePlayer||g.players[g.activePlayer].stockpile===id)throw Error("Invalid stockpile location");g.players[g.activePlayer].stockpile=id;record(g,{type:"relocate",id});finish(g);return g}
 function pass(g){if(g.phase!=="conquest")throw Error("Not conquest");record(g,{type:"pass"});finish(g);return g}
 function next(g){if(g.phase!=="yearend")throw Error("Conquest not complete");g.phase="interlude";Economy.next(g);return g}
 function choose(g){let p=g.activePlayer,best=null,value=0;for(let t of g.territories){if(t.owner===p)continue;for(let a of plans(g,t.id)){if(!a.prob)continue;let gain=4+(t.resource?3:0)+(t.city?12:0)+(t.weapon?3:0)+(t.horse?1:0)+(g.players[t.owner].stockpile===t.id?8:0);let loss=(a.horse!==null?1.5:0)+(a.weapon!==null?4:0);let support=t.neighbors.filter(n=>g.territories[n].owner===p).length;let score=a.prob*(gain+support*.6)-(1-a.prob)*(9+loss)-loss*.18;if(score>value){value=score;best=a}}}if(best)return {type:"attack",...best};let old=g.players[p].stockpile,id=bestStock(g,p);if(id!==null&&old!==id&&g.territories[old]?.neighbors.some(n=>g.territories[n].owner!==p)&&g.territories[id].neighbors.every(n=>g.territories[n].owner===p))return {type:"relocate",id};return {type:"pass"}}
 function restore(raw){let g=Game.restore(raw);Economy.init(g);let events=raw.economy?.events||[];if(!Array.isArray(events)||events.length>100000)throw Error("Invalid economy events");for(let e of events){switch(e.type){case "harvest":Economy.harvest(g);break;case "build":Economy.build(g,e.id,e.item,e.payment,e.sea);break;case "end":Economy.end(g);break;case "next":if(g.phase==="yearend")next(g);else Economy.next(g);break;case "conquest":begin(g);break;case "attack":attack(g,e.id,e.horse,e.weapon);break;case "relocate":relocate(g,e.id);break;case "pass":pass(g);break;default:throw Error("Invalid event")}}return g}
 return {points,probability,plans,getPlan,begin,attack,relocate,pass,next,choose,restore,victory,live,order};
})(typeof Game !== 'undefined' ? Game : require('./game.js'),typeof Economy !== 'undefined' ? Economy : require('./economy.js'),typeof LOC !== 'undefined' ? LOC : require('./generator.js'));
if(typeof module !== 'undefined') module.exports=Conquest;
