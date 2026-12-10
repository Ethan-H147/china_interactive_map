import fs from 'node:fs';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {unzipSync} from 'fflate';
import {load} from './geo-index.mjs';
import {geographicAreaKm2} from './geographic-area.mjs';
import {command, fc, geographicBounds, sharedBorders} from './build-regional-dataset.mjs';
import {source,root} from './fetch-cambodia-ukraine.mjs';

const base='dist/data/europe/cambodia/';
const levels=['Provinces & capital','Districts (2018)','Communes (2018)'];
const note='The local boundaries follow the 2018 OCHA reference, reviewed in 2024, and predate subsequent administrative reforms.';
const coverage='Cambodia has 24 provinces and Phnom Penh capital. The two local layers show the 2018 district and commune boundaries. Khmer names are matched to the gazetteer. Province populations are 2024 NIS/UNFPA projections. Tonle Sap and mapped inland lakes are excluded from land areas.';
const types={'ក្រុង':'Municipality','ខណ្ឌ':'Khan','ស្រុក':'District','ឃុំ':'Commune','សង្កាត់':'Sangkat'};
const encode=value=>gzipSync(JSON.stringify(value),{level:9});
const idFor=code=>'KH-'+code.slice(2);

export async function buildCambodiaLocal(){
 const zip=unzipSync(source('khm-boundaries.zip'));
 const layer=n=>JSON.parse(Buffer.from(zip['khm_admin'+n+'.geojson'])).features;
 const names=load(root+'khm-local-names.json.gz');
 const catalogue=load(base+'catalogue.bin'),statistics=load(base+'statistics.json'),info=load(base+'sources.json');
 const provinces=load(base+'first.bin').regions.features;
 const records=catalogue.records.filter(r=>r.level===1);
 const units=new Map(), chunks={};
 for(const r of records){
  r.note='Province boundaries use the 2018 OCHA reference, reviewed in 2024.';
  statistics.regions['cambodia:'+r.id].note=r.note;
 }
 for(const level of [2,3])for(const {properties:p} of layer(level)){
  const code=p['adm'+level+'_pcode'],id=idFor(code),parent=idFor(p['adm'+(level-1)+'_pcode']);
  const {local,kindLocal}=names[code];
  assert(types[kindLocal]&&local&&!units.has(id),code);
  units.set(id,{id,code,sourceCode:code,parent,level,en:p['adm'+level+'_name'],local,localLang:'km',kind:types[kindLocal],kindLocal,aliases:[code],areaYear:2018,note});
 }
 const communes=layer(3);
 function writeChunk(parent,features,level){
  const regions=fc(features),chunk={regions,boundaries:sharedBorders(regions)};
  const file=(level===2?'second/':'third/')+parent+'.bin',bytes=encode(chunk);
  fs.writeFileSync(base+file,bytes);
  chunks[parent]={file,count:features.length,level,bytes:bytes.length,decodedBytes:Buffer.byteLength(JSON.stringify(chunk))};
 }
 async function register(regions){
  const centers=await command(regions,'-points inner');
  for(const [i,f] of regions.features.entries()){
   const u=units.get(f.properties.id),area=geographicAreaKm2(f.geometry);
   assert(area>0&&centers.features[i].properties.id===u.id,u.id);
   records.push({...u,center:centers.features[i].geometry.coordinates,bounds:geographicBounds(f.geometry),areaKm2:area});
   statistics.regions['cambodia:'+u.id]={name:u.en,level:u.level,parent:u.parent,area:{value:area,year:2018,unit:'km²',method:'mapped',label:'Mapped land area',source:'khmLocalBoundaries'},note};
  }
 }
 for(const folder of ['second','third'])fs.mkdirSync(base+folder,{recursive:true});
 for(const province of provinces){
  const provinceId=province.properties.id;
  const children=fc(communes.filter(f=>idFor(f.properties.adm1_pcode)===provinceId).map(f=>({...f,properties:{id:idFor(f.properties.adm3_pcode)}})));
  const mask=fc([{...province,properties:{province:provinceId}}]);
  // Overlay once: keep the published lake holes and frontier, and assign adjoining edge slivers
  // to the commune with the longest shared edge. Dissolve these same faces into districts.
  const land=await command({'children.json':children,'mask.json':mask},
   "-i mask.json -union target=children,mask -filter '!!province' -data-fill field=id -filter '!!id' -dissolve2 id gap-fill-area=0");
  assert.equal(land.features.length,children.features.length,'Commune land in '+provinceId);
  const tagged=fc(land.features.map(f=>({...f,properties:{id:units.get(f.properties.id).parent}})));
  const districts=await command(tagged,'-dissolve2 id gap-fill-area=0');
  await register(districts);await register(land);
  writeChunk(provinceId,districts.features,2);
  for(const {properties:{id}} of districts.features)writeChunk(id,land.features.filter(f=>units.get(f.properties.id).parent===id),3);
 }
 assert.equal(new Set(records.map(r=>r.id)).size,25+197+1633);
 const counts={1:25,2:197,3:1633};
 fs.writeFileSync(base+'catalogue.bin',encode({...catalogue,levels,counts,chunks,records}));
 statistics.sources.khmLocalBoundaries={title:'Cambodia Department of Geography / OCHA · 2018 administrative boundaries',url:'https://data.humdata.org/dataset/cod-ab-khm'};
 statistics.regions['cambodia:KHM'].note=coverage;
 info.coverage=coverage;info.counts=counts;
 info.sources.localNames={title:'Archived NCDD gazetteer names and types (2019)',url:'https://github.com/sokhai-cambodia/cambodia-provincial-municipal/tree/59a88171ec879655cae7e5a5d261189a06cec555/archive/2019/separate-table'};
 fs.writeFileSync(base+'statistics.json',JSON.stringify(statistics)+'\n');
 fs.writeFileSync(base+'sources.json',JSON.stringify(info,null,2)+'\n');
 console.log('Cambodia',counts);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await buildCambodiaLocal();
