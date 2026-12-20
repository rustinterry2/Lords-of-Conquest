/* Force inspection is read-only and exactly matches unreinforced land plans. */
"use strict";
const assert = require("node:assert/strict");
const LOC = require("../generator.js"), Game = require("../game.js");
const Conquest = require("../conquest.js"), {makeHarness} = require("./endgame-dialog-tests.js");

function fixture() {
  const t = (id, owner, neighbors, extra = {}) => ({
    id, owner, neighbors, seas: [0], horse: false, weapon: false, city: false,
    catapult: false, boats: [], ...extra
  });
  return {
    phase: "development", activePlayer: 3, rules: {complexity: "expert", chance: "high"},
    territories: [
      t(0, 2, [1, 2, 3, 4, 5], {horse:true, weapon:true, city:true, catapult:true, boats:[0]}),
      t(1, 2, [0], {horse:true, weapon:true, city:true, catapult:true, boats:[0]}),
      t(2, 0, [0, 6], {horse:true, weapon:true, city:true, catapult:true, boats:[0]}),
      t(3, 0, [0], {horse:true}),
      t(4, 1, [0], {weapon:true}),
      t(5, -1, [0]),
      t(6, 0, [2], {horse:true, weapon:true, catapult:true}),
      t(7, 3, [], {horse:true, weapon:true, catapult:true, boats:[0]})
    ]
  }
}
function ruleTests() {
  const g = fixture(), before = JSON.stringify(g);
  const report = Conquest.forceCount(g, 0);
  assert.deepEqual(report, {defender:2, defense:16, attackers:[{player:0, attack:29}, {player:1, attack:4}]});
  // A boat-only opponent, unclaimed neighbor, nonadjacent horse/catapult
  // and an adjacent friendly boat must not inflate the totals.
  assert.equal(Conquest.forceCount(g, 5), null);
  assert.equal(Conquest.forceCount(g, -1), null);
  assert.equal(Conquest.forceCount(g, 999), null);
  assert.deepEqual(Conquest.forceCount(g, 7), {defender:3, defense:7, attackers:[]});
  assert.equal(JSON.stringify(g), before);
  for (const {player, attack} of report.attackers) {
    const plan = Conquest.getPlan({...g, phase:"conquest", activePlayer:player}, 0);
    assert.equal(plan.attack, attack);
    assert.equal(plan.defense, report.defense);
  }
  g.rules.complexity = "advanced";
  assert.equal(Conquest.forceCount(g, 0).attackers[0].attack, 9);
}
function generatedTests() {
  let checked = 0;
  for (let i = 0; i < 24; i++) {
    const g = Game.create(LOC.generate({count:[20,30,40,50][i%4],seed:"force-count-"+i,islands:["none","some","lots"][i%3]}),{
      humans:1, computers:1+i%7, complexity:["beginner","intermediate","advanced","expert"][i%4],
      startingTerritories:"random", cities:"all"
    });
    // Diverse units test base land support and optional cargo against plans.
    g.territories.forEach((t,j)=>{
      t.horse = j%2===0; t.weapon = j%3===0; t.city = j%5===0;
      t.catapult = g.rules.complexity==="expert" && j%4===0;
      t.boats = t.seas.length && j%3===1 ? [t.seas[0]] : [];
    });
    const before = JSON.stringify(g);
    for (const target of g.territories) {
      const r = Conquest.forceCount(g, target.id);
      const enemies = [...new Set(target.neighbors.map(id=>g.territories[id].owner)
        .filter(id=>id>=0&&id!==target.owner))].sort((a,b)=>a-b);
      assert.deepEqual(r.attackers.map(a=>a.player), enemies);
      for (const a of r.attackers) {
        const plan = Conquest.getPlan({...g, phase:"conquest",activePlayer:a.player},target.id);
        assert(plan); assert.equal(a.attack,plan.attack); assert.equal(r.defense,plan.defense); checked++;
      }
    }
    assert.equal(JSON.stringify(g), before);
  }
  return checked;
}
function uiTests() {
  let map, target;
  // A large territory with at least seven neighboring lands exercises
  // the maximum number of simultaneous opposing colors on the panel.
  for (let i=0;i<40&&!target;i++) {
    map=LOC.generate({count:50,seed:"force-eight-"+i,islands:"none",water:"small",shape:"irregular",boundary:false});
    target=map.territories.find(t=>t.neighbors.length>=7);
  }
  assert(target);
  const g=Game.create(map,{humans:1,computers:7,complexity:"expert",startingTerritories:"selected",cities:"all"});
  g.phase="development";g.activePlayer=0;
  for(const t of g.territories)t.owner=2;
  g.players.forEach(p=>{p.stockpile=g.territories.find(t=>t.owner===2).id});
  const others=[0,1,3,4,5,6,7];
  for (let i=0;i<7;i++) {
    const t=g.territories[target.neighbors[i]];
    t.owner=others[i];t.weapon=true;t.catapult=true;
  }
  const h=makeHarness(), e=h.evalUI;
  e(`game=${JSON.stringify(g)};Economy.init(game);show("board");
    let shownRows, highlighted;
    const panelRender=PixelPanel.render,borders=ClassicMap.borders;
    PixelPanel.render=(ctx,hit,title,players,active,rows,...rest)=>{
      shownRows=rows.map(row=>row.map(c=>typeof c==="string"?{label:c}:{label:c.label,color:c.color,ariaLabel:c.ariaLabel}));
      return panelRender(ctx,hit,title,players,active,rows,...rest)
    };
    ClassicMap.borders=(ctx,grid,w,h,s,selected,...extra)=>{highlighted=selected;return borders(ctx,grid,w,h,s,selected,...extra)};
    render()`);
  const status=()=>h.elements.get("controlStatus").textContent;
  const rows=()=>JSON.parse(e("JSON.stringify(shownRows)"));
  const before=e("JSON.stringify(game)");
  h.control("INFO");h.control("FORCE COUNT");
  assert(status().includes("SELECT A TERRITORY"));
  assert.equal(e("highlighted"),-1);
  const r=Conquest.forceCount(g,target.id);
  e("select("+target.id+")");
  assert.equal(e("menu"),"info-force");assert.equal(e("highlighted"),target.id);
  assert.equal(rows()[0][0].label,"Yellow DEFENSE = "+r.defense);
  assert.equal(rows()[0][0].color,g.players[2].color);
  assert.equal(rows()[1].length,7);
  for (let i=0;i<7;i++) {
    const cell=rows()[1][i],a=r.attackers[i];
    assert(cell.label.length<=5,"No clipped seven-player labels");
    assert.equal(cell.color,g.players[a.player].color);
    assert.equal(cell.ariaLabel,g.players[a.player].name+" ATTACK = "+a.attack);
  }
  const buttons=h.elements.get("controlHits").children;
  assert.deepEqual(buttons.map(b=>b.getAttribute("aria-label")),["BACK","EXIT"]);
  assert(buttons.every(b=>parseFloat(b.style.top)===100*33/44));
  e("select("+target.neighbors[0]+")");
  assert.equal(e("menu"),"info-force");
  assert(status().includes("Blue DEFENSE = "));
  assert.equal(e("JSON.stringify(game)"),before,"Scouting never changes the campaign");
  e("select(-1)");assert(status().includes("SELECT A TERRITORY"));
  h.control("BACK");assert(status().includes("SCOUTING REPORT"));
  h.control("FORCE COUNT");h.control("EXIT");assert.equal(e("menu"),"main");
  // Unclaimed and no-opponent states, including the initial draft.
  e('game.phase="draft";game.territories.forEach(t=>t.owner=-1);render()');
  h.control("INFO");h.control("FORCE COUNT");
  e("select(0)");assert(status().includes("UNCLAIMED - NO DEFENDER"));
  e('game.phase="development";game.territories.forEach(t=>t.owner=0);render()');
  h.control("INFO");h.control("FORCE COUNT");e("select(0)");
  assert(status().includes("NO ADJACENT ENEMIES"));
}
ruleTests();
const plans=generatedTests();
uiTests();
console.log("PASS: force calculation fixtures, "+plans+" matching conquest plans, seven opponents, map highlighting, navigation and read-only inspection.");
