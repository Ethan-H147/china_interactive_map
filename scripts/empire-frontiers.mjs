import clip from 'polygon-clipping';
import {geographicAreaKm2} from './geographic-area.mjs';
import assert from 'node:assert/strict';
import {command,fc} from './build-regional-dataset.mjs';
import {insidePoint} from './canadian-land.mjs';
import {landIndex,lineIndex,polygons} from './geo-index.mjs';
import {bounds,contours,cut,dissolveJoinedPieces,editHistoricalEdges,joinDatedPieces,multi,polygon,visit,within} from './empire-edges.mjs';

const shape=(id,p)=>({type:'Feature',properties:{id},geometry:polygon(p)});

// A shared frontage can cross dozens of different historical acquisitions.
// Restrict the overlay to the polygons touching the old run. Close both
// traces on the *outside*, along the same path, so the changes are precisely
// the strips between the two lines. Earlier frames keep their original land.
async function alignRun(display,data,repairs,extra,{land,anchor,trace,guide,prior,parts,divide,outliers=[],earlier=[]}){
 const affected=[],exposed=new Set();
 visit(prior,s=>exposed.add(s));
 for(const f of land)for(const p of polygons(f.geometry)){
  let touch=earlier.includes(f.properties.f);
  for(const r of p)visit(r,s=>{if(exposed.delete(s))touch=true;});
  if(touch)affected.push(shape(f.properties.f,p));
 }
 assert.equal(exposed.size,0);
 assert.equal(affected.length,parts);
 const exterior=(name,path)=>shape(name,[[...path,...guide,path[0]]]);
 const input=[...affected,exterior('old',prior),exterior('new',trace),...outliers.map(p=>shape('new',p))];
 // Continue an existing internal junction to the surveyed line, preserving
 // both sides of a mandate that entered the atlas at a different date.
 if(divide)input.push(shape('end',[[...cut(prior,prior[0],divide.junction),...divide.to,prior[0]]]));
 const cells=await command(fc(input),'-mosaic calc="ids=collect(id)"',{precision:null});
 const byId=new Map(),dated=new Map(),retired=new Set();
 function withLaterOwner(id,later){
  const owners=data.configs.map(({face})=>face[anchor]<0?face[id]:later?face[anchor]:-1);
  if(owners.every(k=>k<0))return -1;
  const key=owners.join(',');
  if(!dated.has(key)){
   const next=Math.max(data.faces.features.length+2,data.configs[0].face.length);
   for(const [i,{face}] of data.configs.entries()){
    while(face.length<next)face.push(-1);
    assert.equal(face.length,next);
    face.push(owners[i]);
   }
   dated.set(key,next);
   if(!later)retired.add(next);
   display.faces.features.push({type:'Feature',properties:{f:next},geometry:multi([])});
  }
  return dated.get(key);
 }
 for(const cell of cells.features){
  const ids=cell.properties.ids||[],old=ids.includes('old'),now=ids.includes('new');
  const source=ids.filter(Number.isInteger);
  assert(source.length<=1&&!(old&&source.length),'Overlapping active land in survey strip');
  if(!source.length&&(!old||now))continue;
  let id=source[0];
  if(old!==now){
   repairs.push(...polygons(cell.geometry).map(p=>bounds(p[0])));
   id=old?(ids.includes('end')?divide.id:anchor):withLaterOwner(id,false);
  }else if(earlier.includes(id))id=withLaterOwner(id,true);
  if(id>=0){
   if(!byId.has(id))byId.set(id,[]);
   byId.get(id).push(cell);
  }
 }
 const edit=editHistoricalEdges(display,repairs,extra);
 for(const f of affected)edit.replace(f.properties.id,f.geometry.coordinates,[]);
 for(const [id,rows] of byId)edit.parts(id).push(...contours(fc(rows)));
 const start=extra.length;
 edit.finish();
 // Obsolete lines must remain available to outline a selected territory.
 // They are not a series of new administrative borders on later dates.
 for(const f of extra.slice(start)){
  const {l,r}=f.properties;
  if(r>=0&&(retired.has(l)||retired.has(r))&&
     !data.configs.some(({face})=>face[l]>=0&&face[r]>=0&&face[l]!==face[r]))f.properties.selectionOnly=true;
 }
}

// The gridded early coastline lost Tema and part of the Accra–Ada road,
// split both sides of the Volta and left isolated squares at the lagoons.
// Keep the exact final shoreline and Togoland boundary. Use the connected
// Pra and lower Volta traces for the inland lines. The intervening land
// sections are generalized from the maps of the 1873 and 1895 limits.
// https://pdfproc.lib.msu.edu/?file=%2FDMC%2FAfrican+Journals%2Fpdfs%2FInstitue+of+African+Studies+Research+Review%2F1973v9n1%2Fasrv009001003.pdf#page=5
// https://library.law.fsu.edu/Digital-Collections/LimitsinSeas/pdf/ibs126.pdf#page=4
export function alignGoldCoast(display,data,ghana,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const ids=[23775,23776,23777,23781,23782,23787,23788,23792,23793,23811];
 const parts=ids.flatMap(id=>edit.parts(id).map(p=>shape(id,p)));
 const [[boundary,...holes]]=contours(fc(parts));
 const mainland=landIndex([boundary]);
 for(const f of parts){
  const p=f.geometry.coordinates;
  if(mainland(insidePoint(p)))edit.move(f.properties.id,p,-1);
 }
 // Retire the detached bits of the earlier western trace on this same
 // coastal reach. The northern Ashanti frontier still changes in 1901.
 for(const {properties:{f}} of display.faces.features){
  if(f>=data.faces.features.length+2)joinDatedPieces(edit,[f],-1,[-3.3,4.95,-2.55,6.65]);
 }
 const states=new Set(['GH05','GH06','GH07','GH15','GH16']);
 const [[southGold]]=contours(fc(ghana.features.filter(f=>states.has(f.properties.id))));
 const upper=[-3.234582,6.820472],bend=[-2.263916,6.490723],west=[-2.765239,5.595147];
 const ada=[.708144,5.771582],junction=[-2.818,6.477],pra=[-1.007324,6.445679];
 const keta=[.188,6.337],channel=[.170105,6.319275],lake=[-.010593,6.338951],bank=[-.177939,6.52234];
 const river=cut(southGold,ada,channel),westLine=[west,[-2.801,5.987],junction];
 const divide=[bank,[-.497,6.543],[-.825,6.494],...cut(southGold,pra,bend),junction];
 const back=path=>[...path].reverse();
 const coast=[...cut(boundary,west,ada),...river.slice(1),...cut(boundary,lake,bank),
  ...divide.slice(1),...back(westLine).slice(1)];
 const areas=[
  [23777,coast],
  [23787,[...cut(boundary,ada,keta),...back(river)]],
  [23793,[...cut(boundary,keta,lake),channel,keta]],
  [23781,[...cut(boundary,upper,west),...westLine.slice(1),upper]],
  [23782,[...cut(boundary,bank,upper),...back(divide)]]
 ];
 const open=new Set(),toggle=k=>{if(!open.delete(k))open.add(k);};
 visit(boundary,toggle);
 assert(holes.every(h=>landIndex([coast])(insidePoint([h]))));
 for(const [id,r] of areas){
  visit(r,toggle);
  edit.parts(id).push(id===23777?[r,...holes]:[r]);
  repairs.push(bounds(r));
 }
 assert.equal(open.size,0,'Changed Gold Coast perimeter');
 edit.finish();
 for(const [year,{config}] of Object.entries(data.years)){
  const {face,units}=data.configs[config],unit=units[face[23777]];
  if(!unit)continue;
  // Three strips came from intersecting the mandate with the modern
  // Togo border. Giving them to the earlier colony paints a detached
  // ribbon all the way up the other side of German Togoland.
  for(const id of [25854,25855,25856])face[id]=face[23796];
  if(year>=1895)face[23781]=face[23777];
  if(year>=1898)continue;
  unit.bounds=bounds(areas.filter(([id])=>face[id]===face[23777]).flatMap(([,r])=>r));
  unit.label=[-1.122,5.53];
 }
}

// On the 1834 Sierra Leone limit one side is a single survey segment.
// The other followed it back for 54 km through a string of nearly
// collinear points. Preserve the wedge at the north end of that line.
function sierraLeone(display,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const tip=[-11.338984,7.228725],turn=[-10.974896,7.550163],end=[-10.902093,7.614451];
 const same=(p,q)=>p[0]===q[0]&&p[1]===q[1];
 const distance=lineIndex([[tip,end]]);
 for(const id of [23727,23749]){
  const old=edit.parts(id).find(p=>p.some(r=>r.some(q=>same(q,tip))));
  const next=old.map(ring=>{
   if(!ring.some(q=>same(q,tip)))return ring;
   const outward=cut(ring,turn,end);
   const keep=outward.some(q=>same(q,tip))?cut(ring,end,turn):outward;
   const spur=keep===outward?cut(ring,end,turn):outward;
   assert(spur.length===20&&spur.every(q=>distance(q)<1.5));
   repairs.push(spur);
   return [...keep,keep[0]];
  });
  edit.replace(id,old,[next]);
 }
 edit.finish();
}

export async function alignWestAfricanFrontiers(display,data,world,repairs,extra){
 sierraLeone(display,repairs,extra);
 const frame=data.configs[data.years[1924].config];
 // The final Nigeria and Gold Coast cells already follow these atlas
 // country limits, reduced to a few hundred points by the historical source.
 // Use the very same coordinates as the neighboring Benin, Niger, Upper
 // Volta and Ivory Coast outlines. Leave the earlier coastal colonies alone.
 const extent=keys=>display.faces.features.filter(f=>keys.includes(frame.units[frame.face[f.properties.f]]?.key));
 const modern=id=>contours(fc(world.features.filter(f=>f.properties.country===id)))[0][0];
 const first=[13.610545,13.70838],last=[2.812322,6.387398];
 await alignRun(display,data,repairs,extra,{
  land:extent(['nigeria']),anchor:23837,parts:43,
  prior:cut(contours(fc(extent(['nigeria','northern-cameroons'])))[0][0],first,last),
  trace:cut(modern('nigeria'),first,last),
  guide:[[2.27,6.1],[2.27,14.51],[13.74,14.51]]
 });
 // Three small Ivorian islands in the Black Volta sit inside the
 // Ghana mainland ring. Keep the channel boundaries, including the holes.
 const outliers=world.features.filter(f=>f.properties.country==='ivory-coast')
  .flatMap(f=>polygons(f.geometry)).filter(([r])=>within(r,[-2.9,8.6,-2.6,9.5]));
 assert.equal(outliers.length,3);
 const land=extent(['gold-coast','togoland']),start=[-.048096,11.09613],end=[-2.564209,4.975891];
 await alignRun(display,data,repairs,extra,{
  land,anchor:23776,parts:31,outliers,
  prior:cut(contours(fc(land))[0][0],start,end),
  trace:cut(modern('ghana'),start,end),
  guide:[[-2.7,4.5],[-3.5,4.5],[-3.5,11.45],[.01,11.45]],
  divide:{id:23796,junction:[-.182172,11.138292],to:[[-.185181,11.153076],[-.19,11.45],[.01,11.45]]}
 });
}

// The later Raj snapshots use the northwest frontier after the Durand
// agreement. Respect the atlas's 1895 changeover. Follow the joined
// Pakistan/Afghanistan and Pakistan/Iran survey to the coast at Gwatar,
// leaving the Himalayan claims east of the tripoint alone.
// https://tile.loc.gov/storage-services/service/gdc/gdclccn/01/02/71/74/v2/01027174v2/01027174v2.pdf#page=183
// https://library.law.fsu.edu/Digital-Collections/LimitsinSeas/pdf/ibs167.pdf#page=7
export async function alignNorthwestFrontier(display,data,pakistan,repairs,extra){
 const frame=data.configs[data.years[1924].config];
 const earlier=[24714,24790,24791,24792];
 const land=display.faces.features.filter(({properties:{f}})=>
  frame.face[f]===frame.face[24464]||earlier.includes(f));
 const north=[74.656412,37.052537],south=[61.704632,25.188272];
 const prior=cut(contours(fc(land))[0][0],north,south);
 const trace=[north,...cut(contours(pakistan)[0][0],[74.565507,37.03315],south)];
 await alignRun(display,data,repairs,extra,{
  land,anchor:24786,parts:24,earlier,prior,trace,
  guide:[[61.5,24.79],[59.8,24.79],[59.8,38.26],[74.52,38.26]]
 });
}

// The world backdrop simplifies each side separately. At dry frontiers,
// a pair of diverging segments can leave a lake-shaped hole. Use only
// missing strips that touch a segment shared by the two local surveys.
// Keep real lakes, coastal channels and unrelated background geometry.
export async function restoreDryFrontier(display,world,first,second,box,repairs){
 const [w,s,e,n]=box,window=[[[w,s],[e,s],[e,n],[w,n],[w,s]]];
 const intersects=r=>{
  const [[x,y],[X,Y]]=bounds(r);
  return x<e&&y<n&&X>w&&Y>s;
 };
 const inView=f=>polygons(f.geometry).filter(([r])=>intersects(r));
 const ids=new Set(),shared=[];
 for(const f of first.features)for(const p of inView(f))for(const ring of p)visit(ring,k=>ids.add(k));
 for(const f of second.features)for(const p of inView(f))for(const ring of p){
  visit(ring,(k,a,b)=>{if(ids.has(k)&&intersects([a,b]))shared.push([a,b]);});
 }
 assert(shared.length,'Missing surveyed frontier at '+box);
 const distance=lineIndex(shared);
 const crop=list=>fc(list.flatMap(inView).flatMap(p=>clip.intersection(p,window)).map(p=>shape(0,p)));
 const dry=crop([...first.features,...second.features]);
 const base=crop(world.features);
 const result=await command({'survey.json':dry,'base.json':base},'-erase base.json -explode',{precision:null});
 const retained=[];
 for(const f of result.features)for(const p of polygons(f.geometry)){
  const r=p[0];
  if(!within(r,[w+1e-8,s+1e-8,e-1e-8,n-1e-8]))continue;
  // Exclude gaps continuing well past a tripoint on an unrelated
  // frontier. All vertices must be in a neighboring survey grid cell.
  if(!r.some(q=>distance(q)<.1)||r.some(q=>!Number.isFinite(distance(q))))continue;
  if(geographicAreaKm2(polygon(p))<.000001)continue;
  retained.push(p);
  repairs.push(bounds(r));
 }
 if(retained.length)display.faces.features.push({type:'Feature',properties:{f:-1},geometry:multi(retained)});
}

// The early Gambia overlay was a series of angular clips of the
// protectorate. Keep the post-convention outline (25532) untouched.
// Before then use the actual islands and small stretches of the river.
// https://gambia.actionaid.org/sites/gambia/files/publications/Historical%20Dictionary%20of%20the%20Gambia.pdf#page=19
// https://gambia.actionaid.org/sites/gambia/files/publications/A%20Political%20History%20of%20The%20Gambia-1816-1994.pdf#page=26
export function alignGambia(display,gambia,districts,repairs,extra){
 const parts=(fc,code)=>polygons(fc.features.find(f=>f.properties.id===code).geometry);
 const edit=editHistoricalEdges(display,repairs,extra);
 for(let id=23760;id<=23774;id++)for(const p of [...edit.parts(id)])edit.move(id,p,-1);
 const settlements=[];
 function add(id,from,polys){
  edit.parts(id).push(...polys);
  const reach=bounds(polys.flatMap(p=>p[0]));
  repairs.push(reach);
  settlements.push({id,from,reach});
 }
 add(23761,1816,parts(gambia,'GM01')); // St Mary's Island
 add(23760,1823,parts(districts,'GM0402')); // MacCarthy Island

 // Ceded Mile, from Jinnak Creek to Jokadu Creek. Follow the survey
 // on the river, with an approximate one-mile offset on the land side.
 const [[north]]=parts(gambia,'GM06');
 const creek=[-16.53371,13.508262],jokadu=[-16.208028,13.415568];
 const shore=cut(north,creek,jokadu);
 const mile=[...shore,[-16.2178,13.4266],[-16.2494,13.3959],[-16.2602,13.3881],[-16.2888,13.3719],
  [-16.3074,13.3568],[-16.3305,13.3624],[-16.3484,13.3581],[-16.3818,13.35],[-16.405,13.345],
  [-16.4189,13.3501],[-16.4333,13.361],[-16.457,13.371],[-16.4803,13.3784],[-16.4682,13.3903],
  [-16.462,13.4121],[-16.4632,13.4274],[-16.4716,13.4517],[-16.4947,13.4773],[-16.515,13.485],
  [-16.5256,13.4953],[-16.5194,13.5138],creek];
 const inside=landIndex([north]);
 assert(mile.slice(shore.length,-1).every(inside));
 // The small French trading post at Albreda was exchanged in 1857.
 // Its inland extent is approximate. Keep its shore in both periods.
 // https://whc.unesco.org/uploads/nominations/761rev.pdf#page=5
 const west=[-16.390557,13.331183],east=[-16.384185,13.333674];
 const albreda=[east,[-16.3856,13.3357],[-16.3898,13.3345],west];
 add(23762,1826,[[[...cut(mile,east,west),...albreda.slice(0,-1).reverse()]]]);
 add(23771,1857,[[[...cut(mile,west,east),...albreda.slice(1)]]]);

 // Kanifing is the successor to Kombo St Mary. Generalize the
 // intermediate acquisition at Cape St Mary and keep the complete
 // municipal footprint after 1853. The inland divide cancels exactly.
 const [[kombo],...islets]=parts(gambia,'GM05');
 const point=[-16.690078,13.476876],oyster=[-16.601226,13.421197];
 const divide=[point,[-16.685,13.462],[-16.6758,13.4484],[-16.659,13.443],[-16.631,13.4291],oyster];
 const first=[...cut(kombo,oyster,point),...divide.slice(1)];
 const rest=[...cut(kombo,point,oyster),...divide.slice(0,-1).reverse()];
 const open=new Set(),toggle=k=>{if(!open.delete(k))open.add(k);};
 for(const ring of [kombo,first,rest])visit(ring,toggle);
 assert.equal(open.size,0,'Kombo must follow the Kanifing shore');
 add(23763,1840,[[first],...islets.filter(p=>p[0][0][0]>point[0])]);
 add(23770,1853,[[rest],...islets.filter(p=>p[0][0][0]<=point[0])]);
 dissolveJoinedPieces(edit,23763,[-16.725,13.44,-16.625,13.49]);
 edit.finish();
 return settlements;
}

export function gambiaDates(data,settlements){
 const frame=year=>data.configs[data.years[year].config];
 const source=frame(1820),original=source.units[source.face[23761]];
 if(frame(1823)===frame(1822))data.years[1823].config=data.configs.push(structuredClone(frame(1822)))-1;
 for(let year=1816;year<1889;year++){
  const {face,units}=frame(year);
  let i=units.findIndex(u=>u.key==='gambia');
  if(i<0)i=units.push({...original})-1;
  face.fill(-1,23760,23775);
  const extents=[];
  for(const {id,from,reach} of settlements)if(year>=from){
   face[id]=i;extents.push(...reach);
  }
  units[i].label=[-16.586,13.455];
  units[i].bounds=bounds(extents);
 }
 const start=data.events[1820].find(e=>e.name===original.name);
 if(start){
  data.events[1820]=data.events[1820].filter(e=>e!==start);
  (data.events[1816]??=[]).push({...start,when:'1816'});
 }
}

export function alignRiverSettlements(display,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 // At the Mano, the older line cut back through territory appearing
 // on either side, leaving gray triangles inside the same bank.
 // https://library.law.fsu.edu/Digital-Collections/LimitsinSeas/pdf/ibs129.pdf
 joinDatedPieces(edit,[23720,23726,23743,23746,23747,23748,23749,23751,23753,23755,23756,23759],
  23727,[-10.8,7.6,-10.26,8.51]);
 joinDatedPieces(edit,[23749],23727,[-10.98,7.55,-10.8,7.62]);
 edit.finish();
}
