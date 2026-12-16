/* Node: node calibration-render-tests.js */
"use strict";
const assert=require("node:assert/strict"),PG=require("./postgame.js");
function run(){
 const text=[],rotation=[],stack=[];
 let angle=0,offset=[0,0],old=globalThis.PixelPanel;
 globalThis.PixelPanel={text(ctx,str,x,y,color,scale,center,max){text.push({str:String(str),x,y,angle,offset:offset.slice(),max,scale})}};
 try{
  let ctx={fillStyle:"",fillRect(){},save(){stack.push([angle,offset.slice()])},restore(){[angle,offset]=stack.pop()},translate(x,y){offset=[x,y]},rotate(a){angle+=a;rotation.push(a)}};
  let g={players:[{id:0,human:true},{id:1,human:false}],phase:"abandoned",economy:{events:[{type:"attack",player:1,defender:0,prob:1,win:true},{type:"attack",player:0,defender:1,prob:.10,win:false},{type:"attack",player:0,defender:1,prob:.95,win:true}]}};
  let calibration=PG.calibration(g),actions=PG.render(ctx,g,{page:7},null,{calibration});
  const find=s=>text.find(t=>t.str===s);
  assert(find("BATTLE CALIBRATION"));assert(!find("HUMAN BATTLE CALIBRATION"));
  for(let i=1;i<=10;i++){assert(text.some(t=>t.str===String(i)&&t.y===145));assert(!text.some(t=>t.str===i+"/10"&&t.y===145))}
  let x=find("Chances of human player winning out of 10");assert(x&&x.y===155);assert(x.str.length*6-1<=x.max);
  let y=find("Actual Results");assert(y&&y.angle===-Math.PI/2&&y.offset[0]===3);assert.equal(stack.length,0);
  assert(find("COUNTS ABOVE BARS"));assert(!text.some(t=>/0% ODDS IN BIN 1|0% IN 1\/10/.test(t.str)));assert.equal(calibration.bins[0].defend.count,1);assert.equal(calibration.bins[0].defend.wins,0);assert.equal(calibration.bins[0].attack.count,1);
  assert.deepEqual(actions.map(a=>a.action),["back","next"]);
  return {labels:text.length,ticks:10,rotation:rotation[0],passed:true};
 }finally{if(old===undefined)delete globalThis.PixelPanel;else globalThis.PixelPanel=old}
}
module.exports={run};if(require.main===module)console.log(run());
