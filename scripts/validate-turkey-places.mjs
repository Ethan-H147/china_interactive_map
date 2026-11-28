import assert from 'node:assert/strict';
import {load,landIndex,polygons} from './geo-index.mjs';
import {settlementDotZooms,settlementDotVisible,visibleSettlements} from '../dist/settlement-layer.mjs';
import {createPlaceSearch} from '../dist/place-search.mjs';

const base='dist/data/europe/turkey/';
const data=load(base+'settlements.bin');
assert.deepEqual(data,load(base+'settlements.json'));
const audit=load('scripts/statistics-sources/europe/turkey-settlement-audit.json.gz');
const catalogue=load(base+'catalogue.bin'),units=new Map(catalogue.records.map(r=>[r.id,r]));
const inside=new Map();
for(const chunk of Object.values(catalogue.chunks).filter(c=>c.level===3)){
 for(const f of load(base+chunk.file).regions.features)inside.set(f.properties.id,landIndex(polygons(f.geometry).flat()));
}
const id=key=>key.startsWith('node/')?'TR-S-'+key.slice(5):'TR-S-'+key.replace('/','-');
const points=new Map(data.records.map(r=>[r.id,r]));
assert.equal(points.size,data.records.length);
assert.equal(points.size,Object.keys(audit.records).length);
const coords=new Set(),provinces=new Set();
const zooms=settlementDotZooms(data.records),world={getWest:()=>-180,getEast:()=>180,getSouth:()=>-90,getNorth:()=>90};
for(const [source,[name,,center,parentId]] of Object.entries(audit.records)){
 const point=points.get(id(source));assert.ok(point,source);
 assert.equal(point.parentId,audit.registryDistricts[source]||parentId);assert.equal(units.get(point.parentId)?.parent,point.provinceId);
 assert.deepEqual(point.center,center);assert(inside.get(parentId)(center),source+' lies in its district');
 assert(point.en===name||point.aliases.includes(name),source+' keeps its source name');
 assert(!coords.has(center.join()),'Coincident '+source);coords.add(center.join());provinces.add(point.provinceId);
 const z=data.dotzooms[point.id];assert.equal(z,zooms.get(point.id));assert(z<=20,'Reachable dot '+source);
 for(const zoom of [z-.25,z-.125,z]){
  assert.equal(visibleSettlements([{...point,dotzoom:z}],zoom,world,null,true).length>0,settlementDotVisible({properties:{id:point.id,dotzoom:z}},zoom));
 }
}
assert.equal(provinces.size,81);
for(const [a,b] of Object.entries(audit.matches)){assert(!points.has(id(a)));assert.equal(data.selectionAliases[id(a)],id(b));assert(points.has(id(b)));}
for(const source of Object.keys(audit.excluded))assert(!points.has(id(source)),source+' exclusion');
for(const v of Object.values(audit.registry))assert(points.has(id(v)));
assert.equal(new Set(Object.values(audit.registry)).size,Object.keys(audit.registry).length);
assert.equal(Object.keys(audit.unlocated).length,0,'Every 2025 directory entry resolves');
assert.equal(Object.keys(audit.registry).filter(k=>k.startsWith('village/')).length,18183);
assert.equal(Object.keys(audit.registry).filter(k=>k.startsWith('town/')).length,404);
const ormanli=['town/3928','village/34687'].map(k=>points.get(id(audit.registry[k])));
assert.deepEqual(ormanli.map(r=>[r.en,r.kind]),[['Ormanlı','Town'],['Ormanlı','Village']]);
assert.notEqual(ormanli[0].id,ormanli[1].id);
for(const p of load('scripts/statistics-sources/europe/turkey-places-osm.json').places){
 const k='node/'+p.osm;
 assert(points.has(id(k))||audit.matches[k]||audit.excluded[k],p.name+' original source identity');
 if(p.place==='city')assert(points.has(id(k)),p.name+' legacy city link');
}
const find=(name,province)=>data.records.filter(r=>r.en===name&&r.provinceId===province);
assert.equal(find('Pamukkale','TR-P-20').length,1);
assert.equal(find('Göreme','TR-P-50')[0].kindLocal,'Belde');
assert.equal(find('Şirince','TR-P-35')[0].kind,'Village');
assert(data.records.filter(r=>r.en==='Harran').length>=2,'Separate namesakes');
const search=createPlaceSearch(data.records);
assert(search('Sirince').some(r=>r.en==='Şirince'));
assert(search('Goreme').some(r=>r.en==='Göreme'));
console.log('Checked '+points.size+' distinct reachable settlement dots in all 81 provinces, both delivery files, original city links, district membership, source aliases and label zooms.');
