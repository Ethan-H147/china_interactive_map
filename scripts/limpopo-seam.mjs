import assert from 'node:assert/strict';
import {lineIndex,polygons} from './geo-index.mjs';

const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];

// Southern Rhodesia is in the inland mesh. Follow the physical South African
// arcs from Mozambique to the junction already shared with Bechuanaland.
export function alignLimpopo(retained,coast,extra){
 const id=23647,west=[29.286159,-22.186011],east=[31.2860324,-22.4026321];
 const old=[31.288922,-22.39734];
 const boundary=new Map();
 for(const f of [...coast.arcs.features,...extra]){
  if(!f.geometry||f.properties.r>=0)continue;
  const line=f.geometry.coordinates;
  if(!same(line[0],line.at(-1)))boundary.set(String(line[0]),f);
 }
 const chain=[],border=[east];
 while(!same(border.at(-1),west)){
  const arc=boundary.get(String(border.at(-1)));
  assert(arc&&!chain.includes(arc),'Limpopo chain must reach Botswana');
  chain.push(arc);
  border.push(...arc.geometry.coordinates.slice(1));
 }
 // The old two-country junction doubled back over the first river segment.
 const tip=chain[0],line=tip.geometry.coordinates;
 assert.equal(tip.properties.l,23470);
 assert(same(line[1],old)&&Math.abs(line[2][1]-east[1])<1e-6);
 const southern=coast.faces.features.find(f=>f.properties.f===tip.properties.l);
 const ring=polygons(southern.geometry).flat().find(r=>r.some(p=>same(p,old)));
 const at=ring.findIndex(p=>same(p,old));
 assert(same(ring[at-1],east)&&same(ring[at+1],line[2]));
 ring.splice(at,2);line.splice(1,2);border.splice(1,2);
 const arc=retained.arcs.features.find(f=>f.properties.a===41546);
 assert(same(arc.geometry.coordinates.at(-1),old));
 arc.geometry.coordinates[arc.geometry.coordinates.length-1]=east;
 const northern=retained.faces.features[id].geometry.coordinates[0];
 const i=northern.findIndex(p=>same(p,old)),j=northern.findIndex(p=>same(p,west));
 assert(i>j&&j>=0);
 const previous=[...northern.slice(i,-1),...northern.slice(0,j+1)];
 retained.faces.features[id].geometry.coordinates[0]=[...border,...northern.slice(j+1,i),east];
 for(const f of chain)Object.assign(f.properties,{r:id,coast:false});
 // Only erase the inland water slivers created by the old clipping edge.
 const near=lineIndex([previous,border]);
 for(const f of coast.water.features){
  assert.equal(f.geometry.type,'MultiPolygon');
  f.geometry.coordinates=f.geometry.coordinates.filter(([r])=>!r.some(p=>near(p)<1));
 }
 return [previous,border];
}
