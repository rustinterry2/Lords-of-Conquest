/* Node: node horse-icon-tests.js. */
const assert=require("node:assert/strict"),Icons=require("./map-icons.js");
function render(key,size,color="#0a0b0c"){
 const pixels=Array.from({length:size},()=>Array(size).fill(0));
 const ctx={fillStyle:null,fillRect(x,y,w,h){assert.equal(this.fillStyle,color);assert.equal(w,1);assert.equal(h,1);assert(x>=2&&x<size+2&&y>=3&&y<size+3);pixels[y-3][x-2]=1}};
 Icons.sprite(ctx,key,2,3,size,color);
 return pixels.map(row=>row.join(""));
}
function groups(row){return (row.match(/1+/g)||[]).map(v=>v.length)}
for(let size of [4,5,6,8,16]){
 const p=render("horse",size),last=p.at(-1),previous=p.at(-2);
 assert.equal(groups(last).length,2,"Legs must remain distinct at "+size+"px");
 if(size>4)assert.equal(last,previous,"Leg width must remain consistent at "+size+"px");
 assert.equal(groups(last)[0],groups(last)[1]);
 assert(p[0].includes("1"));
}
const p=render("horse",8);
assert.deepEqual(groups(p[3]),[5],"Broad straight back");
assert.deepEqual(groups(p[7]),[2,2],"Full width feet");
assert.equal(groups(p[0])[0],1,"Distinct upright ear");
// Confirm the actual map drawing pipeline uses the new pixels and never changes
// map data, placement or territory ownership.
const grid=Array(36).fill(0),t=[{id:0,anchor:14,owner:0,horse:true,boats:[]}],original=JSON.stringify({grid,t}),drawn=[];
const ctx={fillStyle:null,fillRect(x,y,w,h){drawn.push([x,y,w,h,this.fillStyle])}};
const result=Icons.draw(ctx,grid,6,6,4,t,[],()=>1,["#88aaaa"]);
assert.equal(result.placed.length,1);assert.equal(result.placed[0].key,"horse");assert.equal(result.placed[0].size,8);
const a=result.placed[0];
const expected=[];p.forEach((r,y)=>[...r].forEach((v,x)=>{if(v==="1")expected.push([a.x+x,a.y+y,1,1,"#000000"])}));
assert.deepEqual(drawn,expected);assert.equal(JSON.stringify({grid,t}),original);
console.log("Horse icon tests passed: 4/5/6/8/16 pixel rendering and actual map draw.");
