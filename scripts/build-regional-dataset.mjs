import {applyEuropeanPlaceNames} from './europe-place-name-forms.mjs';
import {smoothCubaCoast} from './smooth-cuba-coast.mjs';
import {applyPopulationExpansion} from './population-expansion.mjs';
import {repairHidalgoTlaxcala} from './repair-hidalgo-tlaxcala.mjs';
import {repairSudanNorthernBorder} from './repair-sudan-northern-border.mjs';
import {applyIrishDistrictPopulation} from './us-ireland-statistics.mjs';
import {geographicAreaKm2} from './geographic-area.mjs';
import fs from 'node:fs';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {gzipSync} from 'node:zlib';import {polygons} from './geo-index.mjs';import {lineData,visibleSegments} from '../dist/adaptive-lines.mjs';import {countryContext} from './country-context.mjs';
const require=createRequire(import.meta.url),mapshaper=require('mapshaper'),{topology}=require('topojson-server'),{mesh}=require('topojson-client');
export const fc=features=>({type:'FeatureCollection',features});
export async function command(data,commands,{precision=.000001}={}){const files=Object.fromEntries(Object.entries(data.type?{'in.json':data}:data).map(([k,v])=>[k,typeof v==='string'?v:JSON.stringify(v)]));const first=Object.keys(files)[0];const output=await mapshaper.applyCommands('-i '+first+' '+commands+' -o out.json format=geojson'+(precision===null?'':' precision='+precision),files),r=JSON.parse(output['out.json']);return r.type==='FeatureCollection'?r:r.type==='Feature'?fc([r]):fc((r.type==='GeometryCollection'?r.geometries:[r]).map(geometry=>({type:'Feature',properties:{},geometry})));}
export function geographicBounds(g){const b=[Infinity,Infinity,-Infinity,-Infinity];for(const polygon of polygons(g))for(const ring of polygon)for(const [x,y]of ring){b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);}return [[b[0],b[1]],[b[2],b[3]]];}
export function sharedBorders(regions){const t=topology({regions}),owners=new Map(),groups=new Map();for(const f of t.objects.regions.geometries)for(const a of new Set(f.arcs.flat(Infinity).map(a=>a<0?~a:a))){if(!owners.has(a))owners.set(a,new Set());owners.get(a).add(f.properties.id);}for(const [a,ids]of owners){if(ids.size<2)continue;const list=[...ids].sort(),key=list.join('|');if(!groups.has(key))groups.set(key,{owners:list,arcs:[]});groups.get(key).arcs.push([a]);}return visibleSegments(fc([...groups.values()].map(({owners,arcs})=>({type:'Feature',properties:{owners},geometry:mesh(t,{type:'MultiLineString',arcs})}))));}
// All new regional datasets use the existing runtime schema and ownership mesh.
// Exact source resolution stays in the geometry; zoom simplification happens in workers.
export async function buildRegionalDataset({country,units,byLevel,sources,coverage,statisticsSources={},statistics={},year,retrieved='2026-10-17',levels,areaLabel}){
 const dir='dist/data/europe/'+country,write=(file,value)=>{fs.mkdirSync(dir+'/'+file.slice(0,file.lastIndexOf('/')+1),{recursive:true});const bytes=gzipSync(JSON.stringify(value),{level:9});fs.writeFileSync(dir+'/'+file,bytes);return bytes.length;},records=[],chunks={},counts={},whole={};
 for(const [levelString,regions]of Object.entries(byLevel)){const level=+levelString;assert.equal(new Set(regions.features.map(f=>f.properties.id)).size,regions.features.length);counts[level]=regions.features.length;const points=await command(regions,'-points inner');
  for(let i=0;i<regions.features.length;i++){const f=regions.features[i],u=units.get(f.properties.id);assert(u&&u.level===level,'Exact unit identity '+f.properties.id);records.push({...u,center:points.features[i].geometry.coordinates,bounds:geographicBounds(f.geometry),areaKm2:u.reportedArea??geographicAreaKm2(f.geometry)});}
  whole[level]={regions,boundaries:sharedBorders(regions)};
  if(country==='mexico'&&level===1)whole[level].boundaries=repairHidalgoTlaxcala(regions,whole[level].boundaries);
  if(country==='sudan'&&level===1)whole[level].boundaries=repairSudanNorthernBorder(regions,whole[level].boundaries);
 }
 const first=new Map(records.filter(r=>r.level===1).map(r=>[r.id,r])),context=await buildContext(country,byLevel,records);
 // Smooth the detailed display layers after deriving source statistics and the small-scale context.
 if(country==='cuba')smoothCubaCoast(byLevel[1],byLevel[2]);
 write('context.bin',context);write('international.bin',lineData(fc([])));write('first.bin',whole[1]);
 for(const level of [2,3])if(whole[level])for(const r of records.filter(r=>r.level===level-1)){const ids=new Set(records.filter(c=>c.level===level&&(c.parents||[c.parent]).includes(r.id)).map(c=>c.id));if(!ids.size)continue;const regions=fc(whole[level].regions.features.filter(f=>ids.has(f.properties.id))),boundaries=sharedBorders(regions),file=(level===2?'second/':'third/')+r.id+'.bin',data={regions,boundaries};chunks[r.id]={file,count:ids.size,level,bytes:write(file,data),decodedBytes:Buffer.byteLength(JSON.stringify(data))};}
 // Avoid embedding build-only population/area inputs in the public search catalogue.
 for(const r of records){delete r.reportedArea;delete r.population;}
 if(country==='estonia'||country==='slovenia')applyEuropeanPlaceNames(country,records);
 write('catalogue.bin',{rendering:{fillTolerance:.25},records,chunks,counts,levels:levels||Object.keys(byLevel).map((_,i)=>i?'Local government':'Region or territory')});
 const stats={};for(const r of records){const u=units.get(r.id);stats[country+':'+r.id]={name:r.en,level:r.level,parent:r.parent,area:{value:r.areaKm2,unit:'km²',year:u.areaYear||year,source:'boundaryArea',method:u.reportedArea?'reported':'mapped',label:areaLabel||(u.reportedArea?'Land area':'Mapped land area')},...(u.population?{population:u.population}:{}),...(u.note?{note:u.note}:{}),...(statistics[r.id]||{})};}
 const output={version:1,country,retrieved,sources:{boundaryArea:{title:'Official boundary land area, or area calculated from the retained land geometry',url:'data/europe/'+country+'/sources.json'},...statisticsSources},regions:stats};applyPopulationExpansion(country,output);if(country==='ireland')applyIrishDistrictPopulation(output,records);fs.writeFileSync(dir+'/statistics.json',JSON.stringify(output));
 fs.writeFileSync(dir+'/sources.json',JSON.stringify({retrieved,coverage,counts,processing:'Full available source resolution retained, cleaned together and rounded to six decimal places. Shared internal edges stored once; unselected coasts have no stroke. Deeper geometry loads only for the selected region. All views use the shared regional renderer, selected-outline index, adaptive detail, lifecycle and three-country cache. Territorial waters are excluded from land fills. Territory context features carry their own destination bounds.',sources},null,2)+'\n');console.log('Built',country,counts,'chunks',Object.keys(chunks).length);return {records,counts};
}

export async function buildContext(country,byLevel,records){
 const first=new Map(records.filter(r=>r.level===1).map(r=>[r.id,r])),context=await countryContext(country,byLevel[1],first,command);
 context.features=context.features.filter(f=>!first.get(f.properties.region)?.focusChildrenOnEntry);
 const focusChildren=records.filter(r=>r.level>1&&r.focusOnEntry);if(focusChildren.length){const ids=new Set(focusChildren.map(r=>r.id)),shapes=fc(Object.values(byLevel).flatMap(d=>d.features).filter(f=>ids.has(f.properties.id))),home=context.features.find(f=>!f.properties.region);const erased=await command({'home.json':fc([home]),'islands.json':shapes},'-erase islands.json');context.features=context.features.filter(f=>f!==home);context.features.unshift(...erased.features.map(f=>({...f,properties:{country}})));for(const f of shapes.features){const r=records.find(r=>r.id===f.properties.id);context.features.push({...f,properties:{country,region:r.id,bounds:r.bounds.flat()}});}}
 // Geographic entry clusters keep remote islands focused without inventing new
 // administrative units. Each cluster restores its real parent page.
 context.features=context.features.flatMap(f=>{const r=records.find(r=>r.id===f.properties.region);if(!r?.focusPartsOnEntry)return[f];const parts=polygons(f.geometry).map(coordinates=>({coordinates,bounds:geographicBounds({type:'Polygon',coordinates})})),parent=parts.map((_,i)=>i),find=i=>parent[i]===i?i:parent[i]=find(parent[i]);for(let i=0;i<parts.length;i++)for(let j=0;j<i;j++){const a=parts[i].bounds,b=parts[j].bounds,dx=Math.max(0,a[0][0]-b[1][0],b[0][0]-a[1][0]),dy=Math.max(0,a[0][1]-b[1][1],b[0][1]-a[1][1]);if(Math.hypot(dx,dy)<.12)parent[find(i)]=find(j);}const groups=new Map();for(let i=0;i<parts.length;i++){const id=find(i);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(parts[i].coordinates);}return[...groups.values()].map(coordinates=>{const geometry={type:'MultiPolygon',coordinates};return{type:'Feature',properties:{...f.properties,bounds:geographicBounds(geometry).flat()},geometry};});});
 // Vietnam history and modern previews share the full coastline; workers handle zoom detail.
 return command(context,country==='vietnam'?'-clean gap-width=0':'-simplify dp interval=.002 planar keep-shapes');
}
