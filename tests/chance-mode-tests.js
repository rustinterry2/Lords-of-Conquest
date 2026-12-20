/* Medium battle odds, unchanged High/Low, actual combat and legacy replay. */
"use strict";
const assert = require("node:assert/strict");
const LOC = require("../generator"), Game = require("../game"), E = require("../economy"), C = require("../conquest");
for(let a=0;a<=100;a++)for(let d=1;d<=100;d++){
  const high=C.probability(a,d,"high"), medium=C.probability(a,d,"medium"), low=C.probability(a,d,"low");
  assert.equal(high,a/(a+d));
  assert.equal(low,Number(a>=d));
  assert.equal(medium,a**3/(a**3+d**3));
  assert(medium>=0&&medium<=1);
  if(a>0){
    assert(Math.abs(medium+C.probability(d,a,"medium")-1)<1e-12);
    if(a>d)assert(medium>high&&medium<low);
    if(a<d)assert(medium<high&&medium>low);
  }
}
for(const mode of ["low","medium","high"]){
  assert.equal(C.probability(0,0,mode),0);
  assert.equal(C.probability(5,0,mode),1);
}
assert.equal(C.probability(10,20,"medium"),1/9);
assert.equal(C.probability(20,20,"medium"),.5);
assert.equal(C.probability(40,20,"medium"),8/9);
assert.equal(C.probability(60,20,"medium"),27/28);

let verifiedUpset=false, verifiedUnderdog=false;
const copy=g=>JSON.parse(JSON.stringify(g));
for(let i=0;i<100&&(!verifiedUpset||!verifiedUnderdog);i++){
  const g=Game.create(LOC.generate({count:20,seed:"medium-chance-"+i}),{
    humans:2,computers:0,complexity:"expert",startingTerritories:"random",chance:"medium",cities:"all"
  });
  while(g.phase==="stockpile")Game.move(g,Game.choose(g));
  while(g.phase==="development")E.end(g);
  while(g.phase==="production")E.harvest(g);
  C.begin(g);
  for(const t of g.territories){
    const plan=C.plans(g,t.id).find(a=>a.horse==null&&a.weapon==null&&a.boat==null&&a.catapult==null);
    if(!plan||plan.attack<=0)continue;
    const roll=LOC.rng(g.map.settings.seed+"|battle|"+g.year+"|"+g.economy.events.length+"|"+g.activePlayer+"|"+t.id)();
    assert.equal(plan.prob,C.probability(plan.attack,plan.defense,"medium"));
    if(!verifiedUpset && plan.attack>plan.defense && roll>=plan.prob){
      const modern=copy(g);
      C.attack(modern,t.id);
      assert.equal(modern.combat.last.win,false);
      assert.equal(modern.combat.last.prob,plan.prob);
      assert.deepEqual(C.restore(copy(modern)),modern);
      const historical=copy(g);
      historical.economy.events.push({type:"attack",id:t.id,horse:null,weapon:null,prob:1});
      const replay=C.restore(historical);
      assert.equal(replay.combat.last.win,true);
      assert.equal(replay.combat.last.prob,1);
      assert.equal(replay.territories[t.id].owner,g.activePlayer);
      assert.deepEqual(C.restore(copy(replay)),replay);
      verifiedUpset=true;
    }
    if(!verifiedUnderdog&&plan.attack<plan.defense&&roll<plan.prob){
      const modern=copy(g);C.attack(modern,t.id);
      assert.equal(modern.combat.last.win,true);
      assert.equal(modern.combat.last.prob,plan.prob);
      assert.deepEqual(C.restore(copy(modern)),modern);
      verifiedUnderdog=true;
    }
  }
}
assert(verifiedUpset,"Stronger attacker can now lose in Medium");
assert(verifiedUnderdog,"Weaker attacker can now win in Medium");
console.log("PASS: 10,100 strength pairs, all chance modes, Medium upsets, seeded battle logs and backwards-compatible replay.");
