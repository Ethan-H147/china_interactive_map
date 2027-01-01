import assert from 'node:assert/strict';
import {events} from './uk-history-territories.mjs';
import clip from 'polygon-clipping';
import {polygons} from './geo-index.mjs';
import {command,fc} from './build-regional-dataset.mjs';
import {geographicAreaKm2} from './geographic-area.mjs';
import {bounds,contours,cut,editHistoricalEdges,line,matchIslands,multi,same,visit,within} from './empire-edges.mjs';

// An atoll can be many kilometres from the coarse polygon used to seed
// the coastal clip. Match islands individually against the existing map.
export function alignMaldives(display,regions,repairs,extra){
 const {parts,move,finish}=editHistoricalEdges(display,repairs,extra);
 const id=25027;
 const reference=regions.features.flatMap(f=>polygons(f.geometry));
 // Two administrative polygons overlap on the same island north of Malé.
 // Coalesce just that pair to avoid stroking the intersection as a coast.
 const joint=[[73.53461,4.207928],[73.541797,4.22872]].map(at=>{
  const i=reference.findIndex(([r])=>String(r[0])===String(at));
  assert(i>=0);
  return reference.splice(i,1)[0];
 });
 reference.push(...clip.union(...joint));
 const signature=p=>p[0].slice(1).map(String).sort().join('/');
 const islands=new Map(reference.map(p=>[signature(p),p]));
 for(const p of [...parts(id)]){
  if(islands.delete(signature(p)))continue;
  move(id,p,-1);
 }
 for(const p of islands.values()){
  const b=bounds(p[0]);
  assert(b[0][0]>72&&b[1][0]<74&&b[0][1]>-1&&b[1][1]<7.2);
  parts(id).push(p);
  repairs.push(b);
 }
 finish();
}

// The coast was generalized by the cutter around the modern base
// boundaries. Restore the whole island's two missing stretches for
// pre-independence Cyprus, keeping both later bases independently dated.
export function alignCyprus(display,data,cyprus,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const bases=data.faces.features.find(f=>f.properties.hostId==='GB-O-SBA');
 const [main,...islets]=contours(cyprus);
 // Dissolve the slivers straddling the generalized base outline
 // before extracting the shore. Only real offshore pieces remain.
 const nearby=islets.filter(([r])=>within(r,[32.7,34.47,33.1,34.71])||within(r,[33.65,34.91,34,35.014]));
 const [island,...offshore]=clip.union(main,...polygons(bases.geometry),...nearby);
 const id=23399;
 edit.splice(id,cut(island[0],[32.699845,34.643195],[33.100046,34.699121]));
 edit.splice(id,cut(island[0],[33.649362,34.949563],[34.000003,34.981556]));
 for(const p of offshore){
  edit.parts(id).push(p);repairs.push(bounds(p[0]));
 }
 edit.finish();
}

// The ownership grid reached across the sea to Mallorca and the Greek
// mainland. Use whole islands from the same surveys as the neutral land.
// Cerigo (Kythira) and its dependencies now belong to Attica.
// https://hansard.parliament.uk/Commons/1816-02-02/debates/c487d018-c0a5-4fb1-8a70-8799b1e04e3c/CommonsChamber
export function alignMediterranean(display,spain,greece,albania,world,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const group=(map,id,box)=>polygons(map.features.find(f=>f.properties.id===id).geometry)
  .filter(([r])=>!box||within(r,box));
 const minorca=group(spain,'ES-A-04',[3.71,39.78,4.5,40.35]);
 const ionian=[...group(greece,'GR-F'),...group(greece,'GR-I',[22.7,35.6,23.55,36.43])];
 assert.equal(minorca.length,36);
 assert.equal(ionian.length,104);
 matchIslands(edit,23367,minorca,repairs);
 matchIslands(edit,23368,ionian,repairs);
 edit.finish();
 // At Corfu, a low-detail Greek backdrop and the Albanian shore did
 // not join. Include the approaches to Lefkada, Zakynthos and Kythira.
 const base=world.features.filter(f=>['greece','albania'].includes(f.properties.country));
 matchContext(display,base,[...greece.features,...albania.features],[
  [19.27,39.025,20.661,40.079],[20.148,37.64,21.504,39.28],[22.71,35.744,23.58,36.62]
 ],repairs);
}

// Where the original coast clip crossed a neighboring country's outline,
// both countries have to participate in the comparison. Work with their
// joined shore so a disagreement over an inland boundary cannot become sea.
// Take only entire differences. Never terminate a new cut at the window.
export function matchContext(display,base,actual,windows,repairs){
 const neutral=display.faces.features.filter(f=>f.properties.f<0),masks=display.water.features;
 for(const b of windows){
  const [w,s,e,n]=b,window=[[[w,s],[e,s],[e,n],[w,n],[w,s]]];
  const crop=list=>{
   const parts=list.flatMap(f=>polygons(f.geometry).filter(([r])=>meets(r,b))
    .flatMap(p=>clip.intersection(p,window)));
   return parts.length?clip.union(...parts):[];
  };
  const coarse=crop(base),shore=crop(actual),backdrop=crop(neutral),water=crop(masks);
  const extra=clip.difference(coarse,shore,water);
  const missing=clip.difference(shore,clip.difference(coarse,water),backdrop);
  function add(list,wet){
   for(const p of list){
    if(!within(p[0],[w+1e-8,s+1e-8,e-1e-8,n-1e-8]))continue;
    const f=shape(p);
    if(geographicAreaKm2(f.geometry)<.000001)continue;
    if(wet)masks.push(f);
    else{
     f.properties.f=-1;
     display.faces.features.push(f);
     neutral.push(f);
    }
    repairs.push(bounds(p[0]));
   }
  }
  add(extra,true);
  add(missing,false);
 }
}

// The NZ coastal clip stopped at 180 degrees, dropping the Chathams and
// Kermadecs. Replace only the separately surveyed remote groups. The
// Constitution Act took effect in January 1853. The southern limit then
// ran along 50 S until the Auckland and Campbell groups returned in 1863.
// https://www.govt.nz/assets/Documents/OTS/Moriori/1.-Moriori-Deed-of-Settlement-Historical-Claims.pdf#page=43
// https://teara.govt.nz/en/interactive/38495/new-zealands-changing-boundaries
// https://nzhistory.govt.nz/proclamation-of-1852-constitution-act
export function alignNewZealandIslands(display,data,nz,repairs,extra){
 const cells=new Map(display.faces.features.filter(f=>f.properties.f>=0).map(f=>[f.properties.f,f]));
 const remote=([,y])=>y< -47.6;
 const keep=p=>!remote(p[0][0]);
 const mainland=cells.get(25348);
 const old=polygons(mainland.geometry);
 const removed=old.filter(p=>!keep(p));
 assert.equal(removed.length,516);
 for(const p of removed)repairs.push(bounds(p[0]));
 mainland.geometry=multi(old.filter(keep));
 for(const f of display.arcs.features){
  if(!f.geometry||!remote(f.geometry.coordinates[0]))continue;
  assert(f.properties.l===25348&&f.properties.r<0&&f.geometry.coordinates.every(remote));
  f.geometry=null;
 }
 // Eliminate the old offshore clip, including its coarse water masks.
 // clearWorldOverhangs trims the actual world background below.
 function retain(f){
  if(f.properties.f>=0)return true;
  const ps=polygons(f.geometry),remaining=ps.filter(keep);
  if(ps.length===remaining.length)return true;
  for(const p of ps)if(!keep(p))repairs.push(bounds(p[0]));
  f.geometry=multi(remaining);
  return remaining.length>0;
 }
 display.faces.features=display.faces.features.filter(retain);
 display.water.features=display.water.features.filter(retain);
 const groups=[
  [25349,['CHI','SNA','BOU','ANT'],y=>y>=1842],
  [25350,['AUKI','CAM'],y=>y>=1842&&(y<1853||y>=1863)],
  [25351,['KER'],y=>y>=1887]
 ];
 // These original NZ keys were emptied when the main coastline was
 // dissolved. Reuse the IDs so unrelated tiles keep their identifiers.
 for(const [id,codes,active] of groups){
  const f=cells.get(id);
  assert.equal(polygons(f.geometry).length,0);
  const islands=codes.flatMap(code=>polygons(nz.features.find(f=>f.properties.id==='NZ-'+code).geometry));
  f.geometry=multi(islands);
  display.faces.features.push({...f,properties:{f:-1}});
  for(const p of islands){
   repairs.push(bounds(p[0]));
   for(const r of p)extra.push(line(id,-1,r));
  }
  const byConfig=new Map();
  for(const [year,{config}] of Object.entries(data.years)){
   const c=data.configs[config],owner=active(+year)?c.face[25348]:-1;
   if(byConfig.has(config))assert.equal(byConfig.get(config),owner);
   byConfig.set(config,owner);
  }
  for(const [i,owner] of byConfig)data.configs[i].face[id]=owner;
 }
 const extents=[25348,...groups.map(([id])=>id)].map(id=>{
  const corners=polygons(cells.get(id).geometry).flatMap(([r])=>bounds(r));
  return [id,bounds(corners)];
 });
 for(const c of data.configs){
  const unit=c.units[c.face[25348]];
  if(unit)unit.bounds=bounds(extents.flatMap(([id,box])=>c.face[id]>=0?box:[]));
 }
}

// The 1765 entry is the claim to the western group. The previous
// longitude cut crossed both main islands and left a staircase on East
// Falkland. Classify whole islands along the sound using the retained
// Falklands coastline. The channel is a classifier, never a drawn edge.
// https://www.gov.fk/wp-content/uploads/2025/05/Our-Islands-Our-History.pdf#page=22
export function alignFalklands(display,data,repairs,extra){
 const islands=data.faces.features.find(f=>f.properties.hostId==='GB-O-FK');
 const channel=[[-59.13,-50.83],[-59.158,-51.419],[-59.218,-51.563],
  [-59.405,-51.714],[-59.482,-51.804],[-59.613,-51.84],[-59.735,-51.9],
  [-59.78,-52.013],[-59.952,-52.14],[-60.11,-53]];
 function west([x,y]){
  const i=channel.findIndex(p=>p[1]<y);
  const [a,b]=channel[i-1],[c,d]=channel[i];
  return x<a+(c-a)*(y-b)/(d-b);
 }
 const group=polygons(islands.geometry).filter(([r])=>{
  const selected=west(r[0]);
  assert(r.every(q=>west(q)===selected),'Falkland Sound crosses an island');
  return selected;
 });
 const edit=editHistoricalEdges(display,repairs,extra);
 matchIslands(edit,23171,group,repairs);
 edit.finish();
 const extent=bounds(group.flatMap(([r])=>r));
 for(const c of data.configs)if(c.face[23171]>=0)c.units[c.face[23171]].bounds=extent;
 return polygons(islands.geometry);
}

// Use the same SCAR coastline as the atlas, including its ice shelves.
// Only the two sector meridians clip land. The old shore band cut square
// holes where the coarser historical source omitted the shelves.
export function alignAntarctic(display,antarctica,repairs,extra){
 const sector=[[[-80,-90],[-20,-90],[-20,-60],[-80,-60],[-80,-90]]];
 const coast=antarctica.features.flatMap(f=>polygons(f.geometry)).flatMap(p=>{
  const [[x],[X]]=bounds(p[0]);
  if(X<=-80||x>=-20)return [];
  return x>=-80&&X<=-20?[p]:clip.intersection(p,sector);
 });
 const edit=editHistoricalEdges(display,repairs,extra);
 matchIslands(edit,23275,coast,repairs);
 edit.finish();
 return coast;
}

function atParallel(a,b,lat){
 assert((a[1]-lat)*(b[1]-lat)<=0);
 return [a[0]+(b[0]-a[0])*(lat-a[1])/(b[1]-a[1]),lat];
}

// The 1885 Anglo-German exchange of notes fixes the northern limit of
// British New Guinea. The previous rectangle stopped at 8 S everywhere,
// leaving most of the Fly and Purari basins on the wrong side.
// https://tile.loc.gov/storage-services/service/gdc/gdclccn/a2/20/00/94/5/a22000945/a22000945.pdf#page=75
export function alignPacific(display,papua,solomons,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const [main,...islands]=contours(papua);
 const coast=cut(main[0],[140.99974,-5.294658],[147.958266,-8.000206]);
 const w=atParallel([140.9997,-4.998647],coast[0],-5);
 const e=atParallel(coast.at(-1),[147.956784,-7.998574],-8);
 const frontier=[w,...coast,e,[147,-8],[144,-6],w];
 const southern=islands.filter(([r])=>r.every(([x,y])=>
  x<154.6&&y<=(x<144?-5-(x-141)/3:x<147?-6-2*(x-144)/3:-8)));
 matchIslands(edit,25416,[[frontier],...southern],repairs);
 // The original clip stopped at 164 E, west of the entire Temotu group.
 // The dated atlas uses the eventual protectorate extent for this unit.
 matchIslands(edit,25369,contours(solomons),repairs);
 edit.finish();
 // A sea mask must follow the entire physical shore. The north side
 // of the colonial frontier is still part of the island of New Guinea.
 return [main,...islands];
}

// The 1811 crop reached Sumatra. Anchor the two court territories to
// the Citanduy and the Kawi range on the same shore used by the atlas.
// Raffles distinguishes the north coast districts and the court lands.
// Modern regency chains proxy their ridges and rivers, not a parcel
// survey of the former kingdoms or their internal apanages.
// https://hdl.handle.net/1874/378291
// https://opac.uma.ac.id/repository/thomas-s-raffles-the-history-of-java-vol-01.pdf#page=29
export function alignJava(display,indonesia,districts,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const [main,...islands]=contours({...indonesia,features:indonesia.features.filter(f=>/^ID3[1-6]$/.test(f.properties.id))});
 const group=(...names)=>contours(fc(districts.filter(f=>names.includes(f.properties.en))))[0];
 const west=group('Cilacap')[0];
 const north=group('Brebes','Tegal','Pemalang','Pekalongan','Batang','Kendal','Semarang','Salatiga','Grobogan')[0];
 const malang=group('Batu','Malang')[0];

 // Keep the port of Pacitan in 1811. The treaties in 1812 added the
 // wider district and Kedu, plus the eastern transfers around Jipang,
 // Wirasaba and Japan. The port's inland extent is approximate.
 // https://brill.com/display/book/9789004286368/9789004286368_webready_content_text.pdf#page=102
 // https://grobogan.go.id/berita/kabupaten-grobogan-pada-masa-mataram-kartosuro-dan-surakarta
 const kedu=group('Magelang','Temanggung');
 const east=group('Blora','Bojonegoro','Jombang','Mojokerto');
 const pacitan=group('Pacitan')[0];
 const bay=[108.79686,-7.687806],brebes=[108.693102,-7.151923];
 const ngawi=[111.212371,-7.246908],kawi=[112.422203,-7.766941];
 const blitar=[112.358,-8.34798];
 const coast=[
  ...cut(main[0],blitar,bay).slice(0,-1),
  ...cut(west,brebes,bay).reverse().slice(0,-1),
  ...cut(north,brebes,ngawi).slice(0,-1),
  ...cut(east[0],kawi,ngawi).reverse().slice(0,-1),
  ...cut(malang,kawi,[112.358957,-8.348453]).slice(0,-1),blitar
 ];
 const portWest=[111.07812,-8.23406],portEast=[111.105064,-8.251854];
 const harbour=[[111.064,-8.217],[111.075,-8.206],[111.09,-8.188],[111.116,-8.201],[111.125,-8.226]];
 const pacitanWest=[110.90871,-8.210956],pacitanEast=[111.403704,-8.270821];
 const port=[...cut(main[0],portWest,portEast),...harbour.slice().reverse(),portWest];
 const district=[...cut(main[0],pacitanWest,portWest),...harbour,...cut(main[0],portEast,pacitanEast).slice(0,-1),
  ...cut(pacitan,pacitanEast,pacitanWest)];
 const outlying=islands.filter(([r])=>r.every(([x,y])=>x<114.62&&y<-5.7&&!(x>bay[0]&&x<blitar[0]&&y<-8)));
 matchIslands(edit,25343,[[coast],[port],...outlying],repairs);
 matchIslands(edit,25345,[kedu,east,[district]],repairs);
 edit.finish();
}

// The convention was signed in 1814. Administration continued through
// the August 1816 handover. Both missing year-ends have distinct frames.
// https://tile.loc.gov/storage-services/master/gdc/gdcebookspublic/20/20/71/65/31/2020716531/2020716531.pdf#page=47
function restoreJava(data){
 const frame=year=>data.configs[data.years[year].config];
 const previous=frame(1813),unit=previous.units[previous.face[25343]];
 for(const year of [1814,1815]){
  const {units,face}=frame(year);
  if(units.some(u=>u.key==='java'))continue;
  const index=units.push({...unit})-1;
  for(const id of [25343,25345])face[id]=index;
 }
 const departure=data.events[1814].find(e=>e.name===unit.name);
 if(departure){
  data.events[1814]=data.events[1814].filter(e=>e!==departure);
  data.events[1816].push({...departure,when:'1816'});
 }
}

// The retained calendar was computed from the earlier acquisition
// outlines. Refresh only automatic extent notices for the edited series.
// Preserve authored entries and changes of name or status.
function alignExtentEvents(data,faces){
 const affected=new Set(['gambia','cape','malaya','gold-coast','india','burma','sierra-leone','sarawak','brunei','north-borneo','new-zealand']);
 const land=new Set(faces.filter(f=>f.geometry.coordinates.length).map(f=>f.properties.id));
 const notice='The mapped extent changes this year.';
 const keys=new Map();
 let previous=new Map();
 for(const [date,{config}] of Object.entries(data.years)){
  if(!keys.has(config)){
   const {face,units}=data.configs[config],current=new Map();
   const regions=units.map(u=>{
    if(!affected.has(u.key))return;
    const item={unit:u,ids:[]};current.set(u.key,item);return item;
   });
   for(let id=0;id<face.length;id++)if(regions[face[id]]&&land.has(id))regions[face[id]].ids.push(id);
   keys.set(config,current);
  }
  const current=keys.get(config),list=data.events[date]||[];
  for(const [key,{unit,ids}] of current){
   const old=previous.get(key);
   if(!old||old.unit.name!==unit.name||old.unit.type!==unit.type)continue;
   const at=list.findIndex(e=>e.when===date&&e.name===unit.name&&e.text===notice);
   if(old.ids.join()===ids.join()){
    if(at>=0)list.splice(at,1);
   }else if(at<0&&!events.some(([day,,,group])=>day.startsWith(date+'-')&&group.includes(key))){
    list.push({when:date,name:unit.name,text:notice});
   }
  }
  if(list.length)data.events[date]=list;
  else delete data.events[date];
  previous=current;
 }
}

// Keep the territory picker and its fly-to extent on the repaired land.
export function alignTerritoryViews(data,faces,perim){
 restoreJava(data);
 alignExtentEvents(data,faces);
 const island=faces.find(f=>f.properties.id===perim);
 for(const [key,id] of [['minorca',23367],['ionian-islands',23368],['java',25343],['papua',25416],['solomons',25369],['aden',23439]]){
  const coast=faces.find(f=>f.properties.id===id);
  const extent=bounds(polygons(coast.geometry).flatMap(([r])=>r));
  for(const config of data.configs)for(const unit of config.units){
   if(unit.key!==key)continue;
   unit.bounds=extent;
   if(key==='java')unit.label=[108.09,-6.867];
   if(key==='aden'){
    unit.label=[45.028,12.778];
    if(config.face[perim]>=0)unit.bounds=[bounds(polygons(island.geometry)[0][0])[0],extent[1]];
   }
  }
 }
}

const shape=coordinates=>({type:'Feature',properties:{},geometry:{type:'Polygon',coordinates}});
const meets=(ring,[w,s,e,n])=>{
 const [[x,y],[X,Y]]=bounds(ring);
 return x<=e&&X>=w&&y<=n&&Y>=s;
};

// The historical water file was cut against the individual country maps.
// In this scene the underlying layer is world-land. Subtract only its
// protrusions beyond the detailed coast, excluding the existing masks.
// Windows stop short of land frontiers so a border dispute cannot become sea.
export async function clearWorldOverhangs(read,world,faces,water,repairs,coasts){
 const locations=new Map([
  // The background country identifiers come from world-land.bin.
  ['antarctica',[[-80,-84,-20,-60]]],
  ['argentina',[[-61.5,-53,-57.6,-50.9]]], // Falkland Islands only
  ['india',[[68,6.6,87.6,21.85],[68.25,21.85,72.95,23.12],[87.6,21.4,89.16,22.35],[91.8,6.48,94.4,14]]],
  ['myanmar',[[92.4,9.4,97.95,20.37],[97.95,10.25,98.72,14.3],[97.95,14.3,98.055,16.32]]],
  ['pakistan',[[61.73,23.68,67.82,25.47]]],
  ['south-africa',[[16.6,-35.2,33,-29.4],[31.22,-29.4,33,-26.96]]],
  ['singapore',[[103.55,1.11,104.44,1.5]]],
  ['solomon-islands',[[155,-12.6,170,-5]]],
  ['papua-new-guinea',[[141.04,-12,146.8,-6.68],[146.8,-12,154.5,-8.04]]],
  ['brunei',[[114.77,4.577,115.29,5.168]]],
  ['cyprus',[[32.15,34.51,34.7,35.8]]],
  ['australia',[[167.87,-29.16,168.03,-28.95],[112,-44.2,160,-9],[158.74,-54.84,159.01,-54.32]]],
  ['new-zealand',[[190,-19.2,190.3,-18.91],[165,-47.8,179,-34],
   [164.95,-53,180,-47.8],[183,-44.6,184,-43.5],[181,-31.5,182.3,-29.1]]]
 ]);
 const islands={'solomon-islands':25369,singapore:25145,cyprus:23399,australia:[25545,25567],'new-zealand':[25491,25349,25350,25351]};
 const base=world.features.filter(f=>locations.has(f.properties.country));
 for(const [key,windows] of locations){
  const coarse=base.filter(f=>f.properties.country===key).flatMap(f=>polygons(f.geometry));
  const southern=key==='new-zealand'||key==='australia';
  const region=key==='south-africa'?'southern-africa':'europe';
  let shore=coasts.get(key)??[];
  if(!shore.length&&(southern||!(key in islands))){
   const {features}=await read('dist/data/'+region+'/'+key+'/context.bin');
   shore=features.filter(f=>!f.properties.region||f.properties.region==='AU-JBT').flatMap(f=>polygons(f.geometry));
  }
  // The world outline reaches into distributaries on the Bangladesh
  // side of the Sundarbans. Keep both surveyed banks in the same mask.
  if(key==='india')shore.push(...coasts.get('sundarbans'));
  if(key==='new-zealand')shore=shore.filter(([[[x,y]]])=>y>=-47.6&&(x<180||y>-28));
  if(key in islands)for(const id of [islands[key]].flat()){
   const source=faces.find(f=>f.properties.id===id);
   shore.push(...polygons(source.geometry));
  }
  for(const b of windows){
   const [x,y,X,Y]=b,window=[[[x,y],[X,y],[X,Y],[x,Y],[x,y]]];
   const background=clip.intersection(window,coarse.filter(([r])=>meets(r,b)));
   if(!background.length)continue;
   const keep=shore.filter(([r])=>meets(r,b)).map(([r])=>[r]);
   assert(keep.length,'Missing modern shore for '+key);
   const excess=clip.difference(background,keep);
   if(!excess.length)continue;
   const old=southern?[]:water.flatMap(f=>polygons(f.geometry).filter(([r])=>meets(r,b)).map(shape));
   const cuts=old.length?(await command({'coarse.json':fc(excess.map(shape)),'water.json':fc(old)},
    '-explode -erase water.json -explode',{precision:1e-7})).features:excess.map(shape);
   for(const f of cuts){
    if(!f.geometry||geographicAreaKm2(f.geometry)<.0001)continue;
    water.push(f);
    for(const p of polygons(f.geometry))repairs.push(bounds(p[0]));
   }
  }
 }
}

// Keep the shared Irish land frontier on the path already used by
// Northern Ireland and the outline. The southern ring still had small
// loops and detached triangles from its previous, offset survey.
export function alignIreland({faces,arcs},repairs){
 const north=[-7.255937,55.067009],south=[-6.268258,54.102233];
 const parts=id=>polygons(faces.features.find(f=>f.properties.f===id).geometry);
 const mainland=items=>items.find(([r])=>r.some(p=>same(p,north)));
 const path=cut(mainland(parts(25503))[0],north,south);
 const interior=new Set(path.slice(1,-1).map(String));
 const ireland=parts(25506),p=mainland(ireland);
 const scraps=ireland.filter(([r])=>r.length<=5&&r.some(q=>interior.has(String(q))));
 assert.equal(scraps.length,14);
 for(const part of scraps){
  repairs.push(bounds(part[0]));
  ireland.splice(ireland.indexOf(part),1);
 }
 const changed=new Map();
 const mark=(k,a,b)=>{if(!changed.delete(k))changed.set(k,[a,b]);};
 visit(cut(p[0],south,north),mark);
 visit(path,mark);
 for(const pair of changed.values())repairs.push(pair);
 const remainder=cut(p[0],north,south);
 p[0]=path.reverse().concat(remainder.slice(1));
 const coast=new Set();
 for(const ring of ireland.flat())visit(ring,k=>{if(!coast.delete(k))coast.add(k);});
 // The surviving shared arcs already match. Retire only the orphaned
 // strokes on the old slivers, preserving every other edge ID.
 for(const e of arcs.features){
  const {l,r}=e.properties;
  if(l!==25506&&r!==25506)continue;
  const line=e.geometry.coordinates;
  let present=0;
  visit(line,k=>{if(coast.delete(k))present++;});
  if(!present){
   assert(l===25506&&r<0&&line.length<=4);
   repairs.push(line);
   e.geometry=null;
  }else assert.equal(present,line.length-1);
 }
 assert.equal(coast.size,0);
}
