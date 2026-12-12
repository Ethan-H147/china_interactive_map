import fs from'node:fs';import vm from'node:vm';import assert from'node:assert/strict';
const code=fs.readFileSync('dist/sw.js','utf8'),scope='https://atlas.example/',a='a'.repeat(40),b='b'.repeat(40),c='c'.repeat(40);
function fixture(origin=scope){const events=new Map(),stores=new Map(),calls=[],state={version:b,text:'current football code',offline:false};
 const key=u=>typeof u==='string'?u:u.url||u.href;
 const basic=text=>{const r=new Response(text);Object.defineProperty(r,'type',{value:'basic'});r.clone=()=>basic(text);return r;};
 const caches={async keys(){return [...stores.keys()]},async delete(name){return stores.delete(name)},async open(name){if(!stores.has(name))stores.set(name,new Map());const m=stores.get(name);return{async match(u){return m.get(key(u))?.clone()},async put(u,r){m.set(key(u),r.clone())}}}};
 const context={URL,Date,self:{registration:{scope:origin},skipWaiting(){},addEventListener:(name,fn)=>events.set(name,fn)},caches,async fetch(u,options={}){const url=key(u);calls.push({url,cache:options.cache});if(url.includes('version.json')){if(state.offline)throw TypeError('Offline');return Response.json({version:state.version});}if(state.offline)throw TypeError('Offline');return basic(options.cache==='reload'||options.cache==='no-cache'||options.cache==='no-store'?state.text:'old browser HTTP copy');}};
 Object.defineProperty(context,'localStorage',{get(){throw Error('Never touch account storage')}});Object.defineProperty(context,'indexedDB',{get(){throw Error('Never touch user databases')}});vm.runInNewContext(code,context);
 return{state,stores,calls,caches,async seed(name,url,text){await(await caches.open(name)).put(url,basic(text))},async fetch(path,mode='cors'){let result;events.get('fetch')({request:{url:origin+path,method:'GET',mode},respondWith:p=>result=p});return(await result).text()},async message(data){let done,reply;events.get('message')({data,ports:[{postMessage:value=>reply=value}],waitUntil:p=>done=p});await done;return reply;}};
}
const warm=fixture();await warm.message({store:[scope+'countries.js']});assert.equal(await warm.fetch('countries.js'),'current football code');assert(warm.calls.find(r=>r.url.endsWith('countries.js')).cache==='reload','Warm stores bypass stale HTTP responses');
const dataURL=scope+'data/globe-overview-land.bin';
await warm.message({store:[dataURL]});
assert.equal(warm.calls.find(r=>r.url===dataURL).cache,'no-cache','Warm geometry must revalidate before reuse');
assert.equal(await warm.fetch('data/globe-overview-land.bin'),'current football code');
await warm.message({store:[dataURL]});
assert.equal(warm.calls.filter(r=>r.url===dataURL).length,1,'Already stored geometry is not requested twice');
const f=fixture();await f.seed('atlas-'+b,scope+'countries.js','poisoned current-version copy');await f.seed('atlas-'+a,scope+'app.js','old app');await f.seed('other-app-cache',scope+'other','keep');assert.equal(await f.fetch('countries.js'),'current football code');assert(![...f.stores.keys()].some(k=>k==='atlas-'+b||k==='atlas-'+a));assert(f.stores.has('other-app-cache'));assert(f.stores.has('atlas-v2-'+b));
f.state.version=c;f.state.text='next deployment';await f.fetch('?refresh=1','navigate');assert.equal(await f.fetch('countries.js'),'next deployment');assert(!f.stores.has('atlas-v2-'+b));assert(f.stores.has('atlas-v2-'+c));
f.state.offline=true;await f.fetch('?refresh=2','navigate').catch(()=>{});assert.equal(await f.fetch('countries.js'),'next deployment','An established cache survives a temporary network failure');const before=[...f.stores.keys()];assert.equal((await f.message({refreshAppFiles:true})).refreshed,false);assert.deepEqual([...f.stores.keys()],before,'Failed repair does not discard files');
f.state.offline=false;assert.equal((await f.message({refreshAppFiles:true})).refreshed,true);assert.deepEqual([...f.stores.keys()],['other-app-cache']);assert.equal(await f.fetch('countries.js'),'next deployment');
const local=fixture();local.state.version=null;await local.message({store:[scope+'countries.js']});assert.equal(local.stores.size,0,'Unversioned previews do not retain an application cache');
console.log('Application cache: stale HTTP warm copies, poisoned legacy stores, deployment changes, offline preservation, explicit repair and unrelated storage isolation passed.');
for(const origin of ['http://127.0.0.1:4174/','http://localhost:4174/','http://[::1]:4174/']){
 const preview=fixture(origin);await preview.seed('atlas-v2-'+b,origin+'countries.js','old two-level configuration');await preview.seed('unrelated-cache',origin+'keep','keep');
 assert.equal(await preview.fetch('countries.js'),'current football code','A published version stamp cannot enable preview caching');assert(![...preview.stores.keys()].some(k=>k.startsWith('atlas-')));assert(preview.stores.has('unrelated-cache'));assert(preview.calls.some(c=>c.url===origin+'countries.js'&&c.cache==='no-store'));assert(!preview.calls.some(c=>c.url.includes('version.json')),'A local preview does not depend on a deployment version');
}
console.log('Loopback previews bypass stale commit-version caches, preserve unrelated storage, and request current files.');
