/* Node: node weapon-icon-tests.js. */
const assert=require("node:assert/strict"),Icons=require("./map-icons.js");
function render(key,size,color="#000000"){
 const pixels=Array.from({length:size},()=>Array(size).fill(0));
 const ctx={fillStyle:null,fillRect(x,y,w,h){assert.equal(this.fillStyle,color);assert.equal(w,1);assert.equal(h,1);assert(x>=2&&x<size+2&&y>=3&&y<size+3);pixels[y-3][x-2]=1}};
 Icons.sprite(ctx,key,2,3,size,color);
 return pixels;
}
function connected(pixels){
 const n=pixels.length,points=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(pixels[y][x])points.push(y*n+x);
 const set=new Set(points),seen=new Set([points[0]]),q=[points[0]];
 for(let i=0;i<q.length;i++){const p=q[i],x=p%n;for(let next of [x>0?p-1:-1,x<n-1?p+1:-1,p-n,p+n])if(set.has(next)&&!seen.has(next)){seen.add(next);q.push(next)}}
 assert.equal(seen.size,points.length,"Weapon must remain one connected silhouette");
}
for(let size of [4,5,6,8,16]){
 const p=render("weapon",size,"#abcdef");connected(p);
 assert(p.every(row=>row.some(Boolean)),"Weapon must span its full height");
 assert(p.some(row=>row.filter(Boolean).length>=Math.floor(size/2)),"Compact solid body");
}
const p=render("weapon",8);
assert.equal(p[5][3],0,"Keep a small distinctive interior opening");
assert.deepEqual(p[7],[0,0,1,1,0,0,0,0],"Broad handle stays recognizable");
const grid=Array(36).fill(0),t=[{id:0,anchor:14,owner:0,weapon:true,boats:[]}],before=JSON.stringify({grid,t}),drawn=[];
const ctx={fillStyle:null,fillRect(x,y,w,h){drawn.push([x,y,w,h,this.fillStyle])}};
const {placed}=Icons.draw(ctx,grid,6,6,4,t,[],()=>1,["#abcabc"]);
assert.equal(placed.length,1);assert.equal(placed[0].key,"weapon");assert.equal(placed[0].size,8);
const a=placed[0],expected=[];
p.forEach((row,y)=>row.forEach((v,x)=>{if(v)expected.push([a.x+x,a.y+y,1,1,"#000000"])}));
assert.deepEqual(drawn,expected);
assert.equal(JSON.stringify({grid,t}),before);
console.log("Weapon silhouette and map-draw tests passed at 4/5/6/8/16 pixels.");
