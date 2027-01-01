import assert from 'node:assert/strict';
import {topology} from 'topojson-server';
import {merge} from 'topojson-client';
import {polygons,lineIndex} from './geo-index.mjs';

const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const coord=f=>f.geometry.coordinates;
const segment=(a,b)=>a+'/'+b;

// The protectorate belongs to the inland chronology. Its southern neighbours
// live in the separate physical-coast package, including inland "water" left
// from clipping the older, coarser colonial outlines to modern South Africa.
export function alignBechuanaland(retained,coast,regions){
 const mesh=topology({regions});
 const [polygon]=merge(mesh,mesh.objects.regions.geometries).coordinates;
 const ring=polygon[0],id=23636;
 const index=p=>{const at=ring.findIndex(v=>same(v,p));assert(at>=0);return at;};
 const east=index([29.286159,-22.186011]),north=index([25.25366350339536,-17.795474458549904]);
 const oldWest=[19.998868,-24.765859],west=index([19.99887552545011,-24.831020135849784]);
 const southern=[...ring.slice(west,-1),...ring.slice(0,east+1)];
 const eastern=ring.slice(east,north+1),outer=ring.slice(north,west+1);
 const face=i=>retained.faces.features[i].geometry.coordinates[0];
 const arc=i=>retained.arcs.features.find(f=>f.properties.a===i);
 assert.equal(arc(41528).properties.l,id);
 const old=coord(arc(41528)),zimbabwe=face(23647),zambia=face(23709);
 assert.deepEqual(zimbabwe.slice(2,2+old.length),old.slice().reverse());
 const joint=ring[north];
 const at=zambia.findIndex(p=>same(p,old[0]));assert(at>0);
 zambia[at]=joint;
 for(const a of [41545,41618])coord(arc(a))[0]=joint;
 zimbabwe.splice(2,old.length,...eastern);
 arc(41528).geometry.coordinates=eastern.slice().reverse();
 arc(41527).geometry.coordinates=outer.slice().reverse();

 const arcs=coast.arcs.features,extra=[],land=coast.faces.features;
 const boundary=arcs.filter(f=>f.properties.r===-1);
 // Split only the two end arcs at the tripoints. Other edges retain their IDs.
 function split(p,first){
  const f=boundary.find(f=>coord(f).some(q=>same(p,q)));
  const line=coord(f),i=line.findIndex(q=>same(p,q));assert(i>0&&i<line.length-1);
  const head=line.slice(0,i+1),tail=line.slice(i);
  f.geometry.coordinates=first?head:tail;
  extra.push({...f,properties:{...f.properties},geometry:{type:'LineString',coordinates:first?tail:head}});
  return f;
 }
 const start=split(oldWest,true),end=split(ring[east],false);
 const chain=[start];
 while(chain.at(-1)!==end){
  const p=coord(chain.at(-1))[0];
  const next=boundary.filter(f=>same(coord(f).at(-1),p)&&!same(coord(f)[0],p));
  assert.equal(next.length,1);assert(!chain.includes(next[0]));chain.push(next[0]);
 }
 // A one-centimetre fragment occurs in both the interior and outer
 // stroke sets. Only the 23549 ring actually contains that fragment.
 const tiny=chain.find(f=>same(coord(f)[0],[27.1589364,-23.5341116])&&same(coord(f).at(-1),[27.1589364,-23.5341115]));
 const duplicate=arcs.find(f=>f.properties.r===23583&&coord(f).length===2&&same(coord(f)[0],coord(tiny)[0])&&same(coord(f)[1],coord(tiny).at(-1)));
 duplicate.geometry=null;tiny.properties.l=23549;
 const original=chain.map(coord),distance=lineIndex(original);
 const frontier=new Set(original.flat().map(p=>p.join()));
 // Degenerate rings around the old clipping intersections are not lakes.
 const loops=new Set(boundary.filter(f=>same(coord(f)[0],coord(f).at(-1))&&(frontier.has(coord(f)[0].join())||coord(f).some(p=>distance(p)<10))));
 const holes=new Set([...loops].flatMap(f=>coord(f).slice(1).map((q,i)=>segment(coord(f)[i],q))));
 for(const f of coast.water.features){
  assert.equal(f.geometry.type,'MultiPolygon');
  f.geometry.coordinates=f.geometry.coordinates.filter(p=>!p[0].some(q=>distance(q)<10));
  // The adjoining Namibia mask ends at the former three-way junction.
  // Move only its northern tip clear of the new corner.
  for(const [r] of f.geometry.coordinates){
   const i=r.findIndex(p=>same(p,[19.9988695,-24.7787711]));
   if(i>=0)r.splice(i,4,southern[0],[19.981757,southern[0][1]]);
  }
 }
 // Project dated administrative junctions onto the same modern path. Insert
 // vertices at the projection, so neither side has to approximate a bend.
 const joins=[{i:0,t:0,p:southern[0]}];
 for(const f of chain.slice(1)){
  const [x,y]=coord(f).at(-1);let best=Infinity,join;
  for(let i=0;i<southern.length-1;i++){
   const [u,v]=southern[i],dx=southern[i+1][0]-u,dy=southern[i+1][1]-v;
   const t=Math.min(1,Math.max(0,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy||1)));
   const p=t===0?southern[i]:t===1?southern[i+1]:[u+t*dx,v+t*dy];
   const error=(p[0]-x)**2+(p[1]-y)**2;
   if(error<best){best=error;join={i,t,p};}
  }
  assert(best<.0001);
  joins.push(join);
 }
 joins.push({i:southern.length-1,t:0,p:southern.at(-1)});
 const moves=new Map(),segments=new Map(),border=[];
 for(const [i,f] of chain.entries()){
  const a=joins[i],b=joins[i+1],line=coord(f);
  assert(a.i+a.t<b.i+b.t,'Junction order '+i);
  const path=[a.p,...southern.slice(Math.floor(a.i+a.t)+1,Math.ceil(b.i+b.t)),b.p];
  border.push(...path.slice(0,-1));
  const shared=path.reverse();
  moves.set(line[0].join(),shared[0]);moves.set(line.at(-1).join(),shared.at(-1));
  for(let j=1;j<line.length;j++){
   segments.set(segment(line[j-1],line[j]),j===1?shared.slice(0,-1):[]);
   segments.set(segment(line[j],line[j-1]),j===line.length-1?shared.slice(1).reverse():[]);
  }
  f.geometry.coordinates=shared;Object.assign(f.properties,{r:id,coast:false});
 }
 border.push(ring[east]);
 const move=p=>moves.get(p.join())||p;
 for(const f of [...arcs,...extra])if(f.geometry&&!chain.includes(f)){
  if(loops.has(f)){f.geometry=null;continue;}
  f.geometry.coordinates=coord(f).map(move);
 }
 for(const f of land){
  if(f===land[0]){
   const neutral=polygons(f.geometry).find(([r])=>r.some(p=>same(p,oldWest)))[0];
   const i=neutral.findIndex(p=>same(p,ring[east])),j=neutral.findIndex(p=>same(p,oldWest));
   assert(j>i&&i>=0);neutral.splice(i,j-i+1,...border.slice().reverse());continue;
  }
  if(![23519,23549,23583].includes(f.properties.f))continue;
  f.geometry.coordinates=polygons(f.geometry).flatMap(poly=>{
   const rings=poly.map(r=>{
    const points=[];
    for(let i=1;i<r.length;i++){
     const key=segment(r[i-1],r[i]);
     if(holes.has(key)||holes.has(segment(r[i],r[i-1])))return [];
     points.push(...(segments.get(key)??[move(r[i-1])]));
    }
    if(points.length<3)return [];
    return [...points,points[0]];
   });
   return rings[0].length?[rings.filter(r=>r.length)]:[];
  });
 }
 retained.faces.features[id].geometry.coordinates=[[...border,...eastern.slice(1),...outer.slice(1)]];
 const sides=new Set();
 for(const f of land)if(f.properties.f>=0)for(const poly of polygons(f.geometry))for(const r of poly)
  for(let i=1;i<r.length;i++)sides.add(f.properties.f+':'+segment(r[i-1],r[i]));
 for(const f of chain)for(let i=1;i<coord(f).length;i++){
  const p=coord(f)[i-1],q=coord(f)[i],prefix=f.properties.l+':';
  assert(sides.has(prefix+segment(p,q))||sides.has(prefix+segment(q,p)),'Missing southern edge '+p);
 }
 return {extra,repairs:[border,eastern,outer,original.flat()]};
}
