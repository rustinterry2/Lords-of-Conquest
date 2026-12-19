/* Exercise the actual service worker using a deterministic Cache API test double. */
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const root = path.join(__dirname, ".."), scope = "https://example.test/Lords-of-Conquest/";
const read = name => fs.readFileSync(path.join(root, name));
function contentFor(url) {
  const u = new URL(typeof url === "string" ? url : url.url);
  assert(u.href.startsWith(scope));
  return new Response(read(u.pathname.slice(new URL(scope).pathname.length)));
}
async function run() {
  const cachesByName = new Map([["loc-map-obsolete", new Map()], ["unrelated", new Map()]]);
  const handlers = {};
  let claimed = false, requests = 0;
  const caches = {
    async keys(){return [...cachesByName.keys()]},
    async delete(name){return cachesByName.delete(name)},
    async open(name){
      const data = cachesByName.get(name) || new Map();
      cachesByName.set(name, data);
      return {
        async match(key){return data.get(typeof key==="string" ? key : key.url)?.clone()},
        async addAll(items){for(const item of items)data.set(item.url,contentFor(item))},
        async put(key,response){data.set(key,response)}
      };
    }
  };
  const context = vm.createContext({
    URL, Request, Response, caches,
    fetch: async () => {requests++;throw Error("Network unavailable");},
    self: {registration:{scope},clients:{claim:async()=>{claimed=true}},addEventListener:(name,fn)=>{handlers[name]=fn}}
  });
  vm.runInContext(read("sw.js").toString("utf8"), context);
  const paths = JSON.parse(vm.runInContext("JSON.stringify(PATHS)",context));
  const cache = vm.runInContext("CACHE",context);
  for (const page of ["index.html", "maps.html"]) {
    const html=read(page).toString("utf8");
    for (const m of html.matchAll(/<script[^>]*src="([^"]+)"/g))assert(paths.includes(m[1]),"Uncached script: "+m[1]);
  }
  for(const p of paths)assert(fs.existsSync(path.join(root,p.split("?")[0])),"Missing precache asset: "+p);
  const dispatch=async(name,props={})=>{
    let pending;
    handlers[name]({...props,waitUntil(p){pending=p},respondWith(p){pending=p}});
    return await pending;
  };
  await dispatch("install");
  assert.equal(cachesByName.get(cache).size,paths.length);
  await dispatch("activate");
  assert(claimed);assert(!cachesByName.has("loc-map-obsolete"));assert(cachesByName.has("unrelated"));
  // Offline home, map utility and every cached script, asset and versioned URL.
  for(const p of ["",...paths]){
    const request={method:"GET",url:new URL(p,scope).href,mode:["","index.html","maps.html"].includes(p)?"navigate":"same-origin"};
    const response=await dispatch("fetch",{request});
    assert(response&&response.ok,"Missing offline response: "+p);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),read((p||"index.html").split("?")[0]));
  }
  let message;
  await dispatch("message",{data:{type:"LOC_OFFLINE_STATUS"},ports:[{postMessage(value){message=value}}]});
  assert(message.ready);assert.equal(message.version,cache);assert.equal(message.count,paths.length);
  assert.equal(requests,0);
  console.log("PASS: "+paths.length+" precache URLs, offline navigation, cache activation and status message.");
}
run().catch(error=>{console.error(error);process.exitCode=1});
