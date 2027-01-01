import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {load,polygons,lineIndex} from './geo-index.mjs';
import {readData} from './read-data.mjs';
import {encodeGeo} from '../dist/geo-pack.mjs';

const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const root='dist/data/';
const junction=[87.295352,49.111525],west=[87.235438,49.113589],north=[87.296459,49.137564];
function stretch(country,id,start,end){
 const feature=load(root+country+'/first.bin').regions.features.find(f=>f.properties.id===id);
 const ring=polygons(feature.geometry).flat().find(r=>r.some(p=>same(p,start)));
 const i=ring.findIndex(p=>same(p,start)),j=ring.findIndex(p=>same(p,end));
 assert(i>=0&&j>i&&j-i<30,'Unexpected Altai border path');
 return ring.slice(i,j+1);
}

// Three separately packaged strokes stop at different vertices of the fills.
// Continue the two overview strokes to meet the existing western China–Russia line.
export function preserveAltaiJunction(){
 const east=load(root+'russia/international.bin').features.find(f=>f.properties.pair==='CHN-RUS-WEST').geometry.coordinates[0];
 const south=stretch('europe/kazakhstan','KZ-63',west,junction);
 const russian=stretch('russia','RU-AL',north,east);
 const split=russian.findIndex(p=>same(p,junction));assert(split>0);
 const china=[...south,...russian.slice(split+1)],russia=russian.slice(0,split+1);
 const xinjiang=readData('display-boundaries.json').provinces.features.find(f=>f.properties.adcode===650000);
 const distance=lineIndex(polygons(xinjiang.geometry).flat());
 assert(china.every(p=>distance(p)<0.1),'Chinese border has moved');
 const kazakh=stretch('europe/kazakhstan','KZ-63',junction,north);
 assert(kazakh.every(p=>lineIndex([russia])(p)<0.1),'Kazakh border has moved');

 const name='atlas-frontiers.bin',data=load(root+name);
 // Inland, the two sides agree exactly. At the lake and Caspian delta
 // stop at the last shared vertex on land, preserving the water cutouts.
 const frontier=load(root+'northern-frontiers.json').frontiers.find(f=>f.pair==='RUS-KAZ').canonical;
 const russianEdge=lineIndex([frontier]);
 function shared(id,from,to){
  const path=stretch('europe/kazakhstan',id,to,from).reverse();
  assert(path.every(p=>russianEdge(p)<0.1));
  return path;
 }
 const inland=shared('KZ-59',[69.636937,55.381075],[69.673855,55.479563]);
 const lakeNorth=shared('KZ-15',[61.507004146621654,51.020930526802985],[61.512195,51.036198]);
 const lakeSouth=shared('KZ-15',[61.486095,50.959432],[61.497489262033376,50.99294510035457]);
 const delta=shared('KZ-23',[49.22655065810053,46.33244622092038],[49.19129,46.369951]);
 for(const [owner,path,head]of [
  ['china',china,true],['russia',russia,false],['russia',inland,false],
  ['russia',lakeNorth.reverse(),true],['russia',lakeSouth,false],['russia',delta.reverse(),true]
 ]){
  const lines=data.features.filter(f=>f.properties.countries===owner).map(f=>f.geometry.coordinates);
  const tip=line=>head?line[0]:line.at(-1);
  if(lines.some(line=>same(tip(line),path.at(-1))))continue;
  const line=lines.find(line=>same(tip(line),path[0]));
  assert(line,'Missing '+owner+' frontier at the Altai junction');
  if(head)line.unshift(...path.slice(1).reverse());
  else line.push(...path.slice(1));
 }
 const json=JSON.stringify(data),source=createHash('sha256').update(json).digest('hex');
 fs.writeFileSync(root+name,gzipSync(json,{level:9}));
 fs.writeFileSync(root+'compact/'+name,gzipSync(encodeGeo(data,{source}),{level:9}));
}
