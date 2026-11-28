import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {load} from './geo-index.mjs';
import {prepareTurkeyNames} from './prepare-turkey-names.mjs';
import {settlementDotZooms} from '../dist/settlement-layer.mjs';

const base='dist/data/europe/turkey/';
const kinds={city:['City','Şehir',5.4],town:['Town','Kasaba',7.2],village:['Village','Köy',10],hamlet:['Hamlet','Mezra',12],locality:['Populated place','Yerleşim yeri',11]};
const ascii=s=>s.normalize('NFD').replace(/\p{M}/gu,'').replace(/ı/g,'i');
const id=key=>key.startsWith('node/')?'TR-S-'+key.slice(5):'TR-S-'+key.replace('/','-');
const folded=name=>ascii(name).toLowerCase();
export function prepareTurkeyPlaces(){
 const audit=load('scripts/statistics-sources/europe/turkey-settlement-audit.json.gz');
 const catalogue=load(base+'catalogue.bin'),units=new Map(catalogue.records.map(r=>[r.id,r]));
 const records=[];
 const beldes=new Set(Object.entries(audit.registry).filter(([k])=>k.startsWith('town/')).map(([,v])=>v));
 for(const [key,[name,type,center,parentId,aliases]] of Object.entries(audit.records)){
  const registeredParent=audit.registryDistricts[key]||parentId;
  const district=units.get(registeredParent),province=units.get(district.parent);
  const [kind,turkish,minzoom]=kinds[type];
  const r={id:id(key),en:name,name,kind,kindLocal:beldes.has(key)?'Belde':turkish,center,parentId:registeredParent,provinceId:province.id,
   parentName:district.en+', '+province.en,minzoom,aliases:[...new Set([...aliases,ascii(name)])].filter(a=>a!==name)};
  if(['city','town'].includes(type)){
   if(folded(district.en)===folded(name))r.replacesLabel=registeredParent;
   else if(folded(province.en)===folded(name))r.replacesLabel=province.id;
  }
  records.push(r);
 }
 const sources=[
  {title:'Humanitarian OpenStreetMap Team · Türkiye populated places',url:'https://data.humdata.org/dataset/hotosm_tur_populated_places',license:'OpenStreetMap contributors, ODbL 1.0',snapshot:audit.snapshot},
  {title:'GeoNames Türkiye gazetteer',url:'https://www.geonames.org/export/',license:'CC BY 4.0'},
  {title:'Türkiye administrative units · alternate OSM names and mapped centres',url:'https://github.com/osadikoglu/turkey-admin-units-osm/releases/tag/osm-2026-09-13',license:'OpenStreetMap contributors, ODbL 1.0'},
  {title:'District-qualified village coordinates · English and Turkish Wikipedia',url:'https://www.wikipedia.org/',license:'CC BY-SA 4.0'},
  {title:'District-qualified village listings · İlçeler and Kmhesaplama',url:'https://ilceler.org/'},
  {title:'TurkiyeAPI · 2025 district, municipality and village directories',url:'https://github.com/ubeydeozdmr/turkiye-api/tree/main/datasets/2025',license:'MIT'}
 ];
 const selectionAliases=Object.fromEntries(Object.entries(audit.matches).map(([a,b])=>[id(a),id(b)]));
 const selection='Named settlements in the national OpenStreetMap extract, checked against atlas district polygons, GeoNames and the 2025 village and municipality directories. Towns, villages and hamlets become visible at closer zooms.';
 fs.writeFileSync(base+'settlements.json',JSON.stringify({country:'turkey',sources,selection,selectionAliases,records,dotzooms:Object.fromEntries(settlementDotZooms(records))})+'\n');
 prepareTurkeyNames();
 console.log(records.length+' Turkish settlement dots prepared');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)prepareTurkeyPlaces();
