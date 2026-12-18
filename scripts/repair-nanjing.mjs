// Local repair of the Nanjing–Chuzhou junction and the Nanjing district perimeter.
// Run after upstream geometry changes, before packing. No other city is dissolved.
import fs from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import mapshaper from 'mapshaper';
import {readData} from './read-data.mjs';
import {topology} from 'topojson-server';
import {mesh} from 'topojson-client';
import assert from 'node:assert/strict';
const fc=features=>({type:'FeatureCollection',features});
const rings=f=>f.geometry.type==='Polygon'?f.geometry.coordinates:f.geometry.coordinates.flat();
const region=(collection,code)=>collection.features.find(f=>f.properties.adcode===code);
const shared=[[118.387684,32.064503],[118.387802,32.064568],[118.389278,32.077454],[118.396574,32.077598]];
const old=[shared[0],[118.387796,32.064528],shared[3]];
const path=(line,points)=>line.findIndex((_,i)=>points.every((p,j)=>String(line[i+j])===String(p)));
const north=[[118.684374,32.590647],[118.691335,32.590634]];
const spike=[north[0],[118.68385,32.606838],north[1]];
function align(lines,previous,replacement=shared){
 for(const line of lines)for(const reverse of [false,true]){
  const from=reverse?[...previous].reverse():previous,to=reverse?[...replacement].reverse():replacement;
  const i=path(line,from);
  if(i>=0){line.splice(i,from.length,...to);return;}
  if(path(line,to)>=0)return;
 }
 throw Error('Unexpected Nanjing–Chuzhou junction');
}
function alignCity(display){
 const lines=display.boundaries.province.coordinates;
 const duplicate=lines.findIndex(r=>r.length===shared.length&&path(r,shared)===0);
 if(duplicate>=0)lines.splice(duplicate,1);
 align(lines,old);
 align(rings(region(display.provinces,320000)),old);
 align(rings(region(display.subdivisions,320100)),old);
 // The northern break is the opposite case. Keep Luhe's straight segment
 // rather than the narrow northward spike in Lai'an.
 const extra=lines.findIndex(r=>r.length===spike.length&&path(r,spike)===0);
 if(extra>=0)lines.splice(extra,1);
 align(rings(region(display.provinces,340000)),spike,north);
 align(rings(region(display.subdivisions,341100)),spike,north);
}
const command=async(cmd,files)=>JSON.parse((await mapshaper.applyCommands(cmd+' -o result.json format=geojson geojson-type=FeatureCollection',files))['result.json']);
export async function nestNanjing(children,parent){
 // Mapshaper may reverse input rings during import. Keep non-border districts
 // and the parent byte-for-byte intact.
 parent=structuredClone(parent);
 const input=structuredClone(children);
 const clipped=await command('-i districts.json -clip city.json -clean gap-fill-area=0',{'districts.json':input,'city.json':parent});
 const gaps=await command('-i city.json -erase districts.json -explode',{'city.json':parent,'districts.json':clipped});
 if(!gaps.features.length&&!(await command('-i districts.json -erase city.json',{'districts.json':input,'city.json':parent})).features.length)return children;
 // Attach each uncovered piece to the district sharing the longest actual edge.
 // The longitude scale is cos(32°). Point contacts do not qualify.
 const all=fc([...clipped.features,...gaps.features]),top=topology({all}),arcs=top.objects.all.geometries.map(g=>g.arcs.flat(Infinity).map(i=>i<0?~i:i));
 const owner=new Map(),size=clipped.features.length;
 for(let i=0;i<size;i++)for(const a of arcs[i])owner.set(a,i);
 for(let i=size;i<arcs.length;i++){
  const lengths=new Map();
  for(const a of arcs[i]){
   const j=owner.get(a);if(j===undefined)continue;
   const path=top.arcs[a];let length=0;
   for(let k=1;k<path.length;k++)length+=Math.hypot((path[k][0]-path[k-1][0])*.85,path[k][1]-path[k-1][1]);
   lengths.set(j,(lengths.get(j)||0)+length);
  }
  const j=[...lengths].sort((a,b)=>b[1]-a[1])[0]?.[0];
  assert(j!==undefined,'unattached gap '+i);
  all.features[i].properties={...clipped.features[j].properties};
 }
 const joined=await command('-i all.json -dissolve2 adcode gap-fill-area=0',{'all.json':all});
 assert.equal(joined.features.length,11);
 for(const f of children.features){
  if([320111,320113,320115,320116,320117,320118].includes(f.properties.adcode))
   f.geometry=region(joined,f.properties.adcode).geometry;
 }
 return children;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const display=readData('display-boundaries.json');
 alignCity(display);
 const parent=region(display.subdivisions,320100);
 for(const file of ['city-districts','china-counties']){
  const filename='dist/data/'+file+'.bin',data=JSON.parse(gunzipSync(fs.readFileSync(filename)));
  if(file==='china-counties'){
   // Make the neighboring county fills follow the retained province segments.
   align(rings(region(data.regions,341122)),[north[0],[118.684365,32.590927],[118.68385,32.606837],[118.686828,32.600391],spike[1],[118.691286,32.59074],north[1]],north);
   align(rings(region(data.regions,341124)),[shared[0],shared[1],[118.387841,32.064912],shared[2],[118.389559,32.07746],[118.396573,32.077598],shared[3]]);
  }
  const inCity=f=>f.properties.parentCity===320100;
  const districts=await nestNanjing(fc(data.regions.features.filter(inCity)),parent);
  const top=topology({districts});
  data.boundaries.features.find(inCity).geometry=mesh(top,top.objects.districts,(a,b)=>a!==b);
  fs.writeFileSync(filename,gzipSync(JSON.stringify(data),{level:9}));
 }
 const json=Buffer.from(JSON.stringify(display)),zip=gzipSync(json,{level:9}),parts=[];
 for(let i=0;i<zip.length;i+=4*1024*1024){
  const name='display-boundaries.'+String(parts.length).padStart(2,'0')+'.bin';
  parts.push(name);
  fs.writeFileSync('dist/data/'+name,zip.subarray(i,i+4*1024*1024));
 }
 fs.writeFileSync('dist/data/display-boundaries.parts.json',JSON.stringify({compression:'gzip',parts,compressedBytes:zip.length,uncompressedBytes:json.length,sha256:createHash('sha256').update(json).digest('hex')},null,2));
}
