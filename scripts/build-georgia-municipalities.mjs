import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {load} from './geo-index.mjs';
import {command,fc,geographicBounds,sharedBorders} from './build-regional-dataset.mjs';
import {geographicAreaKm2} from './geographic-area.mjs';
import {prepareRegionColors} from './prepare-region-colors.mjs';

const sourceFile='scripts/boundary-sources/caucasus-gulf/georgia-municipalities.json.gz';
const base='dist/data/europe/georgia/';
export const municipalLabel='Municipalities & districts';
export const municipalCoverage='The local layer shows municipalities and self-governing cities, the ten districts of Tbilisi, and the de facto administrative divisions of Abkhazia and South Ossetia. Municipal population estimates are for 1 January 2026 and cover Georgian government-administered areas.';
export const municipalSources={
 municipalBoundaries:{title:'© OpenStreetMap contributors · Georgia extract, 9 December 2026',url:'https://download.geofabrik.de/europe/georgia.html',license:'ODbL 1.0'},
 municipalPopulation:{title:'Geostat · Population by region and self-governed unit, 1 January 2026',url:'https://geostat.ge/media/83943/01-population-by-self-governed-unit.xlsx'}
};

export async function georgiaMunicipalities(first,units){
 const source=load(sourceFile),all=[];
 for(const f of source.regions.features){
  const {residents,...r}=f.properties;
  const disputed=['GE-AB','GE-SO'].includes(r.parent);
  units.set(r.id,{...r,code:String(r.osmRelation),codeScheme:'OpenStreetMap relation',level:2,localLang:'ka',areaYear:2026,
   ...(residents?{population:{value:residents,year:2026,date:'2026-01-01',method:'estimate',source:'municipalPopulation'}}:{}),
   ...(disputed?{note:'Shown within Georgia’s internationally recognized borders, using the locally administered boundary. Geostat’s municipal population series excludes this territory.'}:{})});
 }
 for(const region of first.features){
  const id=region.properties.id;
  const children=fc(source.regions.features.filter(f=>f.properties.parent===id).map(f=>({...f,properties:{id:f.properties.id}})));
  const mask=fc([{...region,properties:{parent:id}}]);
  const land=await command({'children.json':children,'mask.json':mask},
   "-clean overlap-rule=min-area gap-width=0 -i mask.json -union target=children,mask -filter '!!parent' -data-fill field=id -filter '!!id' -dissolve2 id gap-width=0");
  assert.equal(land.features.length,children.features.length,'All local units in '+id);
  const area=land.features.reduce((sum,f)=>sum+geographicAreaKm2(f.geometry),0);
  assert(Math.abs(area-geographicAreaKm2(region.geometry))<.2,'Local coverage in '+id);
  all.push(...land.features);
 }
 assert.equal(all.length,87);
 return fc(all);
}

async function buildLocal(){
 const first=load(base+'first.bin').regions,cat=load(base+'catalogue.bin'),stats=load(base+'statistics.json'),meta=load(base+'sources.json');
 const units=new Map(),regions=await georgiaMunicipalities(first,units),centers=await command(regions,'-points inner');
 cat.records=cat.records.filter(r=>r.level===1);
 for(const [i,f] of regions.features.entries()){
  const {population,...record}=units.get(f.properties.id),areaKm2=geographicAreaKm2(f.geometry);
  assert.equal(centers.features[i].properties.id,record.id);
  cat.records.push({...record,areaKm2,bounds:geographicBounds(f.geometry),center:centers.features[i].geometry.coordinates});
  stats.regions['georgia:'+record.id]={name:record.en,level:2,parent:record.parent,area:{value:areaKm2,unit:'km²',year:2026,source:'municipalBoundaries',method:'mapped',label:'Mapped land area'},...(population?{population}:{}),...(record.note?{note:record.note}:{})};
 }
 fs.mkdirSync(base+'second',{recursive:true});
 for(const {properties:{id}} of first.features){
  const parts=fc(regions.features.filter(f=>units.get(f.properties.id).parent===id)),data={regions:parts,boundaries:sharedBorders(parts)};
  const json=JSON.stringify(data),packed=gzipSync(json,{level:9}),file='second/'+id+'.bin';
  fs.writeFileSync(base+file,packed);cat.chunks[id]={file,count:parts.features.length,level:2,bytes:packed.length,decodedBytes:Buffer.byteLength(json)};
 }
 cat.levels=[cat.levels[0],municipalLabel];cat.counts[2]=regions.features.length;
 meta.counts=cat.counts;meta.municipalCoverage=municipalCoverage;
 Object.assign(meta.sources,municipalSources);Object.assign(stats.sources,municipalSources);
 fs.writeFileSync(base+'catalogue.bin',gzipSync(JSON.stringify(cat),{level:9}));
 fs.writeFileSync(base+'sources.json',JSON.stringify(meta,null,2)+'\n');
 fs.writeFileSync(base+'statistics.json',JSON.stringify(stats)+'\n');
 prepareRegionColors(['georgia']);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await buildLocal();
