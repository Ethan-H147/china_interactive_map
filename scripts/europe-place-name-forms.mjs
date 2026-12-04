import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const languages={sv:'Swedish',vro:'Võro',hsb:'Upper Sorbian',dsb:'Lower Sorbian',it:'Italian',hu:'Hungarian',de:'German',fr:'French'};

function secondary(record,lang,text,oldName){
 record.regionalNames=[...(record.regionalNames||[]).filter(row=>row.lang!==lang),{lang,language:languages[lang],text}];
 record.aliases=[...new Set([...(record.aliases||[]),text,oldName].filter(Boolean))];
}

function estonian(record){
 if(record.level!==3||!record.local.includes(' / '))return;
 const lang=record.id==='EE-S-7930'?'vro':['EE-M-0441','EE-M-0890'].includes(record.parent)?'sv':null;
 if(!lang)return;
 const full=record.local,[local,other]=full.split(' / ');
 record.en=local.replace(/ küla$/u,'');
 record.local=local;
 record.names={...record.names,et:local,[lang]:other};
 secondary(record,lang,other,full);
}

function german(record){
 if(record.id==='DE402')return secondary(record,'dsb','Chóśebuz');
 if(record.id==='DED2C')return secondary(record,'hsb','Wokrjes Budyšin');
 if(record.regionalNames?.some(row=>['hsb','dsb'].includes(row.lang)))return;
 if(record.level!==3)return;
 const full=record.local;
 const upper=['DED2C','DED2D'].includes(record.parent);
 const lower=['DE402','DE406','DE40G','DE40B'].includes(record.parent);
 if(!upper&&!lower)return;
 // The spaced separator takes priority over slashes internal to either name.
 // Saxon qualifiers such as Neukirch/Lausitz have no spaced separator.
 const separator=full.includes(' / ')?' / ':lower&&full.includes('/')?'/':null;
 if(!separator)return;
 const parts=full.split(separator);
 assert.equal(parts.length,2,full);
 record.en=record.local=parts[0].trim();
 secondary(record,upper?'hsb':'dsb',parts[1].trim(),full);
}

function italian(record){
 const german=record.parent==='IT-P-21'||['IT-R-04','IT-P-21'].includes(record.id);
 const french=['IT-R-02','IT-P-7'].includes(record.id);
 if(!(german||french)||!record.local.includes('/'))return;
 const full=record.local,[main,other]=full.split('/');
 record.local=main.trim();
 if(record.en===full||record.id==='IT-C-021008')record.en=record.local;
 secondary(record,german?'de':'fr',record.id==='IT-R-04'?'Trentino-Südtirol':other.trim(),full);
}

function slovenian(records){
 // GURS uses NAZIV_DJ for official bilingual names, linked by the stable unit code.
 const source=new URL('./boundary-sources/central-europe/slovenia-settlements.geojson.gz',import.meta.url);
 const byId=new Map(records.map(r=>[r.id,r]));
 const italianMunicipalities=new Set(['040','050','090','213']);
 const hungarianMunicipalities=new Set(['033','059','078','156','161']);
 const bilingualMunicipalSeats=new Set(['Koper','Izola','Ankaran','Piran','Hodoš','Dobrovnik','Lendava']);
 for(const {properties:p} of JSON.parse(gunzipSync(fs.readFileSync(source))).features){
  if(!p.NAZIV_DJ)continue;
  const code=String(p.SESTAVLJENA_SIFRA).padStart(6,'0'),municipality=code.slice(0,3);
  const lang=italianMunicipalities.has(municipality)?'it':'hu';
  assert(lang==='it'||hungarianMunicipalities.has(municipality),municipality);
  const settlement=byId.get('SI-S-'+code);
  assert.equal(settlement?.local,p.NAZIV);
  secondary(settlement,lang,p.NAZIV_DJ);
  const parent=byId.get(settlement.parent);
  if(parent.local===p.NAZIV&&bilingualMunicipalSeats.has(p.NAZIV))secondary(parent,lang,p.NAZIV_DJ);
 }
}

export function applyEuropeanPlaceNames(country,records){
 if(country==='slovenia')return slovenian(records);
 const update={estonia:estonian,germany:german,italy:italian}[country];
 if(update)records.forEach(update);
}
