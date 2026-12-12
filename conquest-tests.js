const assert=require("node:assert/strict"),LOC=require("./generator.js"),Game=require("./game.js"),E=require("./economy.js"),C=require("./conquest.js");
let tally={games:0,finished:0,attacks:0,captures:0,losses:0,loot:0,years:0,restores:0};
for(let i=0;i<108;i++){let g=Game.create(LOC.generate({seed:"war-"+i,count:20+i%29,islands:i%3?"some":"none"}),{humans:1,computers:1+i%3,chance:["low","medium","high"][Math.floor(i/3)%3],complexity:["beginner","intermediate","advanced","expert"][i%4],cities:3+i%4,difficulty:1+i%9});while(g.phase!=="production")Game.move(g,Game.choose(g));E.init(g);for(let y=1;y<=15&&g.phase!=="victory";y++){while(g.phase==="development"){let a=E.choose(g);if(a)E.build(g,a.id,a.item,a.payment,a.sea);else E.end(g)}while(g.phase==="production")E.harvest(g);C.begin(g);let steps=0;while(g.phase==="conquest"){let a=C.choose(g);if(a.type==="attack"){let pre=g.territories[a.id].owner;C.attack(g,a.id,a.horse,a.weapon,a.boat??null,a.sea??null);tally.attacks++;if(g.territories[a.id].owner!==pre)tally.captures++;else tally.losses++;if(Object.keys(g.combat.last.loot).length)tally.loot++}else if(a.type==="relocate")C.relocate(g,a.id);else C.pass(g);assert(++steps<=8);assert(g.players.every(p=>p.stockpile===null||g.territories[p.stockpile].owner===p.id));assert(g.players.every(p=>Object.values(p.resources).every(x=>x>=0)))}tally.years++;if(y%3===0||g.phase==="victory"){assert.deepEqual(g,C.restore(JSON.parse(JSON.stringify(g))));tally.restores++}if(g.phase==="yearend"&&y<15)C.next(g)}if(g.phase==="victory")tally.finished++;tally.games++}
assert.equal(C.probability(5,5,"low"),1);assert.equal(C.probability(5,5,"medium"),.5);assert.equal(C.probability(3,6,"high"),1/3);assert.equal(C.probability(3,6,"medium"),0);assert.equal(C.probability(0,6,"high"),0);
let legacy=Game.create(LOC.generate({seed:"legacy"}),{});while(legacy.phase==="draft"||legacy.phase==="stockpile")Game.move(legacy,Game.choose(legacy));while(legacy.phase==="production")E.harvest(legacy);E.next(legacy);assert.deepEqual(C.restore(JSON.parse(JSON.stringify(legacy))),legacy);console.log(JSON.stringify(tally));console.log("Chance modes and legacy economy replay passed.");

 // All cities victory, including elimination without three cities.
 {
 let g=Game.create(LOC.generate({count:20,seed:"all-cities-test"}),{humans:1,computers:3,startingTerritories:"random",cities:"all",complexity:"expert"});
 while(g.phase==="stockpile")Game.move(g,Game.choose(g));
 E.init(g);
 const check=(counts,expected)=>{for(let p of g.players){let own=g.territories.filter(t=>t.owner===p.id);for(let i=0;i<own.length;i++)own[i].city=i<counts[p.id]}assert.equal(C.victory(g,true),expected);assert.equal(C.victory(g,false),null)};
 check([0,0,0,0],null);check([2,0,0,0],null);check([3,0,0,0],0);check([4,0,0,0],0);check([3,1,0,0],null);check([5,0,0,1],null);check([3,3,0,0],null);check([0,0,3,0],2);check([0,0,0,5],3);
 for(let t of g.territories){t.owner=0;t.city=false}check([2,0,0,0],null);check([3,0,0,0],0);
 // Last player must still meet the city condition and can advance years.
 check([2,0,0,0],null);g.phase="interlude";C.begin(g);C.pass(g);assert.equal(g.phase,"yearend");C.next(g);assert.equal(g.phase,"development");
 g.territories.find(t=>!t.city).city=true;g.phase="interlude";C.begin(g);C.pass(g);assert.equal(g.phase,"victory");assert.equal(g.combat.winner,0);
 // Numeric modes retain the existing elimination rule and sole-leader rule.
 g.rules.cities=6;assert.equal(C.victory(g,false),0);
 assert.equal(Game.rules({cities:"all"}).cities,"all");
 }
 console.log("All cities victory cases passed, including minimum three cities, opponent ownership, year-end and elimination.");
