import assert from 'node:assert/strict';
import {landIndex,polygons} from './geo-index.mjs';
import {insidePoint} from './canadian-land.mjs';
import {bounds,contours,cut,dissolveJoinedPieces,editHistoricalEdges,joinDatedPieces,multi,polygon,same,visit,within} from './empire-edges.mjs';

// The coarse acquisition layer omitted Natal, even on the eve of Union.
// Partition just that gap using the provincial and local meshes already
// used by the atlas. These are proxies for the historical divides.
// https://sahistory.org.za/article/durban-timeline-1497-1990
// https://emandulo.apc.uct.ac.za/collection/FHYA%20Depot/Verbeek_J_Webbs_Guide_to_the_official_records_of_the_colony_of_Natal.pdf#page=23
async function surveys(read){
 const base='dist/data/southern-africa/south-africa/';
 const regions=async name=>(await read(base+name+'.bin')).regions.features;
 const provinces=await regions('first'),districts=await regions('second/ZA-KZN');
 const names=['amajuba','zululand','umzinyathi','umkhanyakude','harry-gwala','ugu'];
 const eastern=['amathole','chris-hani','o-r-tambo','alfred-nzo','joe-gqabi'];
 const councils=(await Promise.all(names.concat(eastern).map(n=>regions('third/ZA-D-'+n)))).flat();
 const local=districts.concat(councils);
 const main=code=>polygons(provinces.find(f=>f.properties.id===code).geometry).sort((a,b)=>b[0].length-a[0].length)[0][0];
 const combine=(...ids)=>{
  const features=local.filter(f=>ids.includes(f.properties.id.slice(3)));
  assert.equal(features.length,ids.length);
  return contours({type:'FeatureCollection',features})[0][0];
 };
 return {
  kz:main('ZA-KZN'),fsr:main('ZA-FS'),ec:main('ZA-EC'),
  outer:combine('D-zululand','D-umkhanyakude','D-king-cetshwayo','M-nqutu','M-emadlangeni'),
  alfred:combine('M-ray-nkonyeni','M-umuziwabantu'),
  sw:combine('M-umzimkhulu','M-greater-kokstad'),
  tonga:combine('M-jozini','M-umhlabuyalingana'),
  pro:combine('M-emadlangeni','M-abaqulusi','M-edumbe','M-uphongolo'),
  pondo:combine('M-nyandeni','M-port-st-johns','M-ngquza-hill','M-ntabankulu','M-winnie-madikizela-mandela'),
  east:combine('M-umzimvubu','M-matatiele','M-mhlontlo','M-elundini'),
  lower:combine('M-mnquma','M-mbhashe','M-intsika-yethu'),
  upper:combine('M-king-sabata-dalindyebo','M-engcobo','M-sakhisizwe')
 };
}

function join(...paths){
 return paths.flatMap((r,i)=>{
  if(i)assert(same(paths[i-1].at(-1),r[0]),'Disconnected Natal frontier at '+r[0]);
  return i?r.slice(1):r;
 });
}

function divide(rim,orange,tsva,{kz,fsr,outer,alfred,sw,tonga,pro}){
 // The original Cape cells stop at an approximate northern edge of
 // Natal. Join at the existing bends of the Orange and Transvaal
 // polygons. Keep every segment of the seaboard and both protectorates.
 const a=[29.575977,-27.615341],b=[30.98045,-27.143806],c=[28.806458,-28.709055];
 const peak=[29.758684,-27.442574],mountain=[28.874229,-28.770333],newcastle=[29.899139,-27.385496];
 const swazi=[31.977763,-27.317413],pongola=[31.951622,-27.619079],buffalo=[30.569701,-28.008948];
 const hluhluwe=[32.662846,-27.79471],tugela=[31.504649,-29.22469],drakensberg=[29.169703,-29.912633];
 const gorge=[30.056959,-30.467347],ngeli=[29.572191,-30.655164],mtamvuna=[30.193864,-31.081256];
 const port=[30.45853,-30.739829],mandeni=[31.317282,-29.14418];
 const summit=[...cut(fsr,peak,[29.618906,-27.506022]),a];
 const northFS=join(cut(rim,c,mountain),cut(kz,peak,mountain).reverse(),summit);
 const northTR=join([...summit].reverse(),cut(kz,newcastle,peak).reverse(),cut(pro,newcastle,pongola),
  cut(tonga,swazi,pongola).reverse(),cut(rim,swazi,b));
 // The municipal lines stop short of the two river mouths. Use a
 // generalized reach of the Thukela and uMzimkhulu to the tidal shore.
 // https://services.arcgis.com/Z58T9dmhcpCmous1/arcgis/rest/services/Hydrosheds/FeatureServer
 const lower=[mandeni,[31.333,-29.151],[31.34,-29.17],[31.35,-29.162],[31.348,-29.144],[31.378,-29.136],
  [31.393,-29.147],[31.377,-29.169],[31.394,-29.173],[31.438,-29.173],[31.444,-29.19],
  [31.428,-29.201],[31.441,-29.215],[31.49,-29.219],tugela];
 const mzim=[gorge,[30.042,-30.492],[30.051,-30.498],[30.084,-30.482],[30.08,-30.498],[30.095,-30.511],
  [30.078,-30.539],[30.132,-30.565],[30.151,-30.552],[30.172,-30.58],[30.152,-30.617],[30.181,-30.628],
  [30.201,-30.649],[30.217,-30.656],[30.249,-30.636],[30.258,-30.624],[30.282,-30.643],[30.311,-30.626],
  [30.33,-30.631],[30.358,-30.657],[30.379,-30.665],[30.394,-30.707],[30.439,-30.715],port];
 const zulu=join(cut(pro,buffalo,pongola).reverse(),cut(outer,buffalo,mandeni),lower);
 const back=r=>[...r].reverse();
 return [
  ['free',join(cut(orange,a,c),northFS)],
  ['transvaal',join(cut(tsva,b,a),northTR)],
  ['natal',join(cut(kz,newcastle,mountain),cut(rim,mountain,drakensberg),cut(sw,gorge,drakensberg).reverse(),
    mzim,cut(rim,port,tugela),back(lower),cut(outer,newcastle,mandeni).reverse())],
  ['alfred',join(back(mzim),cut(alfred,gorge,ngeli),cut(kz,ngeli,mtamvuna),cut(rim,mtamvuna,port))],
  ['griqua',join(cut(rim,drakensberg,mtamvuna),cut(kz,ngeli,mtamvuna).reverse(),
    cut(alfred,gorge,ngeli).reverse(),cut(sw,gorge,drakensberg))],
  ['zulu',join(zulu,cut(rim,tugela,hluhluwe),cut(tonga,pongola,hluhluwe).reverse())],
  ['tonga',join(cut(rim,hluhluwe,swazi),cut(tonga,swazi,hluhluwe))]
 ];
}

// On the Eastern Cape the shore was split by several old acquisition
// outlines. Use the Keiskamma, Kei, Mthatha and Mtamvuna mouths to
// anchor that stretch. Later subdivisions approximate the inland reaches.
// https://sahistory.org.za/place/british-kaffraria-now-border-region
// https://sahistory.org.za/place/transkei
// https://sahistory.org.za/place/pondoland
// https://www.1820settlers.com/genealogy/Media/documents/Historical%20Atlas%20of%20South%20Africa.pdf#page=51
function easternCape(band,{pondo:po,east:gr,lower:mn,upper:th}){
 const mouth=[27.491831,-33.282036],keimouth=[28.387636,-32.6796];
 const frontier=[26.648832,-32.114681],northKei=[27.387878,-32.108232];
 const drift=[28.128523,-32.492529],mbashe=[28.466522,-31.972096],tsomo=[27.437132,-31.676668];
 const high=[28.122087,-30.667856],westHill=[27.931249,-31.234018],qumbu=[28.754679,-31.485964];
 const mthatha=[29.186299,-31.949629],bizana=[29.572191,-30.655164];
 // Lower Keiskamma and Amatola foothills. Keep the whole river
 // reach between the same two junctions for each occupation.
 const bank=[mouth,[27.453,-33.262],[27.44,-33.25],[27.433,-33.217],[27.442,-33.195],[27.417,-33.183],
  [27.39,-33.175],[27.368,-33.148],[27.374,-33.133],[27.329,-33.12],[27.311,-33.086],
  [27.294,-33.071],[27.286,-33.095],[27.249,-33.081],[27.21,-33.064],[27.194,-33.086],
  [27.183,-33.065],[27.211,-33.031],[27.187,-33.035],[27.176,-33.016],[27.106,-33.027],
  [27.076,-33.043],[27.059,-33.038],[27.062,-33.06],[27.019,-33.04],[27.019,-33.023],
  [26.972,-33.009],[26.927,-32.958],[26.946,-32.951],[26.925,-32.925],[26.972,-32.875],
  [27.018,-32.816],[27.01,-32.781],[27.02,-32.744],[27.059,-32.749],[27.111,-32.73],
  [27.15,-32.677],[27.19,-32.658],[27.225,-32.621],[27.101,-32.569],[27.018,-32.482],
  [26.989,-32.417],[26.846,-32.372],[26.777,-32.289],frontier];
 const northEast=join(cut(gr,high,westHill),cut(th,westHill,tsomo),cut(mn,tsomo,northKei),[northKei,frontier]);
 // The Idutywa and Mfenguland limits are generalized from plate 13.
 const fingo=[drift,[28.164,-32.484],[28.208,-32.383],[28.215,-32.326],[28.292,-32.286],
  [28.337,-32.201],[28.347,-32.178],[28.392,-32.172],[28.459,-32.179],[28.497,-32.095],
  [28.434,-32.073],[28.452,-32.036],mbashe];
 const left=[29.540126,-31.643509],right=[29.582704,-31.608823];
 // A short strip round the tidal Mzimvubu was annexed separately.
 const portStJohns=[right,[29.565,-31.597],[29.536,-31.583],[29.508,-31.582],[29.501,-31.554],
  [29.493,-31.536],[29.467,-31.547],[29.445,-31.562],[29.457,-31.576],[29.471,-31.585],
  [29.478,-31.612],[29.506,-31.619],[29.521,-31.615],left];
 const rev=r=>r.slice().reverse();
 return {northEast,frontier,high,local:[
  ['albany',join(cut(band,frontier,mouth),bank)],
  ['eastLondon',join(cut(band,mouth,keimouth),cut(mn,northKei,keimouth).reverse(),[northKei,frontier],rev(bank))],
  ['inland',join(cut(mn,mbashe,drift),fingo)],
  ['thembu',join(cut(band,keimouth,mthatha),cut(th,mthatha,tsomo),cut(mn,mbashe,tsomo).reverse(),
    rev(fingo),cut(mn,drift,keimouth))],
  ['port',join(cut(band,left,right),portStJohns)],
  ['pondo',join(cut(band,mthatha,left),rev(portStJohns),cut(band,right,bizana),cut(po,bizana,mthatha))],
  ['inland',join(cut(band,bizana,high),cut(gr,high,qumbu),cut(po,bizana,qumbu).reverse())]
 ]};
}

function repairCape(edit,ids,mesh,repairs){
 const grab=(id,point)=>edit.parts(id).find(([r])=>r.some(p=>same(p,point)));
 const coast=grab(23457,[27.287484,-33.404524]),cape=grab(23459,[28.122087,-30.667856]);
 const reach=cut(cape[0],[27.48867,-32.114681],[28.122087,-30.667856]);
 const pieces=[];
 for(const id of [23456,23457,23459,23470,23481,23484,23487,23488,23489,23490,23491,23492,23493,23519,23546,23549]){
  for(const p of edit.parts(id))if(within(p[0],[27.24,-33.48,30.24,-29.9]))pieces.push({id,p});
 }
 // A temporary closing chord isolates the affected reach of the very
 // large Cape polygon. It never enters the final geometry.
 const parts=[coast,[[...reach,reach[0]]],...pieces.map(v=>v.p)];
 const [[band,...holes]]=contours({type:'FeatureCollection',features:parts.map(p=>({type:'Feature',properties:{},geometry:polygon(p)}))});
 assert.equal(holes.length,0);
 const {northEast,frontier,high,local}=easternCape(band,mesh);
 const inside=landIndex([band]),open=new Set(),toggle=k=>{if(!open.delete(k))open.add(k);};
 visit(band,toggle);
 visit(cut(band,high,frontier),toggle);
 visit(northEast,toggle);
 edit.move(23457,coast,-1);
 for(const {id,p} of pieces)if(inside(insidePoint(p)))edit.move(id,p,-1);
 edit.splice(23459,northEast.reverse());
 for(const [name,line] of local){
  visit(line,toggle);
  edit.parts(ids[name]).push([line]);
  repairs.push(bounds(line));
 }
 assert.equal(open.size,0,'Eastern Cape shore and inland divides must match');
 joinDatedPieces(edit,[23457],ids.eastLondon,[28.04,-32.94,28.06,-32.91]);
 joinDatedPieces(edit,[23459],ids.pondo,[30.02,-31.28,30.05,-31.25]);
}

// The old Free State clips ran south of the Orange, then doubled
// back through Lesotho's southern foothills. Keep the dated split on
// the north bank and replace the affected river on both sides.
// https://www.1820settlers.com/genealogy/Media/documents/Historical%20Atlas%20of%20South%20Africa.pdf#page=57
function upperOrange(edit,{fsr,ec}){
 const junction=[24.1609,-29.60811],bank=[24.160879,-29.608149],survey=[24.346618,-29.655926];
 const split=[27.204344,-30.278423],bend=[27.1649,-30.513976],mouth=[27.377601,-30.32677];
 const west=[27.932443,-30.639295];
 const paths=[
  [23530,[junction,...cut(fsr,survey,bend),split]],
  [23570,[split,...cut(fsr,bend,mouth)]],
  [23459,[...cut(ec,west,mouth),...cut(fsr,survey,mouth).reverse().slice(1),junction,bank]]
 ];
 const open=new Set(),toggle=k=>{if(!open.delete(k))open.add(k);};
 for(const id of [23492,23522,23524,23525,23529,23531,23532,23623])for(const p of [...edit.parts(id)]){
  if(!within(p[0],[24.15,-30.92,27.21,-29.56]))continue;
  visit(p[0],toggle);
  edit.move(id,p,-1);
 }
 for(const [id,path] of paths){
  const [r]=edit.parts(id).find(([r])=>r.some(p=>same(p,path[0])));
  visit(cut(r,path[0],path.at(-1)),toggle);
  visit(path,toggle);
  edit.splice(id,path);
 }
 assert.equal(open.size,0,'The two banks of the Orange must share the entire replacement reach');
}

export async function alignNatal(display,bechuanaland,data,read,repairs,extra){
 const arcs={features:[...display.arcs.features,...bechuanaland]};
 const years={natal:1843,alfred:1865,zulu:1887,tonga:1895,eastLondon:1847,inland:1879,port:1884,pondo:1894};
 // Some dates share their ownership table with previous years. Split
 // the whole remaining run, preserving the India and Canadian tables.
 for(const year of [1843,1847,1879]){
  const old=data.years[year-1].config;
  if(data.years[year].config!==old)continue;
  const next=data.configs.push(structuredClone(data.configs[old]))-1;
  for(let y=year;data.years[y]?.config===old;y++)data.years[y].config=next;
 }
 const ids={free:23570,transvaal:23583,griqua:23549,albany:23457,thembu:23519};
 let first=data.configs[0].face.length;
 for(const name of Object.keys(years)){
  ids[name]=first++;
  display.faces.features.push({type:'Feature',properties:{f:ids[name]},geometry:multi([])});
 }
 const edit=editHistoricalEdges({faces:display.faces,arcs},repairs,extra);
 const zone=[28.78,-31.62,32.96,-26.8],pieces=[];
 for(const {properties:{f},geometry} of display.faces.features)if(f>=0){
  for(const p of polygons(geometry))if(within(p[0],zone))pieces.push({f,p});
 }
 const [rim,...holes]=contours({type:'FeatureCollection',features:pieces.map(({p})=>({type:'Feature',properties:{},geometry:polygon(p)}))})[0];
 const inside=landIndex([rim]);
 const main=id=>edit.parts(id).reduce((a,b)=>a[0].length>b[0].length?a:b);
 const orange=main(ids.free),transvaal=main(ids.transvaal);
 const mesh=await surveys(read);
 const split=divide(rim,orange[0],transvaal[0],mesh);
 const extent={},open=new Set(),toggle=k=>{if(!open.delete(k))open.add(k);};
 for(const r of [rim,orange[0],transvaal[0]])visit(r,toggle);
 for(const {f,p} of pieces)if(inside(insidePoint(p)))edit.move(f,p,-1);
 for(const [name,r] of split){
  const id=ids[name],prior=name==='free'?orange:name==='transvaal'?transvaal:null;
  visit(r,toggle);
  if(prior)edit.replace(id,prior,[[r,...prior.slice(1)]]);
  else{
   const contains=landIndex([r]),part=[r];
   for(let i=holes.length-1;i>=0;i--)if(contains(insidePoint([holes[i]])))part.push(...holes.splice(i,1));
   edit.parts(id).push(part);
   extent[name]=bounds(r);
   repairs.push(extent[name]);
  }
 }
 assert.equal(holes.length,0,'Preserve the KZN coastal channels');
 assert.equal(open.size,0,'Natal must preserve every original perimeter segment');

 for(const [year,{config}] of Object.entries(data.years)){
  const {units,face}=data.configs[config];
  for(const [name,start] of Object.entries(years)){
   const occupied=name==='eastLondon'&&+year===1835;
   const index=year>=start||occupied?face[23456]:-1;
   if(face[ids[name]]===undefined)face.push(index);
   assert.equal(face[ids[name]],index,'Shared table straddles the '+start+' border change');
   if(index<0||!extent[name])continue;
   const end=units[index].bounds[1];
   end[0]=Math.max(end[0],extent[name][1][0]);
   end[1]=Math.max(end[1],extent[name][1][1]);
  }
 }
 repairCape(edit,ids,mesh,repairs);
 // The outlying coast fragments and opposite bank of the Swazi
 // frontier are outside the connected Natal mesh.
 joinDatedPieces(edit,[23549],ids.alfred,[30.28,-30.98,30.31,-30.94]);
 joinDatedPieces(edit,[23470,23488,23563,23604,23665,23666,23669],23583,[30.7,-27.3,32.015,-22]);
 joinDatedPieces(edit,[23563,23582],23570,[28.98,-27.62,29.58,-27.13]);
 joinDatedPieces(edit,[23519,23569,23538,23539,23492,23541,23542,23562,23563,23564],23570,[26.6,-30.72,28.39,-28.4]);
 dissolveJoinedPieces(edit,23583,[28,-27.35,32.1,-22]);
 dissolveJoinedPieces(edit,23570,[26.6,-30.72,29.58,-27.13]);
 upperOrange(edit,mesh);
 edit.finish();
}
