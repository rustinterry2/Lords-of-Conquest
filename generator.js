/* Pure deterministic map engine; original implementation. */
const LOC = (function engine(){
 const W=76,H=44,N=W*H;
 function rng(seed){let a=2166136261;for(const c of String(seed)){a=Math.imul(a^c.charCodeAt(0),16777619)}return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t^=t+Math.imul(t^(t>>>7),61|t);return((t^(t>>>14))>>>0)/4294967296}}
 const adj=Array.from({length:N},(_,i)=>{let x=i%W,y=i/W|0;return [x?i-1:-1,x<W-1?i+1:-1,y?i-W:-1,y<H-1?i+W:-1].filter(v=>v>=0)});
 const dist=(a,b)=>((a%W-b%W)*.85)**2+((a/W|0)-(b/W|0))**2;
 class Heap{constructor(){this.a=[]}push(e){let a=this.a,i=a.length;a.push(e);while(i){let p=(i-1)>>1;if(a[p][0]<=e[0])break;a[i]=a[p];i=p}a[i]=e}pop(){let a=this.a,r=a[0],e=a.pop();if(a.length){let i=0;while(2*i+1<a.length){let j=2*i+1;if(j+1<a.length&&a[j+1][0]<a[j][0])j++;if(a[j][0]>=e[0])break;a[i]=a[j];i=j}a[i]=e}return r}get length(){return this.a.length}}
 function generate(opts){
  const s={count:32,water:"medium",islands:"some",boundary:true,shape:"irregular",abundance:"medium",seed:"1",...opts};
  if(!Number.isInteger(s.count)||s.count<20||s.count>50||!["small","medium","large"].includes(s.water)||!["none","some","lots"].includes(s.islands)||!["regular","irregular"].includes(s.shape)||!["low","medium","high"].includes(s.abundance)||typeof s.boundary!=="boolean")throw Error("Invalid settings");
  const rand=rng(s.seed), frac={small:.84,medium:.67,large:.48}[s.water];
  for(let attempt=0;attempt<32;attempt++){
   let k=s.islands==="none"?1:s.islands==="some"?2+Math.floor(rand()*3):5+Math.floor(rand()*4);
   let valid=Array.from({length:N},(_,i)=>i).filter(i=>!s.boundary||(i%W>0&&i%W<W-1&&(i/W|0)>0&&(i/W|0)<H-1));
   let sites=[valid[Math.floor(rand()*valid.length)]];
   if(k===1&&s.boundary)sites[0]=(H/2|0)*W+(W/2|0);
   while(sites.length<k){let best=-1,score=-1;for(let j=0;j<90;j++){let p=valid[rand()*valid.length|0],d=Math.min(...sites.map(q=>dist(p,q)));if(d>score){best=p;score=d}}sites.push(best)}
   let zones=new Int16Array(N).fill(-1);
   for(let p of valid){let z=0,d=Infinity;for(let j=0;j<k;j++){let v=dist(p,sites[j]);if(v<d){d=v;z=j}}zones[p]=z}
   let allowed=zones.map((z,p)=>z<0?-1:adj[p].some(q=>zones[q]>=0&&zones[q]!==z)?-1:z);
   let land=new Int16Array(N).fill(-1),groups=[];
   for(let z=0;z<k;z++){
    let pool=valid.filter(p=>allowed[p]===z);if(pool.length<30)break;
    let root=sites[z];if(allowed[root]!==z)root=pool.reduce((a,b)=>dist(a,sites[z])<dist(b,sites[z])?a:b);
    let target=Math.max(20,Math.floor(pool.length*frac*(.90+rand()*.20)));
    let heap=new Heap(),seen=new Uint8Array(N),cells=[],phase=rand()*6.28,phase2=rand()*6.28;
    const add=p=>{
     if(allowed[p]!==z||seen[p])return;seen[p]=1;
     let x=p%W,y=p/W|0,dx=x-root%W,dy=y-(root/W|0);
     let angle=Math.atan2(dy,dx),r=Math.sqrt(dist(p,root));
     // Positive directional lobes grow land outward rather than deepening bays.
     let headland=.30*Math.max(0,Math.cos(2*angle+phase))+.18*Math.max(0,Math.cos(3*angle+phase2));
     let bayPenalty=.08*Math.max(0,-Math.cos(2*angle+phase))+.05*Math.max(0,-Math.cos(3*angle+phase2));
     // Blend radial distance with a box-shaped distance for longer orthogonal shores.
     let box=Math.max(Math.abs(dx)*.85,Math.abs(dy));
     let support=adj[p].filter(q=>land[q]===z).length;
     let noise=.55*Math.sin(x*.18+y*.13+phase)+.35*Math.sin(x*.11-y*.09+phase2)+rand()*.55;
     let score=(.55*r+.45*box)*(1-headland+bayPenalty)-support*.22+noise;
     if(!s.boundary){let edge=Math.min(x,W-1-x,y,H-1-y);score+=Math.max(0,6-edge)*.08}
     heap.push([score,p])
    };
    add(root);
    while(heap.length&&cells.length<target){let [,p]=heap.pop();land[p]=z;cells.push(p);for(let q of adj[p])add(q)}
    if(cells.length<20)break;
    groups.push(cells)
   }
   if(groups.length!==k)continue;
   let total=groups.reduce((a,b)=>a+b.length,0);if(total<s.count*12)continue;
   let quotas=groups.map(()=>1);for(let n=k;n<s.count;n++){let best=-1,score=-1;for(let j=0;j<k;j++){let v=groups[j].length/(quotas[j]+1);if(v>score&&groups[j].length>=(quotas[j]+1)*12){best=j;score=v}}if(best<0)break;quotas[best]++}if(quotas.reduce((a,b)=>a+b,0)!==s.count)continue;
   let grid=new Int16Array(N).fill(-1),tid=0;
   for(let z=0;z<k;z++){
    let cells=groups[z],seeds=[cells[rand()*cells.length|0]],dmin=new Float64Array(N).fill(Infinity);
    while(seeds.length<quotas[z]){let last=seeds[seeds.length-1],best=-1,score=-1;for(let p of cells){dmin[p]=Math.min(dmin[p],dist(p,last));let v=dmin[p]*(.85+rand()*.3);if(v>score){best=p;score=v}}seeds.push(best)}
    let heap=new Heap();
    for(let p of seeds){grid[p]=tid;heap.push([0,p,tid++])}
    while(heap.length){let [d,p,id]=heap.pop();for(let q of adj[p])if(land[q]===z&&grid[q]===-1){heap.push([d+(s.shape==="regular"?.9+rand()*.2:.35+rand()*1.8),q,id]);grid[q]=-2} // reserve on first arrival, finalized below
      if(grid[p]===-2)grid[p]=id;
    }
   }
   let map=describe(Array.from(grid),s);
   if(map.territories.length!==s.count||map.territories.some(t=>t.size<9)||map.grid.some((v,p)=>v<0&&land[p]>=0))continue;
   distribute(map,s.abundance,s.seed+"|resources");return map;
  }throw Error("Could not generate valid map; try another seed.");
 }
 function describe(grid,settings){
  let count=settings.count,ts=Array.from({length:count},(_,id)=>({id,size:0,neighbors:[],seas:[],anchor:0,resource:null})),water=new Int16Array(N).fill(-1),sea=0;
  for(let p=0;p<N;p++)if(grid[p]===-1&&water[p]===-1){let q=[p];water[p]=sea;for(let j=0;j<q.length;j++)for(let v of adj[q[j]])if(grid[v]===-1&&water[v]===-1){water[v]=sea;q.push(v)}sea++}
  let cells=ts.map(()=>[]),ns=ts.map(()=>new Set()),ss=ts.map(()=>new Set());
  for(let p=0;p<N;p++){let id=grid[p];if(id<0)continue;cells[id].push(p);for(let q of adj[p]){let b=grid[q];if(b>=0&&b!==id)ns[id].add(b);else if(b===-1)ss[id].add(water[q])}}
  ts.forEach((t,id)=>{let a=cells[id];t.size=a.length;t.neighbors=[...ns[id]].sort((a,b)=>a-b);t.seas=[...ss[id]].sort((a,b)=>a-b);let cx=a.reduce((n,p)=>n+p%W,0)/a.length,cy=a.reduce((n,p)=>n+(p/W|0),0)/a.length;let best=-Infinity;for(let p of a){let interior=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){let x=p%W+dx,y=(p/W|0)+dy;if(x>=0&&x<W&&y>=0&&y<H&&grid[y*W+x]===id)interior++}let score=interior*4-((p%W-cx)**2+((p/W|0)-cy)**2)*.3;if(score>best){best=score;t.anchor=p}}});
  return {version:1,width:W,height:H,settings:{...settings},grid,territories:ts,waterBodies:sea};
 }
 function distribute(map,abundance,seed){let r=rng(seed),types=["gold","pasture","iron","coal","timber"],list=map.territories.slice();for(let i=list.length-1;i>0;i--){let j=r()*(i+1)|0;[list[i],list[j]]=[list[j],list[i]]}let n=Math.round(list.length*{low:.4,medium:.6,high:.8}[abundance]);list.forEach((t,i)=>t.resource=i<n?types[i<5?i:r()*5|0]:null);map.settings.abundance=abundance;map.resourceSeed=seed;return map}
 function validate(map){
  if(!map||map.version!==1||map.width!==W||map.height!==H||!map.settings||!Number.isInteger(map.settings.count)||map.settings.count<20||map.settings.count>50||!Array.isArray(map.grid)||map.grid.length!==N||map.grid.some(v=>!Number.isInteger(v)||v< -1||v>=map.settings.count))throw Error("Invalid map data");
  let d=describe(map.grid,map.settings);
  for(let t of d.territories){if(t.size<9)throw Error("Territory too small");let seen=new Set([t.anchor]),q=[t.anchor];for(let i=0;i<q.length;i++)for(let v of adj[q[i]])if(map.grid[v]===t.id&&!seen.has(v)){seen.add(v);q.push(v)}if(seen.size!==t.size)throw Error("Disconnected territory")}
  if(map.settings.boundary&&map.grid.some((v,p)=>v>=0&&(p%W===0||p%W===W-1||(p/W|0)===0||(p/W|0)===H-1)))throw Error("Invalid water boundary");
  if(map.territories){for(let t of d.territories){let r=map.territories[t.id]?.resource;if(r!=null&&!["gold","pasture","iron","coal","timber"].includes(r))throw Error("Invalid resource");t.resource=r??null}}
  d.resourceSeed=map.resourceSeed;return d;
 }
 return {W,H,generate,validate,distribute,rng};
})();
if(typeof module !== 'undefined') module.exports=LOC;
