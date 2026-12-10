import fs from 'node:fs';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {load} from './geo-index.mjs';
import {command,fc,geographicBounds,sharedBorders} from './build-regional-dataset.mjs';
import {geographicAreaKm2} from './geographic-area.mjs';

const sourceFile='scripts/boundary-sources/world-completion/israel-local-authorities.bin';
const source={title:'Ministry of Interior · Nationwide local authority jurisdictions, October 2025',url:'https://www.arcgis.com/home/item.html?id=4d97c52bb29f4c51990ab5b7ac44a0c5'};
const base='dist/data/europe/israel/';
const kinds={'עירייה':'City','מועצה מקומית':'Local council','מועצה אזורית':'Regional council','מועצה מקומית תעשייתית':'Industrial local council'};
const pack=data=>gzipSync(JSON.stringify(data),{level:9});

// To refresh the retained source, pass the ministry ZIP to this script.
async function importSource(zip){
 const require=createRequire(import.meta.url),mapshaper=require('mapshaper');
 const bytes=fs.readFileSync(zip),digest=createHash('sha256').update(bytes).digest('hex');
 const entries=require('fflate').unzipSync(bytes);
 const files=Object.fromEntries(Object.entries(entries).filter(([name])=>/\/muni_il\.(shp|dbf|prj|shx|cpg)$/.test(name)).map(([name,data])=>[name.split('/').pop(),Buffer.from(data)]));
 const result=await mapshaper.applyCommands('-i muni_il.shp encoding=utf8 -clean gap-fill-area=0 -dissolve2 CR_PNIM copy-fields=Muni_Heb,Muni_Eng,Sug_Muni -simplify dp interval=15 planar keep-shapes -proj wgs84 -o out.json format=geojson precision=0.000001',files);
 const data=JSON.parse(result['out.json']);
 assert(data.features.length>230);
 fs.writeFileSync(sourceFile,pack({digest,data}));
}

export async function buildIsraelAuthorities(){
 const {data,digest}=load(sourceFile);
 const catalogue=load(base+'catalogue.bin'),stats=load(base+'statistics.json'),info=load(base+'sources.json');
 const parents=Object.values(catalogue.chunks).filter(c=>c.level===2).flatMap(c=>load(base+c.file).regions.features.map(f=>({...f,properties:{parent:f.properties.id}})));
 const national=await command(fc(parents),'-dissolve2');
 // The existing atlas excludes the Golan subdistrict, whose source edge slightly overlaps the mask.
 const features=data.features.filter(f=>String(f.properties.CR_PNIM)!=='5571').map(f=>{
  const {CR_PNIM:code,Muni_Eng:english,Muni_Heb:hebrew,Sug_Muni:type}=f.properties;
  assert(code&&english&&hebrew&&(kinds[type]||type==='ללא שיפוט'),'Unknown municipal record '+code);
  return {...f,properties:{id:'IL-LA-'+code,english,hebrew,type}};
 });
 const visible=await command({'authorities.json':fc(features),'mask.json':national,'parents.json':fc(parents)},'-clip mask.json -clean gap-fill-area=0 -join parents.json fields=parent largest-overlap');
 const mapped=visible.features.filter(f=>kinds[f.properties.type]);
 const centres=(await command(fc(mapped),'-points inner')).features;
 const borders=sharedBorders(visible);
 const records=mapped.map((f,i)=>{
  const {id,parent,english,hebrew,type}=f.properties;
  assert(parent&&centres[i].properties.id===id,id);
  const en=({'IL-LA-3000':'Jerusalem','IL-LA-5000':'Tel Aviv-Yafo'})[id]||english;
  return {id,code:id.slice(6),parent,level:3,en,local:hebrew,localLang:'he',localDir:'rtl',names:{he:hebrew},kind:kinds[type],kindLocal:type,aliases:[...new Set([english,en==='Tel Aviv-Yafo'?'Tel Aviv':''].filter(n=>n&&n!==en))],areaKm2:geographicAreaKm2(f.geometry),bounds:geographicBounds(f.geometry),center:centres[i].geometry.coordinates};
 });
 const byId=new Map(records.map(r=>[r.id,r]));
 assert.equal(byId.size,records.length);
 fs.mkdirSync(base+'third',{recursive:true});
 for(const sub of parents){
  const parent=sub.properties.parent,group=mapped.filter(f=>f.properties.parent===parent);
  assert(group.length,parent);
  const ids=new Set(group.map(f=>f.properties.id));
  const part={regions:fc(group.map(f=>({...f,properties:{id:f.properties.id}}))),boundaries:fc(borders.features.filter(f=>f.properties.owners.some(id=>ids.has(id))))};
  const file='third/'+parent+'.bin',bytes=pack(part);
  fs.writeFileSync(base+file,bytes);
  catalogue.chunks[parent]={file,count:group.length,level:3,bytes:bytes.length,decodedBytes:Buffer.byteLength(JSON.stringify(part))};
 }
 for(const old of catalogue.records.filter(r=>r.level===3))delete stats.regions['israel:'+old.id];
 for(const r of records){
  stats.regions['israel:'+r.id]={name:r.en,level:3,parent:r.parent,area:{value:r.areaKm2,year:2025,unit:'km²',label:'Mapped jurisdiction area',method:'mapped',source:'localAuthorities'}};
 }
 catalogue.records=[...catalogue.records.filter(r=>r.level<3),...records];
 catalogue.levels=[...catalogue.levels.slice(0,2),'Local authorities'];
 catalogue.counts[3]=records.length;
 const coverage='Local authorities use the October 2025 Ministry of Interior boundaries within the mapped national extent. Each authority is listed once under the subdistrict containing its largest mapped share. Areas outside a council or city jurisdiction are unassigned.';
 for(const key of ['coverage','processing'])info[key]=info[key].replace('All hierarchy levels dissolve from one cleaned local partition.','Districts and subdistricts dissolve from the same source partition.');
 info.localAuthorityCoverage=coverage;
 info.counts[3]=records.length;
 info.sources.localAuthorities={...source,sha256:digest};
 stats.sources.localAuthorities=source;
 const populationUnits=catalogue.records.filter(r=>stats.regions['israel:'+r.id]?.population).length;
 Object.assign(info.statisticalCoverage,{populationUnits,missingPopulationUnits:catalogue.records.length-populationUnits});
 fs.writeFileSync(base+'catalogue.bin',pack(catalogue));
 fs.writeFileSync(base+'statistics.json',JSON.stringify(stats)+'\n');
 fs.writeFileSync(base+'sources.json',JSON.stringify(info,null,2)+'\n');
 console.log('Israel local authorities',Object.fromEntries(Object.entries(kinds).map(([,kind])=>[kind,records.filter(r=>r.kind===kind).length])));
 return {counts:catalogue.counts,population:info.statisticalCoverage};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(process.argv[2])await importSource(process.argv[2]);
 await buildIsraelAuthorities();
}
