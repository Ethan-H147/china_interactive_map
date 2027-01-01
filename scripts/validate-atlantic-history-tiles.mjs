import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {closeHistoricalRing,supportHistoricalEdges} from './shared-historical-simplification.mjs';
import {line,segment,trimCoastalFolds} from './empire-edges.mjs';
import {alignAlberta} from './alberta-seam.mjs';
import {groupHistoricalFaces} from './prepare-atlantic-history.mjs';
import {createHash}from'node:crypto';import {gunzipSync}from'node:zlib';import {pathToFileURL}from'node:url';
// The two copies of a simplified ring start can both disappear. Preserve
// the actual corner against the tile buffer, including on a triangle.
const triangle=[[1767,8088],[4504,8256],[1766,8256]];
closeHistoricalRing(triangle);
closeHistoricalRing(triangle);
assert.deepEqual(triangle,[[1767,8088],[4504,8256],[1766,8256],[1767,8088]]);
// The selected outline must stop at the tip's base even if MapLibre
// could still paint its out-and-back segments as one long stroke.
const edge=(l,r,...geometry)=>({tags:{l,r},geometry});
const shared=edge(1,2,[[10,0],[10,10]]);
const outline={features:[shared,edge(1,-1,[[0,0],[10,0],[10,10],[40,40],[10,10],[0,0]]),edge(1,-1,[[25,25],[15,25]])]};
supportHistoricalEdges({features:[
 {tags:{id:1},geometry:[[[0,0],[10,0],[10,10],[40,40],[10,10],[0,0]]]},
 {tags:{id:2},geometry:[[[10,10],[10,0],[15,10],[10,10]]]},
 {tags:{water:true},geometry:[[[25,25],[15,25],[15,20],[25,25]]]}
]},outline);
assert.deepEqual(outline.features,[shared,edge(1,-1,[[0,0],[10,0],[10,10]],[[10,10],[0,0]])]);
// A clipped coast may return to its starting point after several
// segments. Clean the polygon, matching water and stroke together.
// Preserve a real inlet, even when it is narrow on the screen.
for(const width of [0,.0000001,.00003]){
 const tip=[[.02,.02],[.02,.0217],[.02,.025],[.02,.02515],[.0200001,.02513],[.02+width,.02]];
 const start=[[0,0],[.03,0],[.03,.02]],end=[[0,.02],[0,0]];
 const ring=[...start,...tip,...end];
 const expected=width>.00001?ring:[...start,tip[0],...(width?[tip.at(-1)]:[]),...end];
 const face={properties:{id:1},geometry:{type:'Polygon',coordinates:[ring]}};
 const water={geometry:{type:'Polygon',coordinates:[ring.slice().reverse()]}};
 const lines=[line(1,-1,ring.slice(0,6)),line(1,-1,ring.slice(5))];
 trimCoastalFolds([face],lines,[water],[]);
 const path=f=>f.geometry.type==='Polygon'?f.geometry.coordinates[0]:f.geometry.coordinates[0][0];
 assert.deepEqual(path(face),expected);
 assert.deepEqual(path(water),expected.slice().reverse());
 const segments=points=>points.slice(1).map((q,i)=>segment(points[i],q));
 assert.deepEqual(lines.flatMap(e=>e.geometry?segments(e.geometry.coordinates):[]).sort(),segments(expected).sort());
}
const root=path.resolve(process.env.ATLAS_ROOT||'.');
const {decodeData}=await import(pathToFileURL(root+'/dist/geo-pack.mjs'));
const {packShapes,shapeAtLocation}=await import(pathToFileURL(root+'/dist/historic-shapes.mjs'));
const {historicalTileKey,readHistoricalTileIndex,createHistoricalTileStore}=await import(pathToFileURL(root+'/dist/historical-vector-tiles.mjs'));
const {VectorTile}=await import(pathToFileURL(root+'/node_modules/@mapbox/vector-tile/index.js'));
const {PbfReader}=await import(pathToFileURL(root+'/node_modules/pbf/index.js'));
const hash=b=>createHash('sha256').update(b).digest('hex');
function coordinate(z,lng,lat){const n=2**z,x=((lng+180)/360*n%n+n)%n,y=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n;return{x:Math.floor(x),y:Math.floor(y),px:(x-Math.floor(x))*8192,py:(y-Math.floor(y))*8192};}
function inside(rings,x,y){let odd=false;for(const ring of rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if(a.y>y!==b.y>y&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)odd=!odd;}return odd;}
function nearBoundary(shapes,lng,lat,z){
 const scale=8192*2**z/360,cos=Math.cos(lat*Math.PI/180),limit=z===12?1.5:4.5,margin=limit/scale;
 for(const {xy,starts,box:[w,s,e,n]}of shapes){if(lng<w-margin||lng>e+margin||lat<s-margin||lat>n+margin)continue;
  for(let r=0;r+1<starts.length;r++)for(let i=starts[r],j=starts[r+1]-1;i<starts[r+1];j=i++){
   const ax=(xy[j*2]-lng)*scale,ay=(xy[j*2+1]-lat)*scale/cos,bx=(xy[i*2]-lng)*scale,by=(xy[i*2+1]-lat)*scale/cos;
   const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy||1)));
   if(Math.hypot(ax+t*dx,ay+t*dy)<=limit)return true;
  }
 }return false;
}
const reports=[];
const allUKEdges=process.argv.includes('--all-uk-edges');
const countries=process.argv.slice(2).filter(arg=>arg!=='--all-uk-edges');
for(const country of countries.length?countries:['united-states','united-kingdom','canada']){
 const base=root+'/dist/data/europe/'+country+'/history/',folder=base+'tiles/',metadata=JSON.parse(gunzipSync(fs.readFileSync(folder+'scene.bin'))),compressedIndex=fs.readFileSync(folder+'index.bin');
 const manifest=JSON.parse(gunzipSync(fs.readFileSync(folder+metadata.tiles.manifest)));assert.deepEqual(manifest,{version:1,tiles:metadata.tiles});
 for(const source of metadata.tiles.sources)assert.equal(hash(fs.readFileSync(root+'/'+source.file)),source.sha256,'Pinned geometry '+source.file);
 assert.equal(hash(compressedIndex),metadata.tiles.indexSha256);
 const index=readHistoricalTileIndex(gunzipSync(compressedIndex)),sizes=[];
 for(const [i,expected]of metadata.tiles.chunks.entries()){const bytes=fs.readFileSync(folder+String(i).padStart(4,'0')+'.bin');assert.equal(hash(bytes),expected);sizes.push(bytes.length);}
 const raw=gunzipSync(compressedIndex);let previous=-1;
 for(let i=0;i<index.count;i++){const at=16+16*i,key=raw.readUInt32LE(at),chunk=raw.readUInt32LE(at+4),offset=raw.readUInt32LE(at+8),length=raw.readUInt32LE(at+12)&0x7fffffff;assert(key>previous);previous=key;if(length)assert(offset+length<=sizes[chunk]);}
 if(metadata.renderFaces){
  const ids=new Set(metadata.renderFaces);assert.equal(ids.size,metadata.renderFaces.length,'Unique geometry-backed face IDs');
  assert(metadata.renderFaces.every(id=>Number.isSafeInteger(id)&&id>=0),'Valid geometry-backed face IDs');
  for(const [,l,r]of metadata.edges)for(const id of [l,r])if(id>=0)assert(ids.has(id),'Every shared edge retains both ownership references');
  for(const id of Object.values(metadata.labels))assert(ids.has(id),'Every compiled label retains its physical face');
 }
 const retained=await decodeData(fs.readFileSync(base+'borders.bin'));
 const compact=country==='canada'?groupHistoricalFaces(retained.configs):null;
 if(compact){
  assert.equal(metadata.faceCount,compact.representatives.length);
  assert(metadata.faceCount<1000&&metadata.edges.length<2000,'Bound the number of Canadian state updates');
  for(const [index,config] of retained.configs.entries()){
   const lines=new Set(config.lines),owners=metadata.configs[index].face;
   for(const {properties:{a,l,r}} of retained.arcs.features){
    const left=owners[compact.ids[l]],right=owners[compact.ids[r]];
    assert.equal(left>=0&&right>=0&&left!==right,lines.has(a),'Historical line visibility in configuration '+index);
   }
  }
  alignAlberta(retained);
  const pairs=new Set();
  for(const {properties:{l,r},geometry} of retained.arcs.features){
   const a=compact.ids[l]??-1,b=compact.ids[r]??-1;
   if(geometry&&a!==b)pairs.add(Math.max(a,b)+','+Math.min(a,b));
  }
  assert.deepEqual(new Set(metadata.edges.map(([,l,r])=>l+','+r)),pairs,'Only the corrected physical boundaries survive grouping');
 }
 assert.equal(Object.keys(metadata.years).length,{'united-states':218,'united-kingdom':319,canada:161}[country]);
 for(const [year,dated]of Object.entries(retained.years)){
  const old=retained.configs[dated.config],now=metadata.configs[metadata.years[year].config];
  const expected=old.units.map(unit=>{
   // The shared dataset still has the earlier clip boxes. Check
   // the new camera targets explicitly, including the 1811 Java label.
   if(country==='united-kingdom'){
    if(unit.key==='british-north-america'&&year>=1824&&year<1846)return {...unit,label:[-89.186161,48.451782]};
    if(unit.key==='british-north-america'&&(+year>=1788&&+year<1803||+year>=1811&&+year<1814)){
     const anchor=retained.years[year<1803?1763:1805];
     return {...unit,label:retained.configs[anchor.config].units.find(u=>u.key===unit.key).label};
    }
    if(unit.key==='arctic-territories'&&year<1870)return {...unit,bounds:[[-117.111149,67.010558],[-62.314323,83.136549]]};
    if(unit.key==='arctic-territories'&&year>=1870&&year<1880)return {...unit,bounds:[[-126.008662,61.308215],[-61.091316,83.136549]],label:[-99.3,72.66]};
    if(unit.key==='falklands'&&old.face[23171]>=0)return {...unit,bounds:[[-61.458187,-52.261043],[-59.189439,-50.996668]]};
    if(unit.key==='north-borneo')return {...unit,bounds:[[115.12106,4.06724],[119.26899,7.36098]]};
    if(unit.key==='brunei')return {...unit,bounds:[[114.075926,year<1890?3.80806:4.002666],[year<1901?115.64283:115.364672,5.045878]]};
    if(unit.key==='sarawak')return {...unit,bounds:[[109.538051,0.853821],[115.679412,year<1905?4.96658:4.99183]],
     label:retained.configs[retained.years[1905].config].units.find(u=>u.key==='sarawak').label};
    if(unit.key==='malaya'&&year<1909){
     const bounds=[[100.36107,year<1885?2.390867:1.26204],[year<1885?102.067761:104.54848,5.934389]];
     return {...unit,bounds,label:year<1888?[101.038,4.418]:unit.label};
    }
    if(unit.key==='cape'&&year>=1843){
     const [sw,[e,n]]=unit.bounds;
     const east=year<1887?31.504649:year<1895?32.662846:32.944985;
     return {...unit,bounds:[sw,[Math.max(e,east),Math.max(n,-27.376583)]]};
    }
    if(unit.key==='gambia'&&year<1889){
     const west=year<1840?-16.62712:year<1853?-16.690078:-16.724618;
     const bounds=[[west,year<1826?13.442376:13.328164],year<1823?[-16.570258,13.473614]:[-14.711387,13.557446]];
     return {...unit,bounds,label:[-16.586,13.455]};
    }
    if(unit.key==='gold-coast'&&year<1898){
     const bounds=[[year<1895?-3.119455:-3.260727,4.740723],[year<1885?.708144:1.200317,year<1890?6.543:year<1895?6.6616389:6.820472]];
     return {...unit,bounds,label:[-1.122,5.53]};
    }
    if(unit.key==='minorca')return {...unit,bounds:[[3.790786,39.799251],[4.327784,40.094574]]};
    if(unit.key==='ionian-islands')return {...unit,bounds:[[19.37205,35.81976],[23.327821,39.896634]]};
    if(unit.key==='new-zealand'){
     const bounds=year<1842?[[166.425043,-47.290001],[178.578533,-34.12988]]:
      year>=1853&&year<1863?[[166.425043,-49.714719],[183.845747,-34.12988]]:
      [[165.868951,-52.620881],[183.845747,year<1887?-34.12988:-29.231342]];
     return {...unit,bounds};
    }
    if(year>=1902&&unit.key==='egypt')return {...unit,bounds:[[unit.bounds[0][0],21.720887],unit.bounds[1]]};
    if(year>=1902&&unit.key==='sudan')return {...unit,bounds:[unit.bounds[0],[unit.bounds[1][0],23.147108]]};
    if(unit.key==='aden')return {...unit,bounds:[+year>=1857?[43.387447,12.631974]:[44.806002,12.723085],[45.091049,12.928873]],label:[45.028,12.778]};
    if(unit.key==='java')return {...unit,bounds:[[105.100541,-8.78031],[114.617802,-5.714247]],
     label:[108.09,-6.867]};
    if(unit.key==='solomons')return {...unit,bounds:[[155.512275,-12.307936],[169.852553,-5.092126]]};
    if(unit.key==='papua')return {...unit,bounds:[[140.840333,-11.656156],[154.398839,-5]]};
   }
   return unit;
  });
  assert.deepEqual(now.units.slice(0,old.units.length),expected,'Unit records at '+year);
  const owners=compact?compact.ids.map(id=>id===-1?-1:now.face[id]):now.face.slice(0,old.face.length);
  const expectedOwners=old.face.slice();
  if(country==='united-kingdom'){
   // Eastern posts disappear into the surrounding land when the frontier
   // catches up. Separate fragments of shared IDs retain all later owners.
   for(const [start,ids] of [[1763,[632,695,723]],[1769,[520,522,526,633,637,657,658]],[Infinity,[648,649,650,652,940,1185]],
    [1805,[668,1160,1163,1165,1178,1179,1184,8776,8777,8779,10228,10229,10232,10233,10234,10239,10960,11219,11222,11224,11242]],
    [1815,[654,655,8754,8756,8762,8763,8764,8765,8766,8767,11226,11229,11230,11248,25619]],
    [1866,[1159,1161,10247,10253]]])
    if(+year<start)for(const id of ids)expectedOwners[id]=-1;
   expectedOwners[1314]=old.face[1310];
   const split=[[95,1763],[623,1763],[95,1769],[630,1763],[629,1763],[643,1763],[89,1769],
    [707,1769],[625,1769],[672,1769],[678,1769],[707,Infinity],[10,Infinity],[8790,1853],[8602,1805],
    [1163,1866],[1165,1866],[8765,1866],[10233,1866]];
   assert.deepEqual(now.face.slice(25930,25949),split.map(([id,start])=>year<start?-1:old.face[id]),'Post fragments in '+year);
   assert.deepEqual(now.face.slice(25949,25952),[old.face[677],old.face[8602],old.face[1143]],
    'St Lawrence bank dates in '+year);
   // Post symbols do not confer land ownership. Retain the Columbia
   // claim and the later BC mainland at sites inside those boundaries.
   if(+year<1866){
    for(const id of [1269,1296,1297,1299,1300,1301,1303,1304,1305,1306,1307,1315,1316,1321,1329,1330,1331,1333,1654,2910])
     expectedOwners[id]=-1;
    for(const id of [1317,1318,1319,1320])expectedOwners[id]=old.face[1551];
    for(const id of [1327,1332])expectedOwners[id]=old.face[1352];
    if(+year>=1788)assert.equal(now.face[25874],now.face[1197]);
   }
   if(+year===1814||+year===1815){
    assert.equal(now.units.length,old.units.length+1);
    assert.equal(now.units.at(-1).key,'java');
    expectedOwners[25343]=expectedOwners[25345]=old.units.length;
   }
   if(+year===1814||+year===1816){
    const moved=metadata.events[year].filter(e=>e.name==='British administration of Java');
    assert.deepEqual(moved.map(e=>e.when),+year===1814?[]:['1816']);
   }
   // Remote islands use previously empty NZ cells so their dates can
   // differ from the main islands. Check every year, including absences.
   expectedOwners[25349]=year>=1842?old.face[25348]:-1;
   expectedOwners[25350]=year>=1842&&(year<1853||year>=1863)?old.face[25348]:-1;
   expectedOwners[25351]=year>=1887?old.face[25348]:-1;
   // The inland pockets are part of the adjacent dated land. Check
   // transitions independently, including years formerly grouped together.
   expectedOwners[24370]=+year===1801||year>=1808&&year<=1814||year>=1845&&year<1947?old.units.findIndex(u=>u.key==='india'):-1;
   for(const [id,neighbor] of [[24056,24055],[24362,24360],[24363,24048],[24364,24365],[24757,24248]]){
    if(old.face[id]<0)expectedOwners[id]=old.face[neighbor];
   }
   if(year>=1850)for(const id of [24057,24058,24059])expectedOwners[id]=old.face[24017];
   if(year>=1865)expectedOwners[24599]=old.face[24063];
   expectedOwners[25164]=year>=1888?old.face[25084]:-1;
   expectedOwners[25128]=year>=1889?old.face[25084]:-1;
   if(year>=1816&&year<1889){
    const id=year<1820?old.units.length:old.face[23761];
    expectedOwners.fill(-1,23760,23775);
    const settlements=[[23761,1816],[23760,1823],[23762,1826],[23763,1840],[23770,1853],[23771,1857]];
    for(const [f,start] of settlements)if(year>=start)expectedOwners[f]=id;
    const unit=now.units[id];
    assert.equal(unit.key,'gambia');
    if(year<1820){
     assert.deepEqual(unit.bounds,[[-16.62712,13.442376],[-16.570258,13.473614]]);
     assert.deepEqual(unit.label,[-16.586,13.455]);
    }
    const notices=metadata.events[year]?.filter(e=>e.name===unit.name)||[];
    assert.deepEqual(notices.map(e=>e.when),settlements.some(([,y])=>+year===y)?[year]:[],'Gambia timeline at '+year);
   }
   if(year>=1895)expectedOwners[23781]=old.face[23777];
   expectedOwners.fill(old.face[23796],25854,25857);
   const cape=old.face[23456];
   const dates=[1843,1865,1887,1895,1847,1879,1884,1894];
   const southern=dates.map((start,i)=>year>=start||i===4&&+year===1835?cape:-1);
   assert.deepEqual(now.face.slice(25922,25930),southern,'Southern African frontier in '+year);
   for(const [id,from] of [[24506,1861],[24706,1850],[24708,1835]]){
    expectedOwners[id]=[1815,1816].includes(+year)||year>=from?old.face[24017]:-1;
   }
   expectedOwners[24707]=year>=1865?old.face[24017]:-1;
   const [trusan,sabah,brunei]=[old.face[25195],old.face[25196],old.face[25198]];
   expectedOwners[25197]=trusan;
   expectedOwners[25202]=year<1890?brunei:trusan;
   expectedOwners[25229]=year<1901?brunei:year<1905?sabah:trusan;
   expectedOwners.fill(-1,25846,25853);
   if(year>=1870&&year<1880){
    expectedOwners[12745]=old.face[25625];
    expectedOwners[12710]=old.face[1197];
   }
   if(year>=1763&&year<1774||year>=1809&&year<1927){
    for(let id=25770;id<=25788;id++)if(id!==25775&&id!==25787)expectedOwners[id]=old.face[1656];
   }
   const [egypt,sudan]=[old.face[23400],old.face[23401]];
   assert.deepEqual(now.face.slice(25911,25913),year<1902?[sudan,egypt]:[egypt,sudan],'Red Sea administration in '+year);
  }
  assert.deepEqual(owners,expectedOwners,'Ownership at '+year);
 }
 const groups=country==='canada'?[{file:'borders.bin',points:[[-76.6,45.4],[-98,51.8],[-105,51],[-68.50,63.78],[-135,62],[-53.2,47.1],[-85,58],[-63.1,46.4]]}]:
 country==='united-states'?[{file:'coastal-display.bin',points:[[-119.5,37.2],[-152,64],[-85.7,46.3],[-76.1,38],[-70.2,41.7],[-90,37],[-157.85,21.3],[-83,25],[-80,26]]}]:[
  {file:'coasts/north-america.bin',points:[[-82,28],[-70.2,41.7],[-63.62,44.65],[-56,49],[-84,26],[-71,40]]},
  {file:'coasts/australia.bin',points:[[151.231,-33.8724],[151.243,-33.857],[133.88,-23.7],[130,-13]]},
  {file:'coasts/new-zealand.bin',points:[[174.77,-41.29],[174.9,-41.5],[172.6,-43.5]]},
  {file:'coasts/south-asia.bin',points:[[79,22],[77.22,28.61],[84,12],[90.4,23.8]]},
  {file:'coasts/malaya.bin',points:[[103.85,1.29],[103.64,1.23],[103.77,1.1]]},
  {file:'coasts/crown-dependencies.bin',points:[[-4.5,54.2],[-2.11,49.19],[-3,49.5]]}
 ];
 const chunkCache=new Map();
 const tile=(z,p)=>{const entry=index.lookup(z,p.x,p.y);if(!entry.length)return null;let bytes=chunkCache.get(entry.chunk);if(!bytes){bytes=fs.readFileSync(folder+String(entry.chunk).padStart(4,'0')+'.bin');chunkCache.set(entry.chunk,bytes);}return new VectorTile(new PbfReader(gunzipSync(bytes.subarray(entry.offset,entry.offset+entry.length))));};
 let points=0,shoreGeneralizations=0;
 for(const group of groups){const data=await decodeData(fs.readFileSync(base+group.file)),shapes=packShapes(data.faces.features.filter(f=>f.properties.f>=0)),water=packShapes(data.water?.features||[]);
  for(const [lng,lat]of group.points)for(const z of [5,8,12]){
   const landFirst=country==='united-kingdom';
   const face=!landFirst&&shapeAtLocation(water,{lng,lat})?undefined:shapeAtLocation(shapes,{lng,lat})?.properties.f;
   const expected=compact?(compact.ids[face]>=0?compact.ids[face]:undefined):face;
   const p=coordinate(z,lng,lat),layer=tile(z,p)?.layers.faces,hits=[];
   for(let i=0;i<(layer?.length||0);i++){const f=layer.feature(i);let geometry;try{geometry=f.loadGeometry();}catch(error){throw Error(JSON.stringify({country,z,lng,lat,feature:i,properties:f.properties})+' '+error.message);}if(inside(geometry,p.px,p.py))hits.push(f.properties);}
   const actual=!landFirst&&hits.some(f=>f.water)?undefined:hits.find(f=>!f.neutral&&!f.water)?.id;
   if(actual!==expected){assert(nearBoundary([...shapes,...water],lng,lat,z),'Canonical dry land/water '+country+' z'+z+' '+[lng,lat]+' expected '+expected+' got '+actual);shoreGeneralizations++;}points++;
  }
 }
 function segments(feature,visit){
  for(const line of feature.loadGeometry())for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i];if(a.x===b.x&&a.y===b.y)continue;
   visit([a.x+','+a.y,b.x+','+b.y].sort().join('/'),a,b);
  }
 }
 // The regular suite checks both named owners at the repaired bends.
 // The optional sweep also catches stray or missing strokes anywhere
 // else, including at intermediate zooms where thin polygons collapse.
 function checkAllUKEdges(){
  const {extent,maxzoom}=metadata.tiles;
  const active=new Set();
  for(const config of metadata.configs)config.face.forEach((u,i)=>{if(u>=0)active.add(i);});
  const toggle=(set,k)=>{if(!set.delete(k))set.add(k);};
  let strokes=0,sides=0,z=0;
  for(let row=0;row<index.count;row++){
   const at=16+row*16,key=raw.readUInt32LE(at);
   if(!(raw.readUInt32LE(at+12)&0x7fffffff))continue;
   while(historicalTileKey(z+1,0,0)<=key)z++;
   const n=2**z,k=key-historicalTileKey(z,0,0),x=k%n,y=Math.floor(k/n);
   const {faces,edges}=tile(z,{x,y}).layers;
   const perimeter=new Set(),ink=new Set(),exposed=new Map();
   for(let i=0;i<(edges?.length||0);i++){
    const f=edges.feature(i),{l,r}=f.properties;
    if(l===r||l<0&&r<0)continue;
    segments(f,key=>{strokes++;ink.add(key);});
   }
   for(let i=0;i<(faces?.length||0);i++){
    const f=faces.feature(i),{id,neutral,water}=f.properties;
    if(neutral||water)continue;
    const ring=new Set();
    segments(f,(key,a,b)=>{
     // A retraced tip in one clipped polygon cancels. The same edge
     // shared by two different polygons still supports an outline.
     toggle(ring,key);
     if(!active.has(id))return;
     sides++;
     if(ink.has(key))return;
     if(Math.max(a.x,b.x)<0||Math.max(a.y,b.y)<0||Math.min(a.x,b.x)>extent||Math.min(a.y,b.y)>extent)return;
     // Below the finest zoom allow a half-pixel step on small islands.
     if(z<maxzoom&&Math.hypot(a.x-b.x,a.y-b.y)<=extent/1024)return;
     if(!exposed.has(id))exposed.set(id,new Set());
     toggle(exposed.get(id),key);
    });
    for(const key of ring)perimeter.add(key);
   }
   for(const key of ink)if(!perimeter.has(key))assert.fail('Outline off land at '+[z,x,y]+' segment '+key);
   for(const [id,keys] of exposed)if(keys.size)assert.fail('Missing outline on '+id+' at '+[z,x,y]+' segment '+keys.values().next().value);
  }
  return {strokes,sides};
 }
 const sweep=country==='united-kingdom'&&allUKEdges?checkAllUKEdges():undefined;
 // Check both sides of repaired borders in the actual shipping tiles.
 function checkSeam(name,nw,se,accept){
  const z=12,start=coordinate(z,...nw),end=coordinate(z,...se),seen=new Set();
  for(let x=start.x;x<=end.x;x++)for(let y=start.y;y<=end.y;y++){
   const layers=tile(z,{x,y})?.layers;if(!layers?.edges)continue;
   const sides=new Map(),edges=[];
   for(let i=0;i<layers.edges.length;i++){
    const f=layers.edges.feature(i),{l,r}=f.properties;
    if(!accept(f.properties))continue;
    edges.push(f);for(const side of [l,r])if(side>=0)sides.set(side,new Set());
   }
   if(!edges.length)continue;
   for(let i=0;i<layers.faces.length;i++){
    const f=layers.faces.feature(i),side=sides.get(f.properties.id);
    if(side)segments(f,segment=>side.add(segment));
   }
   for(const f of edges){
    const {id,l,r}=f.properties;
    segments(f,segment=>{
     for(const face of [l,r])if(face>=0)assert(sides.get(face).has(segment),name+' edge '+id+' differs from fill '+face+' at '+segment);
     seen.add(id);
    });
   }
  }
  return seen;
 }
 if(country==='united-states'){
  const owner=year=>metadata.configs[metadata.years[year].config].face;
  assert.equal(owner(1836)[1956],owner(1836)[1957]);
  assert.notEqual(owner(1846)[1956],owner(1846)[1957]);
  const seen=checkSeam('Oregon',[-122.71,49.003],[-119.799,48.997],({id,l,r})=>{
   if(id<18710||id>18721)return false;
   assert.deepEqual([l,r],[1956,1957]);return true;
  });
  assert.equal(seen.size,12,'All repaired Oregon stretches share one edge');
 }else if(country==='canada'){
  const seen=checkSeam('District of Alberta',[-114.36,49.07],[-109.98,48.993],({l,r})=>
   l===109&&r===106||l===479&&r===105||r===-1&&[105,106,109,479].includes(l));
  assert.equal(seen.size,6,'Two inland junctions and their four international stretches');
 }else if(country==='united-kingdom'){
  const banks=new Set([25949,25950,25951]);
  // Check the shipping geometry across Lake Saint-Pierre and at each
  // adjoining reach. The compiler also checks the unsimplified edges,
  // including subpixel strips that disappear during tile rounding.
  for(const [place,nw,se] of [
   ['Lake Saint-Pierre',[-73.17,46.42],[-72.32,46.05]],
   ['Lake Saint-François',[-74.57,45.19],[-74.28,45.07]],
   ['Montréal',[-73.87,45.65],[-73.66,45.51]],
   ['Québec',[-71.31,46.98],[-71.03,46.76]],
   ['Beauport bank junction',[-70.74,47.12],[-70.7,47.09]]
  ]){
   const segments=checkSeam(place,nw,se,({l,r})=>banks.has(l)||banks.has(r));
   assert(segments.size,'Missing St Lawrence outline at '+place);
  }
  const seen=checkSeam('Bechuanaland',[19.92,-17.68],[29.4,-27],({l,r})=>l===23636||r===23636);
  assert(seen.size>100,'Bechuanaland shares the detailed southern colonial boundary');
  const frame=metadata.configs[metadata.years[1920].config];
  const borders=checkSeam('Brunei',[114.07,4.9],[115.37,4],({l,r,coast,selectionOnly})=>{
   if(r<0||l!==25198&&r!==25198)return false;
   assert(!coast&&!selectionOnly);
   const adjacent=l===25198?r:l;
   assert.equal(frame.units[frame.face[adjacent]].key,'sarawak');
   return true;
  });
  assert.equal(borders.size,6,'Brunei shares both land borders and the river island edge with Sarawak');
  const limpopo=checkSeam('Southern Rhodesia',[29.28,-22.12],[31.29,-22.41],({l,r,coast,selectionOnly})=>{
   if(r!==23647||l===23636)return false;
   assert(!coast&&!selectionOnly);
   assert.equal(frame.units[frame.face[l]].key,'south-africa');
   return true;
  });
  assert.equal(limpopo.size,32,'The Limpopo is shared from Botswana to Mozambique');
  const joins=(a,b)=>({l,r})=>l===a&&r===b||r===a&&l===b;
  for(const [name,nw,se,pair] of [
   ['Yukon and Alaska',[-141.013,68.54],[-140.985,68.47],[1302,-1]],
   ['Alaska Panhandle',[-134.07,58.82],[-134.01,58.75],[4473,4474]],
   ['British Columbia and Washington',[-121.82,49.02],[-121.69,48.98],[1551,1553]],
   ['Quebec and New York',[-74.185,45.01],[-74.135,44.98],[521,704]],
   ['Quebec and Vermont',[-72.722,45.022],[-72.635,44.99],[647,677]],
   ['Quebec and Maine',[-69.75,46.996],[-69.70,46.94],[89,734]],
   ['Labrador and Quebec on the northern divide',[-64.18,57.90],[-64.10,57.80],[1197,10629]],
   ['Labrador and Quebec on the southern divide',[-66.244,52.272],[-66.211,52.24],[673,12057]],
   ['Halaib shore',[36.42,22.43],[36.44,22.41],[25912,-1]],
   ['Southern Rhodesia and Mozambique',[31.24,-15.58],[33.2,-22.41],[23647,-1]],
   ['The Zambezi',[25.2,-15.57],[30.51,-18.1],[23647,23709]],
   ['Northern Rhodesia and Mozambique',[33.01,-13.97],[33.26,-14.09],[23709,-1]],
   ['The Kibish',[35.27,5.43],[35.96,4.65],[23401,-1]],
   ['Karakoram margin',[76.68,35.73],[78.09,34.79],[24527,-1]],
   ['Northern Rhodesia and Nyasaland',[32.5,-9.35],[33.87,-14.07],[23709,23711]],
   ['Nyasaland and Tanganyika',[33.7,-9.3],[34.99,-9.99],[23711,23710]],
   ['Pondicherry',[79.59,12.06],[79.91,11.77],[24112,24168]],
   ['Tranquebar',[79.78,11.09],[79.88,10.97],[24112,24370]],
   ['Tranquebar and Karaikal',[79.78,11.03],[79.88,10.97],[24171,24370]],
   ['Karaikal',[79.7,11.05],[79.9,10.8],[24112,24171]],
   ['Mahé',[75.49,11.77],[75.69,11.5],[24164,24166]],
   ['Yanam',[82.17,16.82],[82.38,16.55],[24181,24184]],
   ['Chandernagore',[88.34,22.89],[88.39,22.83],[24017,24020]],
   ['Lower Burma',[97.35,16.6],[97.75,16.19],[24617,-1]],
   ['Trusan and Lawas',[115.29,4.91],[115.55,4.59],[25195,25229]],
   ['Trusan and North Borneo',[115.49,4.65],[115.7,4.09],[25195,25196]],
   ['Lawas and North Borneo',[115.42,5.01],[115.66,4.59],[25229,25196]],
   ['Limbang and Trusan',[115.28,4.33],[115.55,3.91],[25202,25195]],
   ['Limbang and Sarawak',[114.75,4.18],[115.54,3.79],[25202,25197]],
   ['Johor',[103.92,1.64],[104.19,1.38],[25127,-1]],
   ['Johor and Pahang',[103.2,2.92],[103.76,2.13],[25127,25164]],
   ['Sikkim and Darjeeling',[88.03,27.24],[88.29,27.06],[24506,24706]],
   ['Darjeeling grant',[88.197,27.13],[88.355,26.86],[24708,24706]],
   ['Teesta',[88.41,27.073],[88.49,26.84],[24706,24707]],
   ['Gold Coast estuary',[.336,6.086],[.73,5.75],[23777,23787]],
   ['Ashanti and the Pra',[-1.68,6.12],[-1.132,5.81],[23777,23782]],
   ['Aden',[44.8,12.94],[45.1,12.75],[23439,23440]],
   ['Cross River estuary',[8.5,4.92],[8.64,4.7],[23837,23849]],
   ['Northern Cameroons',[11.45,9],[12.95,6.76],[23926,-1]],
   ['Southern Qatar',[50.79,24.8],[51.33,24.46],[23428,-1]],
   ['Aqaba',[34.93,29.65],[35,29.53],[23402,23417]],
   ['Aden protectorate',[43.88,12.73],[44.46,12.56],[23440,-1]],
   ['Naga hills',[95.02,26.6],[95.21,26.4],[24083,24832]],
   ['Manipur',[94.04,23.97],[94.15,23.8],[24551,24832]],
   ['Tiau',[93.34,23.67],[93.48,23.44],[24063,24832]],
   ['Burma northern tripoint',[97.33,28.25],[97.365,28.20],[24083,24832]],
   ['Upper Assam ridge',[96.92,28.45],[97.31,28.21],[24083,-1]],
   ['Dibang divide',[96.24,28.58],[96.4,28.38],[24601,-1]],
   ['Tawang ridge',[91.54,27.89],[91.83,27.68],[24833,-1]],
   ['Chin hills',[93.1,22.96],[93.22,22.8],[24617,24832]],
   ['Upper Naf',[92.54,22],[92.68,21.91],[24063,24617]],
   ['Ceded Mile',[-16.55,13.51],[-16.47,13.44],[23762,-1]],
   ['Albreda',[-16.395,13.34],[-16.38,13.325],[23762,23771]],
   ['Kombo',[-16.71,13.49],[-16.59,13.42],[23763,23770]],
   ['Bathurst',[-16.63,13.47],[-16.60,13.441],[23761,23763]],
   ['Orange at the Lesotho tripoint',[27.1,-30.28],[27.39,-30.55],[23459,23570]],
   ['Western Orange',[25.91,-30.4],[26.38,-30.74],[23459,23530]],
   ['Thukela estuary',[31.29,-29.12],[31.55,-29.26],[25922,25924]],
   ['Alfred County',[30.15,-30.56],[30.45,-30.75],[25922,25923]],
   ['Pongola',[31.9,-27.52],[32.52,-27.88],[25924,25925]],
   ['Great Kei mouth',[28.28,-32.55],[28.45,-32.72],[25926,23519]],
   ['Keiskamma',[27.2,-33.04],[27.53,-33.29],[23457,25926]],
   ['Port St Johns',[29.41,-31.51],[29.59,-31.65],[25928,25929]],
   ['Mthatha mouth',[29.09,-31.86],[29.22,-31.98],[23519,25929]],
   ['Mtentu coast',[29.7,-31.23],[30.1,-31.46],[25929,-1]],
   ['The Naf estuary',[92.23,21.1],[92.31,20.99],[24617,-1]],
   ['Sandwip channel',[91.69,22.46],[91.81,22.25],[24017,-1]],
   ['St. Croix and the Chiputneticook Lakes',[-67.91,45.96],[-67.39,45.2],[89,846]],
   ['Upper St. Croix',[-67.91,45.96],[-67.56,45.53],[10,846]],
   ['Irish frontier at Derry',[-7.55,55.08],[-7.25,54.93],[25503,25506]],
   ['Irish frontier at Newry',[-6.45,54.2],[-6.25,54.05],[25503,25506]],
   ['Cheduba and the Arakan coast',[93.4,18.97],[94.48,18.26],[24617,-1]],
   ['Ethiopia and Anglo-Egyptian Sudan',[33.94,9.66],[34.18,9.43],[23401,-1]],
   ['Uganda and Anglo-Egyptian Sudan',[30.85,4.38],[34.06,3.4],[23401,23413]],
   ['Kenya at Vanga',[39.09,-4.51],[39.31,-4.81],[23411,23710]],
   ['Iraq and Kuwait',[46.67,30.19],[48.17,29.06],[23415,23416]],
   ['Iraq and Transjordan',[38.73,33.41],[39.35,32.07],[23415,23417]],
   ['Bir Tawil southern limit',[33.16,22.06],[34.1,21.68],[23401,25911]],
   ['Bir Tawil northern limit',[33.16,22.06],[34.1,21.91],[23400,25911]],
   ['Halaib before 1902',[34,22.04],[36.95,21.94],[23401,25912]],
   ['Halaib from 1902',[34,23.21],[35.7,21.94],[23400,25912]],
   ['Lake Athabasca',[-110.43,58.85],[-110.3,58.77],[1302,-1]],
   ['Great Slave Lake',[-110.36,62.83],[-110.09,62.69],[1302,-1]],
   ['Lake of the Woods',[-94.82,49.68],[-94.61,49.6],[1197,-1]],
   ['Northern Arctic coast',[-76.42,77.91],[-76.28,77.84],[21608,-1]],
   ['Dhanushkodi',[79.382,9.2],[79.44,9.15],[24112,-1]],
   ['Kedu',[109.93,-7.06],[110.46,-7.37],[25343,25345]],
   ['Pacitan Bay',[111.05,-8.17],[111.14,-8.27],[25343,25345]],
   ['Java and the court lands',[111.16,-7.22],[112.45,-7.78],[25345,-1]],
   ['Minorca',[3.78,40.11],[4.35,39.77],[23367,-1]],
   ['Ionian Islands',[19.34,39.91],[20.14,39.31],[23368,-1]],
   ['Kenya on the Somali frontier',[40.94,-.95],[41.8,-1.86],[23411,-1]],
   ['British Somaliland',[43.19,11.55],[43.86,11.26],[23998,-1]],
   ['Northwest frontier',[61.57,26.38],[62.09,25.23],[24786,-1]],
   ['London and Kent at the Thames',[.18,51.5],[.25,51.44],[25501,25502]],
   ['Papua',[143.9,-5.95],[144.3,-6.3],[25416,-1]]
  ])assert(checkSeam(name,nw,se,joins(...pair)).size>0,name+' has matching fill and outline');
  // Check the reverse direction after zoom simplification. If a thin
  // strip disappears, the neighbor must not expose its old internal cut.
  // Only count edges in the tile interior, longer than half a pixel at native zoom.
  for(const [id,z,lng,lat] of [
   [673,7,-82.44862,42.32454],[677,11,-73.5561,45.49088],[726,5,-70.71487,45.50779],
   [734,7,-70.52982,45.66876],[759,6,-70.09827,46.54611],[792,9,-70.40601,45.79688],
   [1197,7,-87.6376,56.10996],[1328,7,-123.6343,48.38396],[1335,4,-128.23105,51.86886],
   [1352,5,-123.83652,49.15028],[1385,8,-129.80458,53.38092],[1551,6,-123.90862,49.49824],
   [1818,6,-124.58462,49.38528],[10230,8,-79.21649,43.24483],[11821,4,-81.67511,45.82497],
   [24007,6,72.89223,18.99721],[24271,8,76.20272,10.05447],[24275,4,76.53488,8.95155],
   [24617,6,98.63937,10.14531],[24841,3,97.99805,17.44761],
  ]){
   const layers=tile(z,coordinate(z,lng,lat)).layers;
   const perimeter=new Set();
   for(let i=0;i<layers.faces.length;i++){
    const f=layers.faces.feature(i);
    if(f.properties.id!==id)continue;
    segments(f,(k,a,b)=>{
     if(Math.min(a.x,b.x)>8192||Math.max(a.x,b.x)<0||Math.min(a.y,b.y)>8192||Math.max(a.y,b.y)<0) return;
     if(Math.hypot(a.x-b.x,a.y-b.y)>8&&!perimeter.delete(k))perimeter.add(k);
    });
   }
   for(let i=0;i<(layers.edges?.length||0);i++){
    const f=layers.edges.feature(i),{l,r}=f.properties;
    if(l!==r&&(l===id||r===id))segments(f,k=>perimeter.delete(k));
   }
   assert.equal(perimeter.size,0,'Missing outline on '+id+' at z'+z+' near '+[lng,lat]);
  }
  // A single old face can include separate islands in different countries.
  // Check the shipped geometry and dated IDs, including the open channels.
  function facesAt(lng,lat,z){
   const p=coordinate(z,lng,lat),layer=tile(z,p)?.layers.faces,hits=[];
   for(let i=0;i<(layer?.length||0);i++){
    const f=layer.feature(i);
    if(inside(f.loadGeometry(),p.px,p.py))hits.push(f.properties);
   }
   return hits;
  }
  function unitAt(lng,lat,year,z){
   const config=metadata.configs[metadata.years[year].config];
   const units=new Set();
   for(const f of facesAt(lng,lat,z)){
    if(f.water||f.neutral)continue;
    const key=config.units[config.face[f.id]]?.key;
    if(key)units.add(key);
   }
   assert(units.size<=1,'Overlapping owners at '+[lng,lat]+' in '+year+' z'+z);
   return units.values().next().value;
  }
  // Both banks cross the earlier frontier here. Assigning the whole gap
  // to one neighbor made long, narrow hooks in the selected outline.
  for(const [x,y,owner] of [
   [-71.50536,45.05008,'canada'],[-70.40703,45.774277,'canada'],
   [-70.205542,46.302328,'atlantic-colonies'],[-71.193552,45.250443,'atlantic-colonies']
  ]){
   assert.equal(unitAt(x,y,1773,12),owner,'Highland crossing in 1773 at '+[x,y]);
   assert.equal(unitAt(x,y,1920,12),'canada','Later survey at '+[x,y]);
  }
  for(const z of [8,10,12]){
   for(const [x,y]of [[-73.093966,46.105175],[-73.012784,46.090761],[-73.568753,45.481196],[-123.011834,49.19237],[-123.035135,49.139007]]){
    assert.equal(unitAt(x,y,1920,z),'canada');
    assert.equal(unitAt(x,y,1931,z),undefined);
   }
   // The early, interrupted and later timelines share the same detailed
   // banks. The Sorel channels must remain open through the islands.
   for(const [lng,lat] of [[-72.926166,46.230744],[-73.042244,46.090281],[-73.115355,46.072204],
    [-72.798126,46.271276],[-73.657385,45.609915],[-73.850793,45.438437]]){
    for(const y of [1763,1770,1778,1865,1920])assert.equal(unitAt(lng,lat,y,z),'canada','Riverbank '+[lng,lat,y,z]);
    for(const y of [1762,1776,1931])assert.equal(unitAt(lng,lat,y,z),undefined,'Riverbank date '+[lng,lat,y,z]);
   }
   assert.equal(unitAt(-74.296988,45.226727,1768,z),undefined);
   assert.equal(unitAt(-74.296988,45.226727,1769,z),'canada');
   assert.equal(unitAt(-71.227176,46.796221,1776,z),'canada');
   for(const [lng,lat] of [[-73.05,46.1],[-73.006,46.09],[-73.037,46.11],[-72.85,46.19]])
    for(const y of [1770,1920])assert.equal(unitAt(lng,lat,y,z),undefined,'St Lawrence channel '+[lng,lat,y,z]);
   // Valleyfield channels use the surveyed shoreline, above clipped neutral land.
   for(const [lng,lat] of [[-74.14,45.296],[-74.12,45.3],[-74.16,45.224],[-74.18,45.205]]){
    const hits=facesAt(lng,lat,z);
    assert(hits.some(f=>f.water&&f.channel),'Missing Valleyfield water '+[lng,lat,z]);
    assert(!hits.some(f=>!f.water),'Land across Valleyfield channel '+[lng,lat,z]);
   }
   assert(!facesAt(-74.12,45.287,z).some(f=>f.water),'Water over Valleyfield land at z'+z);
   // Detached Appalachian, Great Lakes and Illinois post symbols.
   for(const [lng,lat,y] of [
    [-83.31,34.84,1757],[-72.01,44.34,1757],[-81.3,36.9,1757],[-78.95,40.12,1757],
    [-77.51,40.97,1757],[-79.64,39.03,1757],[-75.47,43.18,1762],[-79.82,41.1,1762],
    [-79.54,40.39,1762],[-75.85,44.44,1762],[-76.45,43.4,1740],[-84.72,45.69,1762],
    [-83.2,42.34,1762],[-84.7,46.37,1762],[-78.8,43.08,1762],[-79.91,40.33,1763],
    [-85.28,41.1,1769],[-86.9,40.4,1763],[-89.75,40.84,1770],[-87.73,38.72,1770],
    [-90.46,38.31,1770],[-82.9,42.18,1770],[-79.21,43.12,1770],[-84.32,46.59,1770],
    [-79.78,43.78,1795],[-84.32,46.59,1834],[-77.1,46.31,1820],[-89.36,48.53,1834]
   ])assert.equal(unitAt(lng,lat,y,z),undefined,'Detached post at '+[lng,lat,y,z]);
   for(const [lng,lat,y,key] of [[-77.51,40.97,1763,'atlantic-colonies'],[-79.91,40.33,1769,'atlantic-colonies'],
    [-82.9,42.18,1815,'canada'],[-79.21,43.12,1805,'canada'],[-84.32,46.59,1920,'canada'],
    [-79.78,43.78,1805,'canada'],[-77.1,46.31,1853,'canada'],[-89.36,48.53,1920,'canada']])
    assert.equal(unitAt(lng,lat,y,z),key,'Later land at '+[lng,lat,y,z]);
   // Lake and island shores keep their respective owners across dates.
   for(const [x,y]of [[-110.362477,58.809464],[-106.48499,59.261647],[-110.153022,62.73838],
    [-94.655211,49.634354],[-94.344704,48.708391],[-76.341812,77.881199],[-122.957699,76.354317],[-80.882642,69.998977]]){
    assert.equal(unitAt(x,y,1920,z),'canada','Missing shore at '+[x,y]+' z'+z);
    assert.equal(unitAt(x,y,1931,z),undefined);
   }
   // Do not cover an earlier neighbor or duplicate the detached pieces.
   assert.equal(unitAt(-79.06516,53.8073,1763,z),'canada');
   assert.equal(unitAt(-80.879,70.003,1763,z),'ruperts-land');
   assert.equal(unitAt(-80.882642,69.998977,1763,z),undefined);
   for(const [x,y] of [[-95.083953,72.137524],[-94.344896,48.707972]]){
    assert.equal(facesAt(x,y,z).filter(f=>!f.neutral&&!f.water).length,1);
   }
   assert.equal(unitAt(-94.655211,49.634354,1866,z),'ruperts-land');
   assert.equal(unitAt(-110.362477,58.809464,1866,z),'north-western-territory');
   assert.equal(unitAt(79.419,9.17712,1920,z),'india');
   assert(facesAt(88.969285,21.869235,z).some(f=>f.water),'Sundarbans channel at z'+z);
   // In uncolored years the atlas uses the detailed land at the
   // northern tripoint, including the wedge along the Yunnan edge.
   for(const [x,y] of [[97.367,28.237],[97.411,28.285],[97.881,28.363]]){
    assert(facesAt(x,y,z).some(f=>metadata.baseLand.includes(f.id)),'Dry land under Upper Burma at '+[x,y]+' z'+z);
    assert.equal(unitAt(x,y,1948,z),undefined);
   }
   for(const [x,y] of [[96.336,25.19],[96.904,20.55]])
    assert(facesAt(x,y,z).some(f=>f.water),'Burmese lake at '+[x,y]+' z'+z);
   assert(!facesAt(90.393628,22.772565,z).some(f=>f.neutral),'Meghna river bend at z'+z);
   assert.equal(unitAt(-123.011834,49.19237,1867,z),'british-columbia');
   assert.equal(unitAt(-123.011834,49.19237,1871,z),'canada');
   // The pre-Confederation polygons and the later surveyed frontier
   // share the mesh. Test both sides instead of trusting edge IDs alone.
   for(const [x,north,south] of [[-74.159,44.994,44.990],[-72.6731,45.01822,45.01222],
    [-69.73,46.966,46.959],[-121.75514,48.999,48.995],[-134.04,58.791,58.788]]){
    assert.equal(unitAt(x,north,1924,z),'canada','Canadian side at '+x);
    assert.equal(unitAt(x,south,1924,z),undefined,'US side at '+x);
    assert.equal(unitAt(x,north,1931,z),undefined);
   }
   // The later survey crosses one colonial unit. Recovered land must
   // participate in the 1773 selection without drawing a border through it.
   for(const [x,y] of [[-70.723428,45.510224],[-70.05953,46.420801],[-71.55,45.01273]]){
    assert.equal(unitAt(x,y,1773,z),'atlantic-colonies','Colonial survey gap at '+[x,y]+' z'+z);
    assert.equal(unitAt(x,y,1783,z),undefined);
    if(z===12)assert.equal(unitAt(x,y,1920,z),'canada');
   }
   assert.equal(unitAt(-70.716,45.5076,1773,z),'atlantic-colonies');
   assert.equal(unitAt(-70.716,45.5076,1920,z),undefined);
   assert.equal(unitAt(-70.732,45.51,1773,z),'canada');
   assert.equal(unitAt(-71.635982,45.018243,1773,z),undefined,'Preserve the lake at the Vermont border');
   assert.equal(unitAt(-66.3872,81.5774,1871,z),'arctic-territories');
   assert.equal(unitAt(-66.3872,81.5774,1880,z),'canada');
   // These probes are on the neighboring country's land. No mask
   // from the old coast may turn that land into a strip of open water.
   for(const [x,y] of [
    [24.99203,28.31679],[24.991,20.25962],[50.79951,18.81509],[47.56571,28.80594],
    [47.5665,17.39118],[-60.64192,7.41384],[-59.75724,1.90834],[30.21037,-3.9741],
    [38.07789,32.99721],[101.23693,5.70355],[99.0327,10.9578],[39.81656,3.78634],
    [30.47857,-1.0928],[0.40737,8.78345],[47.24144,32.47283],[-10.44242,8.14544]
   ])assert(!facesAt(x,y,z).some(f=>f.water),'Unexpected water along frontier '+[x,y]+' z'+z);
   for(const [x,y] of [[35.737,32.728],[43.942,37.258]]){
    assert(facesAt(x,y,z).some(f=>f.neutral),'Missing dry land between neighbors '+[x,y]+' z'+z);
   }
   for(const [x,y] of [[91.752,22.306],[34.958,29.535],[-91.50754,62.5062]]){
    assert(!facesAt(x,y,z).some(f=>f.neutral),'Unexpected land in channel '+[x,y]+' z'+z);
   }
   assert.equal(unitAt(-73,46.13,1920,z),undefined);
   assert.equal(unitAt(30.3,-22.32,1920,z),'zimbabwe');
   assert.equal(unitAt(30.3,-22.36,1920,z),'south-africa');
   for(const [lng,lat,year,key] of [
    [-99.3,72.66,1871,'arctic-territories'],[-99.3,72.66,1880,'canada'],
    [-67.0183,67.86639,1879,'arctic-territories'],
    [-60.391,55.725,1924,'newfoundland'],[-56.515,53.658,1924,'newfoundland'],
    [-94.8547,49.35,1866,'ruperts-land'],[-94.8547,49.35,1870,'canada'],
    [-77.9725,55.2,1866,'ruperts-land'],[36.42588,22.41834,1924],
    // The old rectangles and the actual French settlements sit side by side.
    // The earlier rectangular clip extended west past the Danish
    // villages. Distinguish occupation, return and final transfer.
    [79.735,11.11,1825,'india'],[79.823,11.16,1825,'india'],
    [79.854,11.025,1800],[79.854,11.025,1801,'india'],[79.854,11.025,1802],
    [79.83374,11.0232,1807],[79.83374,11.0232,1808,'india'],
    [79.83374,11.0232,1814,'india'],[79.83374,11.0232,1815],
    [79.81268,11.0422,1844],[79.81268,11.0422,1845,'india'],[79.81268,11.0422,1947],
    [79.7797,11.90114,1920,'india'],[79.829,11.935,1920],[79.829,11.935,1810,'india'],
    [79.8518,11.0099,1920,'india'],[79.803,10.917,1920],[79.803,10.917,1810,'india'],
    [75.6302,11.57673,1920,'india'],[75.531,11.728,1920],
    [82.31184,16.80759,1920,'india'],[88.366,22.862,1920],[88.38,22.69,1920,'india'],
    [72.91,19.08,1920,'india'],[80.14,13.55,1920,'india'],[74,15.4,1920],[73.02,20.2,1920],
    [97.52765,16.44559,1920,'burma'],[97.52765,16.44559,1940,'burma'],[97.52765,16.44559,1948],
    [94.26509,16.35207,1920,'burma'],[97.6109,16.319,1920],[97.041,17.24,1920,'burma'],
    [110.34,1.55,1887],[110.34,1.55,1888,'sarawak'],[110.34,1.55,1963],
    [115.01,4.72,1889,'brunei'],[115.01,4.72,1890,'sarawak'],[115.28,4.76,1888,'sarawak'],
    [115.41,4.85,1900,'brunei'],[115.41,4.85,1901,'north-borneo'],[115.41,4.85,1904,'north-borneo'],
    [115.41,4.85,1905,'sarawak'],[115.41,4.85,1963],[115.049,4.807,1983,'brunei'],[115.049,4.807,1984],
    [104.09345,1.51567,1920,'malaya'],[100.19263,5.46779,1947,'malaya'],[102.08774,2.29385,1947,'malaya'],
    [80.62,7.77,1920,'ceylon'],[90.67,22.41,1920],[90.537,22.81,1920,'india'],
    [32.794,-19.05,1920,'zimbabwe'],[32.89,-18.977,1920],[34.732,-12.072,1924,'malawi'],
    [33.176,-14.025,1924],[33.193,-14.012,1924,'zambia'],[33.234,-14.004,1924],
    [35.896,4.701,1924,'sudan'],[35.945,4.7,1924],[35.771,4.564,1924,'kenya'],
    [76.8645,34.89,1924,'india'],[76.8645,34.89,1947],[77.202,35.124,1924],
    [29.879,-6.45,1924],[70.31,23.03,1924],[9.61,3.69,1924],
    [143.4,-6.86,1924,'papua'],[143.4,-5.65,1924],[49.18,11.13,1924],[48.98,10.91,1924,'somaliland'],
    [44.822,12.90,1924,'aden-protectorate'],[45.028,12.778,1924,'aden'],[44.879,12.747,1924,'aden'],
    [44.96,12.82,1924],[45.028,12.778,1964,'aden-protectorate'],[44.94,12.87,1840],
    [8.48,4.703,1924,'nigeria'],[8.584,4.808,1924,'nigeria'],[8.531,4.778,1924],
    [92.262,21.027,1924,'burma'],[92.265,21.027,1924],
    [91.776,22.316,1924,'india'],[37.25,20.79,1924,'sudan'],
    [8.548,4.739,1924,'southern-cameroons'],[13.4,10.47,1924,'northern-cameroons'],
    [43.405,12.654,1856],[43.405,12.654,1857,'aden'],[43.405,12.654,1964,'aden-protectorate'],[43.405,12.654,1967],
    [43.991,12.643,1921,'aden-protectorate'],[43.991,12.643,1924,'aden-protectorate'],
    [34.956,29.552,1924,'palestine'],[34.987,29.539,1924,'transjordan'],[34.958,29.535,1924],
    [56.28,25.272,1924,'trucial-states'],[56.286,25.28,1924],
    [32.993,34.632,1924,'cyprus'],[32.993,34.632,1961,'cyprus-bases'],
    [33.8,34.974,1924,'cyprus'],[33.8,34.974,1961,'cyprus-bases'],
    [-59.977,-51.802,1770,'falklands'],[-58.41,-51.73,1770],[-58.41,-51.73,1910,'falklands'],
    [-65,-69,1907],[-65,-69,1924,'antarctic'],[-7.261,55.066,1910,'ireland'],[-7.261,55.066,1924],
    [-67.771,45.723,1770,'nova-scotia'],[-67.79,45.68,1920,'canada'],[-67.817,45.724,1920],
    [-123.035,48.543,1845,'oregon'],[-123.035,48.543,1847],[-123.51,47.116,1835,'oregon'],
    [-88.026,30.757,1770,'floridas'],[-89.717,30.242,1770,'floridas'],[-89.97,30.047,1770],
    [-84.75,45.49,1770],[-91.50754,62.5062,1924],
    [93.55,18.86,1920,'burma'],[94.326,18.456,1920,'burma'],[94.119,18.84,1920,'burma'],
    [94.3195,18.49,1825],[94.3195,18.49,1826,'burma'],[94.3195,18.49,1948],[93.914,18.626,1920],
    [104.084,1.493,1920,'malaya'],[104.09,1.518,1957],[32.941,-18.386,1920,'zimbabwe'],
    // Enclaves and frontier strips must change on the correct date.
    [88.13997,26.51526,1849],[88.13997,26.51526,1850,'india'],
    [89.99065,26.72013,1864],[89.99065,26.72013,1865,'india'],
    [82.0759,27.84366,1858],[82.0759,27.84366,1859,'india'],
    [62.4395,28.38048,1894,'india'],[62.4395,28.38048,1895],
    [61.814,25.997,1894],[61.814,25.997,1895,'india'],
    [7.66272,13.25492,1913,'nigeria'],[7.66272,13.25492,1914],
    [-3.12673,7.0071,1900,'gold-coast'],[-3.12673,7.0071,1901],
    [43.4084,12.66539,1856],[43.4084,12.66539,1857,'aden'],
    [43.4084,12.66539,1963,'aden-protectorate'],[43.4084,12.66539,1967],
    [48.42485,29.92884,1914],[48.42485,29.92884,1920,'iraq'],[48.42485,29.92884,1932],
    [39.116,32.095,1920],[39.116,32.095,1921,'transjordan'],[48.063,30,1932,'kuwait'],
    [33.694,21.831,1901,'sudan'],[33.694,21.831,1902,'egypt'],[33.694,21.831,1922],
    [35.111,22.302,1901,'egypt'],[35.111,22.302,1902,'sudan'],[35.111,22.302,1955,'sudan'],[35.111,22.302,1956],
    // Riverbanks, islands and detached pieces at the earlier dates.
    [88.269,27.041,1834],[88.269,27.041,1835,'india'],
    [88.13266,26.58449,1849],[88.13266,26.58449,1850,'india'],
    [88.61,27.306,1860],[88.61,27.306,1861,'india'],
    [88.476,27.066,1864],[88.476,27.066,1865,'india'],
    [93.416,23.542,1884,'india'],[93.416,23.542,1885,'india'],
    [93.439,23.542,1884],[93.439,23.542,1885,'burma'],
    [97.32,28.192,1884,'india'],[97.399,28.16,1884],[97.399,28.16,1885,'burma'],
    [97.339,28.23,1920,'india'],[97.369,28.235,1920,'burma'],
    [96.35,28.49,1913],[96.35,28.49,1914,'india'],
    [91.625,27.721,1920],[91.678,27.72,1920,'india'],
    [94.556,28.55,1938,'india'],[94.556,28.55,1939],
    [93.14,22.86,1826,'burma'],[93.19,22.86,1884],[93.19,22.86,1885,'burma'],
    [92.6,21.951,1938,'india'],[92.634,21.96,1938,'burma'],
    [104.084,1.493,1884],[104.084,1.493,1885,'malaya'],
    [103.11,3.62,1887],[103.11,3.62,1888,'malaya'],
    [102.363,2.76,1888],[102.363,2.76,1889,'malaya'],
    [100.41,6.14,1908],[100.41,6.14,1909,'malaya'],
    [0.02,5.67,1874,'gold-coast'],[0.02,5.67,1886,'gold-coast'],
    [0.72289,6.54492,1921],[0.72289,6.54492,1922,'togoland'],
    [-.03072,10.83952,1921],[-.03072,10.83952,1922,'togoland'],
    [-16.586,13.455,1815],[-16.586,13.455,1816,'gambia'],
    [-14.766,13.535,1822],[-14.766,13.535,1823,'gambia'],
    [-16.54,13.49,1825],[-16.54,13.49,1826,'gambia'],
    [-16.665,13.469,1839],[-16.665,13.469,1840,'gambia'],
    [-16.679,13.424,1852],[-16.679,13.424,1853,'gambia'],
    [-16.3865,13.334,1856],[-16.3865,13.334,1857,'gambia'],
    [-16.68141,13.44289,1823],[-16.68141,13.44289,1889,'gambia'],
    [27.6189,-30.50108,1895,'cape'],[27.4556,-30.40411,1895,'cape'],
    [-10.868,7.584,1835,'sierra-leone'],[-10.868,7.584,1896,'sierra-leone'],
    [18.43545,-34.25083,1799,'cape'],[25.57506,-33.91718,1825,'cape'],
    [27.541,-32.86,1834],[27.541,-32.86,1835,'cape'],[27.541,-32.86,1836],
    [27.541,-32.86,1846],[27.541,-32.86,1847,'cape'],
    [28.135,-32.328,1878],[28.135,-32.328,1879,'cape'],
    [28.79,-31.58,1884],[28.79,-31.58,1885,'cape'],
    [29.534,-31.61,1883],[29.534,-31.61,1884,'cape'],
    [29.65,-31.26,1893],[29.65,-31.26,1894,'cape'],
    [31.02,-29.83,1842],[31.02,-29.83,1843,'cape'],[30.36,-29.6,1844,'cape'],
    [30.211,-30.88,1864],[30.211,-30.88,1865,'cape'],
    [31.946,-28.36,1886],[31.946,-28.36,1887,'cape'],
    [32.45,-27.28,1894],[32.45,-27.28,1895,'cape'],
    [31.83465,-24.18737,1899],[31.83465,-24.18737,1900,'cape'],
    [31.02,-29.83,1909,'cape'],[31.02,-29.83,1910,'south-africa'],[31.02,-29.83,1931],
    // Use the same physical coast even across the antimeridian.
    [-176.5,-43.95,1841],[-176.5,-43.95,1842,'new-zealand'],
    [-177.91,-29.26,1886],[-177.91,-29.26,1887,'new-zealand'],
    [169.11,-52.55,1852,'new-zealand'],[169.11,-52.55,1853],[169.11,-52.55,1862],
    [169.11,-52.55,1863,'new-zealand'],[169.11,-52.55,1947],
    [4.045,39.98,1799,'minorca'],[3.278,39.732,1799],
    [23.287,35.873,1863,'ionian-islands'],[23.287,35.873,1864],
    // The modern UK fills short tidal channels. Breydon Water remains open.
    [-.1217,51.5009,1920,'england'],[1.5427,52.1581,1920,'england'],
    [-3.0002,53.9029,1920,'england'],[-3.030278,51.1662935,1920,'england'],
    [-4.4605255,57.4799625,1920,'scotland'],[1.703,52.61,1920],
    // Java, including the Pacitan port and the 1812 territorial transfers.
    [106.83,-6.18,1811,'java'],[105.67,-5.76,1811],[108.09,-6.867,1811,'java'],
    [110.22,-7.47,1811],[110.22,-7.47,1812,'java'],[110.36,-7.8,1812],[110.82,-7.56,1812],
    [111.1,-8.2,1811,'java'],[111.22,-8.16,1811],[111.22,-8.16,1812,'java'],
    [111.883,-7.151,1811],[111.883,-7.151,1812,'java'],[111.522,-7.63,1813],
    [112.16,-8.09,1813],[112.63,-7.98,1814,'java'],[112.433,-7.469,1815,'java'],
    [106.83,-6.18,1816],[51.18,24.545,1924,'qatar']
   ])assert.equal(unitAt(lng,lat,year,z),key,'Historical territory at '+[lng,lat]+' in '+year+' z'+z);
  }
 }
 // Exercise each country hostname and the bounded shipping worker cache.
 const store=createHistoricalTileStore({fetcher:async url=>new Response(fs.readFileSync(folder+new URL(url).pathname.split('/').at(-1))),maxChunks:2,maxBytes:270000});
 for(const [lng,lat]of groups.flatMap(g=>g.points)){const p=coordinate(12,lng,lat);await store.tile('atlas-history://'+country+'/12/'+p.x+'/'+p.y+'?scene='+encodeURIComponent('http://tiles/manifest.bin'));assert(store.snapshot().chunks<=2);assert(store.snapshot().bytes<=270000);}
 store.dispose();assert.equal(store.snapshot().bytes,0);
 reports.push({country,years:Object.keys(metadata.years).length,tiles:index.count,chunks:sizes.length,canonicalLandWater:points,shoreGeneralizations,sweep,sourceHashes:'passed',allTileBounds:'passed',cache:'bounded'});
}
console.log(JSON.stringify(reports,null,2));
