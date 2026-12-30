// Run after rebuilding the China, Japan or US catalogues. Only Wikipedia titles
// are shipped. Match the Wikidata item to the source's geographic identifier
// before using its sitelinks. Cache the input queries outside the public site.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {load} from './geo-index.mjs';
fs.mkdirSync('artifacts',{recursive:true});
const root='dist/data/';
const read=name=>load(root+name);
const write=(name,data)=>fs.writeFileSync(root+name,gzipSync(JSON.stringify(data),{level:9}));
const id=row=>row.item.value.split('/').at(-1);
const title=field=>field&&decodeURIComponent(field.value.split('/wiki/')[1]).replaceAll('_',' ');
const byCode=(rows,key=x=>x)=>Object.groupBy(rows,x=>key(x.code.value));
async function query(name,query){
 const file='artifacts/wiki-'+name+'.json';
 if(!fs.existsSync(file)){
  const response=await fetch('https://query.wikidata.org/sparql?'+new URLSearchParams({query}),{headers:{
   'User-Agent':'BoundaryAtlas/1.0 (https://github.com/Ethan-H147/china_interactive_map)',Accept:'application/sparql-results+json'
  }});
  assert(response.ok,'Wikidata '+name+' '+response.status);
  const text=await response.text();
  assert(JSON.parse(text).results.bindings.length>0);
  fs.writeFileSync(file,text);
 }
 return load(file).results.bindings;
}
const states=byCode(await query('states',`SELECT ?item ?code ?en ?ja WHERE {
 ?item wdt:P300 ?code. FILTER(STRSTARTS(?code,"US-") || STRSTARTS(?code,"JP-"))
 ?en schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>.
 OPTIONAL{?ja schema:about ?item; schema:isPartOf <https://ja.wikipedia.org/>} }`));
// Census codes with no sitelink, a competing town/CDP, or a changed incorporation.
// These use the city's page, including the consolidated government when applicable.
const reviewed={
 "2167890": "St. Mary, Kentucky",
 "1782101": "Wilmington, Illinois",
 "0565630": "Southside, Independence County, Arkansas",
 "51099": "King George County, Virginia",
 "72049": "Culebra, Puerto Rico",
 "78010": "Saint Croix",
 "78020": "Saint John, U.S. Virgin Islands",
 "78030": "Saint Thomas, U.S. Virgin Islands",
 "1255125": "Parkland, Florida",
 "1303436": "Athens, Georgia",
 "1304200": "Augusta, Georgia",
 "1353706": "Mulberry, Georgia",
 "1710373": "Cahokia Heights, Illinois",
 "1836000": "Indianapolis",
 "1919315": "Decatur City, Iowa",
 "2028410": "Greeley County, Kansas",
 "2148003": "Louisville, Kentucky",
 "2267303": "St. George, Louisiana",
 "2365725": "Sanford, Maine",
 "2501185": "Amesbury, Massachusetts",
 "2519365": "Easthampton, Massachusetts",
 "2540675": "Methuen, Massachusetts",
 "2573405": "Watertown, Massachusetts",
 "2703282": "Baldwin, Minnesota",
 "2713708": "Credit River, Minnesota",
 "2719358": "Empire, Minnesota",
 "2767130": "Minnetonka Beach, Minnesota",
 "3011390": "Butte, Montana",
 "4607040": "Brant Lake, South Dakota",
 "4752004": "Nashville, Tennessee",
 "4821031": "Double Horn, Texas",
 "4823176": "Ellinger, Texas",
 "4834018": "Hillcrest, Texas",
 "4859065": "Post Oak Bend, Texas",
 "4873493": "Pecos, Texas",
 "4942010": "Lake Point, Utah",
 "5501225": "Alma, Wisconsin",
 "5505900": "Beaver Dam, Wisconsin",
 "5550825": "Menasha, Wisconsin",
 "5572725": "Seymour (city), Outagamie County, Wisconsin",
 "5583975": "Watertown, Wisconsin",
 "0518880": "Diamondhead, Arkansas",
 "0602112": "Angels Camp, California",
 "0812900": "Central City, Colorado",
 "0947500": "Milford, Connecticut",
 "0812387": "Castle Pines, Colorado"
};
async function buildUS(){
 const file='europe/united-states/catalogue.bin',data=read(file);
 const counties=byCode(await query('county','SELECT ?item ?code ?en WHERE { ?item wdt:P882 ?code. ?en schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }'));
 const places=byCode(await query('places','SELECT ?item ?code ?article WHERE { ?item wdt:P774 ?code. ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }'),code=>code.replace('-',''));
 const coordinates=Object.groupBy(await query('cityCoords','SELECT ?item ?code ?point WHERE { ?item wdt:P774 ?code; wdt:P625 ?point. }'),id);
 const articles={};
 for(const r of data.records){
  if(r.level===3&&r.kind!=='City'&&r.kind!=='Consolidated city')continue;
  if(r.level===1){
   articles[r.id]=title(states[r.id]?.[0].en)??(r.id.startsWith('US-UM-')?r.en:null);
  }else{
   const matches=r.level===2?counties[r.code]:places[r.code];
   const names=[...new Set(matches?.map(x=>title(x.en||x.article)))];
   assert(names.length===1||reviewed[r.code],'Review '+r.id);
   articles[r.id]=reviewed[r.code]||names[0];
   // A matching code can belong to a namesake in another county. Flag large
   // discrepancies for review, allowing for coordinates outside a city center.
   if(r.level===3&&!reviewed[r.code]){
    const [[west,south],[east,north]]=r.bounds;
    const points=matches.flatMap(x=>coordinates[id(x)]||[]);
    assert(points.some(({point})=>{
     const [lng,lat]=point.value.slice(6,-1).split(' ').map(Number);
     return lng>=west-.12&&lng<=east+.12&&lat>=south-.12&&lat<=north+.12;
    }),'Review city location '+r.id);
   }
  }
  assert(articles[r.id],r.id);
 }
 data.articles=articles;
 write(file,data);
 console.log('US states, territories, county equivalents and cities:',Object.keys(articles).length);
}
async function buildJapan(){
 const local=byCode(await query('jp',`SELECT ?item ?code ?en ?ja ?end WHERE {
  ?item wdt:P429 ?code. OPTIONAL{?item wdt:P576 ?end}
  OPTIONAL{?en schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>}
  OPTIONAL{?ja schema:about ?item; schema:isPartOf <https://ja.wikipedia.org/>} }`),c=>c.slice(0,5));
 const file='japan-local/catalogue.bin',data=read(file),facts=read('japan-facts.json');
 for(const {properties:p} of read('japan-boundaries.bin').first.features){
  const ref=states[p.id][0];
  // Hokkaido Prefecture redirects to Hokkaido.
  if(p.id==='JP-01')assert.equal(title({value:facts[p.id].article}),'Hokkaido');
  else{
   assert.equal(title(ref.en),title({value:facts[p.id].article}),p.id);
   assert.equal(title(ref.ja),p.ja,p.id);
  }
 }
 const articles={};
 for(const r of data.records){
  // P429 includes a check digit. Some facilities also carry a municipality's code.
  const matches=local[r.id.slice(3)].filter(x=>!x.end&&title(x.ja)?.split(' (')[0]===r.ja);
  assert.equal(matches.length,1,r.id);
  const [x]=matches;
  let en=title(x.en);
  if(!en){
   assert(['JP-01696','JP-01697','JP-01700'].includes(r.id));
   en='Nemuro Subprefecture#Districts in the Northern Territories';
  }
  articles[r.id]={en,ja:title(x.ja)};
 }
 data.articles=articles;
 write(file,data);
 console.log('Japan prefectures and local units:',Object.keys(facts).length,data.records.length);
}
async function buildChina(){
 const data=read('region-articles.json'),county=read('china-county-names.json').articles;
 const codes=byCode(await query('cn',`SELECT ?item ?code ?en ?zh ?end WHERE {
  ?item wdt:P442 ?code. FILTER(STRLEN(?code)<=8)
  OPTIONAL{?item wdt:P576 ?end}
  OPTIONAL{?en schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>}
  OPTIONAL{?zh schema:about ?item; schema:isPartOf <https://zh.wikipedia.org/>} }`),x=>x.replaceAll(' ','').padEnd(6,'0'));
 // Items identified via the Chinese Wikipedia pages for Hong Kong, Macau,
 // Taiwan and places with nonstandard codes. Check both code and item for the rest.
 const items='Q74054 Q15019 Q63706 Q1867 Q82357 Q115256 Q133865 Q140631 Q249868 Q249870 Q249872 Q249904 Q244898 Q245023 Q752523 Q863462 Q868032 Q153221 Q155697 Q157669 Q166977 Q181557 Q986434 Q1135657 Q1135665 Q1135724 Q1186688 Q871442 Q875773 Q877132 Q877813 Q194989 Q198525 Q204827 Q237258 Q249994 Q249995 Q249996 Q312485 Q609255 Q655626 Q727054 Q3087388 Q130477162 Q878503 Q878514 Q984788 Q986383 Q986415 Q986431 Q1186974 Q1362196 Q1563050 Q3087391 Q105300298 Q116265658'.split(' ').map(x=>'wd:'+x).join(' ');
 const extras=await query('zhExtra',`SELECT ?item ?en ?zh WHERE { VALUES ?item {${items}}
  ?zh schema:about ?item; schema:isPartOf <https://zh.wikipedia.org/>.
  OPTIONAL{?en schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>} }`);
 const named=new Map(extras.map(x=>[title(x.zh),x]));
 const names={'TW-09007':'連江縣 (中華民國)',820002:'聖安多尼堂區',820007:'路氹城',810001:'中西區 (香港)',810003:'東區 (香港)',810004:'南區 (香港)',810013:'北區 (香港)'};
 const parents=new Map();
 const add=(code,row,en=title(row?.en),zh=title(row?.zh))=>{
  assert(en&&zh,'Missing title '+code);
  const link=(lang,title)=>({title,url:'https://'+lang+'.wikipedia.org/wiki/'+encodeURIComponent(title.replaceAll(' ','_'))});
  data.regions[code]={...(row?{wikidata:id(row)}:{}),en:link('en',en),zh:link('zh',zh)};
 };
 const {provinces,subdivisions}=read('china-regions.json');
 const all=[...provinces,...subdivisions,...read('china-counties-regions.json').districts];
 for(const {properties:{adcode:code,name}} of all){
  const current=county[code]||data.regions[code];
  if(code===632825){
   add(code,{item:{value:'Q1156418'}},'Da Qaidam','大柴旦行政委员会');
   continue;
  }
  if(code===820011){
   add(code,null,'Hong Kong–Zhuhai–Macao Bridge Zhuhai–Macao Port','港珠澳大橋珠澳口岸');
   continue;
  }
  if(code==='suzhou-industrial-park'||String(code).startsWith('TW-')||code>810000&&code!==820000||[659011,659012].includes(code)){
   const row=named.get(code==='suzhou-industrial-park'?'苏州工业园区':names[code]||name);
   add(code,row,code===820009?'Macau New Urban Zone':code===820008?'Coloane':title(row?.en));
   if(String(code).startsWith('TW-'))parents.set(code,row.item.value);
   continue;
  }
  const row=code===630200?named.get('海东市'):codes[code]?.find(x=>id(x)===current?.wikidata);
  assert(row&&!row.end&&id(row)===current.wikidata,'Review '+code);
  for(const lang of ['en','zh']){
   assert.equal(new URL(current[lang].url).hostname,lang+'.wikipedia.org');
   assert.equal(title({value:current[lang].url}),title(row[lang]),code+' '+lang);
  }
 }
 const parentIds=[...parents.values()].map(x=>'wd:'+x.split('/').at(-1)).join(' ');
 const units=await query('twUnits',`SELECT ?item ?parent ?en ?zh ?name WHERE {
  VALUES ?parent {${parentIds}}
  ?item wdt:P131 ?parent; rdfs:label ?name. FILTER(LANG(?name)="zh-tw" || LANG(?name)="zh")
  FILTER(REGEX(STR(?name),"[區区鎮镇鄉乡市]$"))
  ?zh schema:about ?item; schema:isPartOf <https://zh.wikipedia.org/>.
  OPTIONAL{?en schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>} }`);
 for(const {properties:r} of read('taiwan-townships/index.json').districts){
  const matches=new Map(units.filter(x=>x.parent.value===parents.get(r.parentCity)&&(x.name.value===r.name||title(x.zh).split(' ')[0]===r.name)).map(x=>[id(x),x]));
  assert.equal(matches.size,1,r.adcode);
  add(r.adcode,[...matches.values()][0]);
 }
 data.checked='2026-12-29';
 data.source='Wikidata Wikipedia sitelinks and reviewed local titles';
 fs.writeFileSync(root+'region-articles.json',JSON.stringify(data));
 console.log('China map article pairs:',Object.keys({...data.regions,...county}).length);
}
await buildChina();
await buildJapan();
await buildUS();
