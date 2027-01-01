import assert from 'node:assert/strict';
import {polygons} from './geo-index.mjs';
import {same,bounds,editHistoricalEdges,joinDatedPieces,contours,cut,visit,line} from './empire-edges.mjs';

const arc=(data,id)=>data.arcs.features.find(e=>e.properties.a===id).geometry.coordinates;
const lines=(borders,pair)=>borders.features.filter(e=>e.properties.pair===pair).map(e=>e.geometry.coordinates.slice());
const land=(borders,pair)=>lines(borders,pair).sort((a,b)=>b.length-a.length)[0];
const join=(...paths)=>paths.flatMap((r,i)=>{
 if(i)assert(same(paths[i-1].at(-1),r[0]),'Gap at '+r[0]);
 return i?r.slice(1):r;
});
const contains=([x,y,X,Y],[a,b])=>a>=x&&a<=X&&b>=y&&b<=Y;
function trimWater(display,repairs,test){
 for(const f of display.water.features){
  const source=polygons(f.geometry);
  const keep=source.filter(([r])=>{
   if(!test(r))return true;
   repairs.push(bounds(r));return false;
  });
  if(keep.length<source.length)f.geometry={type:'MultiPolygon',coordinates:keep};
 }
}

// Extend the last Limpopo segment to the exact junction with Mozambique.
// The dated division within South Africa and both coast pieces all end here.
function tripoint(data,south,repairs,east){
 const old=[31.2860324,-22.4026321],fork=[31.287087,-22.404361];
 // The final two survey segments also bound the end of the Limpopo.
 // Three independently traced endpoints otherwise cross each other here.
 assert(same(east.at(-1),fork));
 const end=east.splice(-2),tip=east.at(-1);
 assert(same(tip,[31.288819,-22.40646]));
 const update=path=>{
  for(let i=path.length-1;i>=0;i--){
   if(same(path[i],fork)||same(path[i],[31.290154,-22.407214])){path.splice(i,1);continue;}
   if(!same(path[i],old))continue;
   const west=[31.277248,-22.38823];
   if(same(path[i+1]||[],west))path.splice(i,1,tip,...end);
   else if(same(path[i-1]||[],west))path.splice(i,1,...end.slice().reverse(),tip);
   else path[i]=tip;
  }
 };
 for(const f of south.faces.features)if([23470,23648].includes(f.properties.f))for(const r of polygons(f.geometry).flat())update(r);
 for(const e of south.arcs.features)if(e.geometry&&e.geometry.coordinates.some(q=>same(q,old))){
  update(e.geometry.coordinates);
  repairs.push(e.geometry.coordinates);
 }
 update(data.faces.features[23647].geometry.coordinates[0]);
 update(arc(data,41546));
 repairs.push([old,tip]);
}

// Rhodesia, Northern Rhodesia and Nyasaland already use the later colonial
// footprints in the timeline. Follow the atlas's shared international arcs
// instead of tracing separate generalizations on either side of a frontier.
export function alignRhodesia(data,south,east,borders,modern,repairs,extra){
 const mozambique=land(borders,'MOZ-ZWE').reverse();
 tripoint(data,south,repairs,mozambique);
 const replaced=new Set(data.coasts.flatMap(entry=>entry.faces));
 const inland=data.arcs.features.filter(({properties:{l,r}})=>!replaced.has(l)&&!replaced.has(r));
 const display={faces:{features:[...data.faces.features.filter(f=>!replaced.has(f.properties.f)),...east.faces.features]},
  arcs:{features:[...inland,...east.arcs.features]}};
 const {parts,replace,finish}=editHistoricalEdges(display,repairs,extra);
 const southern=parts(23647)[0],junction=arc(data,41528)[0];
 const [west,eastBank,channel]=lines(borders,'ZMB-ZWE');
 assert(same(eastBank[0],mozambique[0]));
 west[west.length-1]=junction;
 const zambezi=[...eastBank,...channel,...west];
 replace(23647,southern,[[join(cut(southern[0],mozambique.at(-1),junction),zambezi.slice().reverse(),mozambique)]]);

 const [north,...small]=contours(modern.zambia);
 const angola=land(borders,'AGO-ZMB'),congo=land(borders,'COD-ZMB').reverse();
 // Both source files include the same tiny three-country fork. Stop
 // at its common branch, rather than tracing the spur out and back.
 while(same(angola.at(-2),congo[1])){angola.pop();congo.shift();}
 const start=[25.260221,-17.793485],caprivi=[23.468616,-17.631735],lake=[30.520019,-8.300621];
 const tanganyika=land(borders,'TZA-ZMB'),nyasa=land(borders,'MWI-ZMB');
 // At three-way junctions the survey lines have short overlapping
 // tails. End each at the matching vertex of the neighboring border.
 const moz=land(borders,'MOZ-ZMB');
 const fork=[30.422398,-15.618543];
 // The last eight segments above the Mozambique junction double as
 // the southern edge of Northern Rhodesia. Share them with Nyasaland
 // up to the actual bend, or the diagonal starts 3.7 km too far west.
 const bend=[33.24118,-13.998672],bank=[33.242895,-13.998712];
 const lip=cut(moz,nyasa[0],bend);
 assert.equal(lip.length,9);
 nyasa.unshift(...lip.slice(1).reverse());
 const lower=join(cut(moz,bend,[30.418735,-15.618017]),
  [[30.418735,-15.618017],fork],cut(mozambique,mozambique[0],fork).reverse());
 nyasa.splice(-3,2);
 const lakeShore=cut(north[0],tanganyika[0],lake).reverse();
 const riverMouth=[31.181677,-8.600311];
 lakeShore.splice(-9,9,riverMouth,tanganyika[0]);
 const northern=join(zambezi,[junction,...cut(north[0],caprivi,start).reverse(),angola[0]],angola,
  cut(congo,angola.at(-1),lake),lakeShore,tanganyika,nyasa.slice().reverse(),lower);
 const zambia=parts(23709);
 replace(23709,zambia[0],[[northern,...north.slice(1)],...small]);

 const [main,...islands]=contours(modern.malawi);
 const malawi=land(borders,'MWI-TZA');
 const mainland=join(nyasa,malawi,cut(main[0],bank,malawi.at(-1)).reverse(),[bank,bend]);
 replace(23711,parts(23711)[0],[[mainland,...main.slice(1)]]);
 // Likoma and Chizumulu retain their historical IDs.
 for(const id of [23712,23713]){
  const old=parts(id)[0],[[w,s],[e,n]]=bounds(old[0]);
  const i=islands.findIndex(([r])=>r.every(p=>contains([w,s,e,n],p)));
  assert(i>=0,'Missing Nyasaland island');
  replace(id,old,islands.splice(i,1));
  repairs.push([[w,s],[e,n]]);
 }
 parts(23711).push(...islands);
 for(const p of islands)repairs.push(bounds(p[0]));

 // Continue onto Tanganyika along Lake Nyasa and down the Ruvuma.
 // The old shoreline grid cut two gaps at the mouth of the river.
 const tz=parts(23710).find(([r])=>r.some(q=>same(q,tanganyika[0])));
 const end=[40.352627,-10.399097];
 const modernShore=cut(contours(modern.tanzania)[0][0],malawi.at(-1),end);
 const perimeter=join(tanganyika,malawi,modernShore,cut(tz[0],end,riverMouth),[riverMouth,tanganyika[0]]);
 const fringe=[33.88,-11.5,34.961,-9.4];
 const delta=[40.34,-10.44,40.36,-10.402];
 const holes=tz.slice(1).filter(r=>!r.every(q=>contains(fringe,q))&&!r.every(q=>contains(delta,q)));
 repairs.push(bounds(modernShore),[[34.33,-11.78],end]);
 replace(23710,tz,[[perimeter,...holes]]);
 trimWater(east,repairs,r=>r.every(q=>contains([31.18,-11.46,34.95,-8.51],q)));
 finish();
}

// South Africa's coastal mesh includes the inside of both enclaves. In the
// old mesh that edge was treated as a coastline. Share it with its neighbor.
function swaziBorder(south,edit,modern){
 const a=[32.133808,-26.840117],b=[31.97409,-25.953936];
 const next=new Map(),outer=[];
 for(const {geometry,properties:{l,r}} of south.arcs.features){
  if(!geometry||r>=0)continue;
  const path=geometry.coordinates;
  if(same(path[0],path.at(-1)))continue;
  const i=path.findIndex(q=>same(q,a)),j=path.findIndex(q=>same(q,b));
  const stroke=path.slice(Math.max(i,0),j<0?undefined:j+1);
  if(stroke.length>1)next.set(String(stroke[0]),{id:l,stroke});
 }
 const ids=new Set();
 for(let p=a;!same(p,b);){
  const step=next.get(String(p));assert(step,'Missing Swaziland frontier at '+p);
  next.delete(String(p));ids.add(step.id);
  outer.push(...step.stroke.slice(0,-1));p=step.stroke.at(-1);
 }
 const fringe=[30.75,-27.33,32.13,-25.70];
 for(const id of ids){
  for(const poly of [...edit.parts(id)]){
   if(id===23583&&poly[0].length===6&&poly[0].every(q=>contains(fringe,q))&&
    poly[0].some(q=>same(q,[30.8917508,-26.8026983])||same(q,[31.157043,-27.205573]))){
    edit.replace(id,poly,[]);
    continue;
   }
   const keep=poly.filter((r,i)=>!i||!r.every(q=>contains(fringe,q)));
   if(keep.length<poly.length)edit.replace(id,poly,[keep]);
  }
 }
 const eastern=cut(contours(modern)[0][0],a,b);
 assert(eastern.length===25);
 edit.replace(23671,edit.parts(23671)[0],[[[...outer,...eastern.reverse()]]]);
}

function nearest(path,q){
 // The nearest vertex is across a hairpin here. Meet the first bank.
 if(same(q,[27.014454,-29.641704]))return [27.01125,-29.65058];
 let at=0,d=Infinity;
 for(let i=0;i<path.length-1;i++){
  const v=(path[i][0]-q[0])**2+(path[i][1]-q[1])**2;
  if(v<d){at=i;d=v;}
 }
 assert(d<.001);
 return path[at];
}
function basutoland(south,edit,modern){
 const edge=contours(modern)[0][0].reverse();
 const region=[26.92,-30.74,29.51,-28.49];
 const strokes=[];
 for(const {geometry,properties:{l,r}} of south.arcs.features){
  if(!geometry||r>=0||!geometry.coordinates.every(q=>contains(region,q)))continue;
  const path=geometry.coordinates;
  if(!same(path[0],path.at(-1)))strokes.push({l,path});
 }
 // Join touching runs within the same historical cell. A tiny double
 // junction at the old clip line must be crossed once, not twice.
 for(const record of strokes){
  let next;
  while((next=strokes.find(e=>e!==record&&e.path.length&&record.path.length&&e.l===record.l&&same(record.path.at(-1),e.path[0])))){
   record.path=[...record.path,...next.path.slice(1)];next.path=[];
  }
 }
 const moves=new Map(),changes=new Map(),touched=new Set();
 for(const {l,path} of strokes){
  if(!path.length)continue;
  touched.add(l);
  const a=nearest(edge,path[0]),b=nearest(edge,path.at(-1));
  moves.set(String(path[0]),a);moves.set(String(path.at(-1)),b);
  const fixed=cut(edge,a,b);
  assert(fixed.length>1&&fixed.length<1200);
  for(let i=1;i<path.length;i++){
   changes.set(path[i-1]+'/'+path[i],i===1?fixed.slice(0,-1):[]);
   changes.set(path[i]+'/'+path[i-1],i===path.length-1?fixed.slice(1).reverse():[]);
  }
 }
 function revise(r){
  const points=[];
  for(let i=1;i<r.length;i++){
   const p=r[i-1],sub=changes.get(p+'/'+r[i]);
   if(sub)points.push(...sub);
   else points.push(moves.get(String(p))||p);
  }
  points.push(points[0]);
  return points;
 }
 for(const id of touched){
  for(const poly of [...edit.parts(id)]){
   if(!poly.some(r=>r.some(q=>moves.has(String(q)))))continue;
   const keep=poly.filter((r,i)=>!i||!r.every(q=>contains(region,q)));
   edit.replace(id,poly,[keep.map(revise)]);
  }
 }
 edit.replace(23544,edit.parts(23544)[0],[[edge.slice().reverse()]]);
}
export function alignSouthAfrica(data,south,bechuanaland,modern,repairs,extra){
 // The old Botswana junction doubled back north along the Namibian
 // meridian before following the same line south.
 const old=[19.9988695,-24.7787711];
 const trim=path=>{const i=path.findIndex(q=>same(q,old));if(i>=0)path.splice(i,1);};
 const meridian=[...south.arcs.features,...bechuanaland].find(f=>f.geometry&&f.geometry.coordinates.some(q=>same(q,old)));
 assert(meridian.properties.l===23519&&meridian.properties.r<0);
 repairs.push(meridian.geometry.coordinates.slice());
 trim(meridian.geometry.coordinates);
 for(const ring of polygons(south.faces.features.find(f=>f.properties.f===23519).geometry).flat())trim(ring);
 const ids=[23544,23671];
 const display={faces:{features:[...south.faces.features,...ids.map(i=>data.faces.features[i])]},
  arcs:{features:[...south.arcs.features,...data.arcs.features.filter(f=>f.properties.a===41588)]}};
 const edit=editHistoricalEdges(display,repairs,extra);
 basutoland(south,edit,modern.lesotho);
 swaziBorder(south,edit,modern.eswatini);
 edit.finish();
 // These are inland clipping strips, including the two dry stretches on
 // the way to the ocean. Keep the masks at the actual coast.
 const inland=[[26.92,-30.74,29.51,-28.49],[30.75,-27.4,32.9,-22.4],[16.48,-29.1,20.1,-24.7]];
 trimWater(south,repairs,r=>inland.some(b=>r.every(q=>contains(b,q))));
}

// The East Africa package stops inside Lake Victoria. Its grid edge used
// to connect the shore across the lake, and Uganda's inland cell extended
// all the way down to that grid. Follow the three banks and their islands.
export function alignVictoria(data,east,sudan,modern,repairs,extra){
 const ug=23413,ke=23411,tz=23710;
 const display={faces:{features:[data.faces.features[ug],...east.faces.features]},
  arcs:{features:[data.arcs.features.find(f=>f.properties.a===40962),...east.arcs.features]}};
 const edit=editHistoricalEdges(display,repairs,extra);
 const [uganda,...islands]=contours(modern.uganda);
 const [kenya,...eastIslands]=contours(modern.kenya);
 const [tanzania]=contours(modern.tanzania);
 const southWest=[30.501007,-1.064551],bay=[31.785344,-.997498],eastBank=[34.009861,.241014];
 const junction=[34.325651,-1.19295],cape=[34.08284,-1.035027];
 const joinWest=[30.839543,3.490202],joinEast=[33.977078,4.219692];
 const west=[30.860674,3.481829],eastEnd=[34.038696,4.187683];
 const oldNorth=arc(data,40892);
 const lake=uganda[0].map(q=>Math.abs(q[0]-bay[0])<1e-7&&Math.abs(q[1]-bay[1])<1e-7?bay:q);
 const westSide=cut(lake,southWest,bay),eastSide=cut(lake,eastBank,eastEnd);
 const bank=join([joinWest,west],cut(lake,west,southWest),westSide,cut(lake,bay,eastBank),eastSide,[eastEnd,joinEast],oldNorth);
 edit.replace(ug,edit.parts(ug)[0],[[bank,...uganda.slice(1)],...islands]);
 for(const p of islands)repairs.push(bounds(p[0]));

 const k=edit.parts(ke).find(([r])=>r.some(q=>same(q,joinEast)));
 const corner=[34.275822,-1.129923];
 const landLine=join(cut(kenya[0],cape,corner),[corner,junction]);
 const keShore=join([joinEast,eastEnd],eastSide.slice().reverse(),cut(kenya[0],eastBank,cape),landLine,cut(k[0],junction,joinEast));
 const holes=(p,b)=>p.slice(1).filter(r=>!r.every(q=>contains(b,q)));
 edit.replace(ke,k,[[keShore,...holes(k,[34.64,1.17,34.66,1.19])]]);
 // Preserve the dates on the Lake Victoria islands and the changes at
 // Kilimanjaro. Remove only the clipped lake fragments from that cell.
 const gulf=[33.88,-1.1,34.86,.13];
 for(const p of [...edit.parts(23981)])if(p[0].every(q=>contains(gulf,q)))edit.move(23981,p,-1);
 for(const p of eastIslands)if(p[0].every(q=>contains(gulf,q))){
  edit.parts(23981).push(p);repairs.push(bounds(p[0]));
 }
 const z=edit.parts(tz).find(([r])=>r.some(q=>same(q,junction)));
 const tzShore=join(landLine.slice().reverse(),[cape,[34.078999,-1.032802],[34.078516,-1.032523]],
  cut(tanzania[0],[34.078516,-1.032523],bay),westSide.slice().reverse(),cut(z[0],southWest,junction));
 edit.replace(tz,z,[[tzShore,...holes(z,[30.50,-1.08,30.55,-1.06])]]);
 turkana(edit,repairs);
 natron(edit,east,kenya[0],tanzania[0],repairs);
 trimWater(east,repairs,r=>r.every(q=>contains([30.4,-1.08,35.28,4.21],q)));
 edit.finish();

 // The Sudan side lives in a separate coastal file. These land stretches
 // were classified as ocean on each side, even where both paths agreed.
 const adjacent=new Map();
 const southEdges=[...east.arcs.features,...extra].filter(e=>e.geometry&&
  [ke,23410,23412].includes(e.properties.l)&&e.properties.r<0);
 for(const edge of southEdges)visit(edge.geometry.coordinates,k=>adjacent.set(k,edge.properties.l));
 visit(oldNorth,k=>adjacent.set(k,ug));
 const matched=new Set();
 for(const edge of sudan.arcs.features){
  if(edge.properties.l!==23401||edge.properties.r>=0)continue;
  split(edge,k=>{
   const id=adjacent.get(k);
   if(id!==undefined)matched.add(k);
   return id??-1;
  });
 }
 for(const edge of southEdges)split(edge,k=>matched.has(k)?null:-1);
 function split(edge,owner){
  const runs=[];let run,changed=false;
  visit(edge.geometry.coordinates,(k,p,q)=>{
   const id=owner(k);
   if(id!==-1)changed=true;
   if(id===null){run=null;return;}
   if(!run||run.properties.r!==id){
    run=line(edge.properties.l,id,[p]);runs.push(run);
   }
   run.geometry.coordinates.push(q);
  });
  if(!changed)return;
  repairs.push(edge.geometry.coordinates);
  // Keep the original object in its existing tile slot.
  if(runs.length)Object.assign(edge,runs.shift());else edge.geometry=null;
  extra.push(...runs);
 }
}

// West of Lake Turkana, coastal refinement followed the modern Kenya
// perimeter beyond the end of the historical Sudan line. Its rectangular
// return path overlapped two parts of Sudan. Keep the dated junction and
// the smaller cell on the shore, attaching both to Sudan's existing arc.
function turkana(edit,repairs){
 const id=23411,coast=23410;
 const a=[35.942688,4.603271],end=[35.856536,4.619603];
 const west=[35.877845,4.619513],tip=[35.920835,4.619332];
 const part=edit.parts(id).find(([r])=>r.some(q=>same(q,end)));
 const wedge=part.find(r=>r.some(q=>same(q,tip)));
 const shore=cut(wedge,tip,west);
 const main=[...cut(part[0],end,a),...shore,end];
 const small=edit.parts(coast).find(([r])=>r.some(q=>same(q,tip)));
 edit.replace(coast,small,[[[...shore.slice().reverse(),west]]]);
 edit.replace(id,part,[[main,...part.slice(1).filter(r=>r!==wedge)]]);
 repairs.push(bounds(cut(part[0],a,end)),bounds(wedge));
 // A latitude-wide strip inside the lake survived the grid cleanup.
 const strip=edit.parts(coast).find(([r])=>r.every(q=>contains([36,4.44,36.21,4.45],q)));
 assert.equal(strip[0].length,5);
 edit.move(coast,strip,-1);
}

// The dated Kenya frontier is a straight line here. Clip it at the two
// intersections with the existing Natron shore, including the small tip
// in the Kenya file. The old mask stopped on a row of square cells.
function natron(edit,east,kenya,tanzania,repairs){
 const west=[35.844871,-2.041063],eastEnd=[36.488863,-2.400628];
 const left=[36.0079571856,-2.1321201627],right=[36.0991870942,-2.1830572583];
 const nw=[36.018893,-2.114056],ne=[36.034395,-2.122639];
 const north=[west,left,...cut(tanzania,[36.013836,-2.122252],nw),
  ...cut(kenya,nw,ne).slice(1),...cut(tanzania,ne,[36.090507,-2.17554]).slice(1),right,eastEnd];
 const south=[eastEnd,right,...cut(tanzania,[36.102734,-2.186129],[36.005594,-2.136087]),left,west];
 const lake=r=>r.every(q=>contains([35.91,-2.59,36.12,-2.1],q));
 for(const [id,path] of [[23411,north],[23710,south]]){
  const p=edit.parts(id).find(([r])=>r.some(q=>same(q,west)));
  const shore=join(path,cut(p[0],path.at(-1),path[0]));
  edit.replace(id,p,[[shore,...p.slice(1).filter(r=>!lake(r))]]);
  repairs.push(bounds(path));
 }
 trimWater(east,repairs,lake);
}

// Sudan and Egypt were processed separately. The lake was split into
// two disconnected holes, each with a flat end at the edge of the grid.
// Use the same present-day physical shoreline as the surrounding atlas
// and retain the Wadi Halfa salient on both banks.
export function alignNile(display,world,physical,repairs,extra){
 const {parts,replace,move,finish}=editHistoricalEdges(display,repairs,extra);
 const country=name=>contours({type:'FeatureCollection',features:world.features.filter(f=>f.properties.country===name)});
 const [[egypt]]=country('egypt'),[[sudan],...islets]=country('sudan');
 const w=[31.112912,21.994369],e=[31.521776,21.995403];
 const west=[31.364613,22.124795],east=[31.514017,22.186576];
 const left=[w,...cut(sudan,west,[31.306542,21.999977]).reverse()];
 const right=[...cut(sudan,[31.414436,22.000001],east).reverse(),e];
 const upper=join(left,cut(egypt,west,east),right);
 const lower=join(right.reverse(),cut(sudan,east,west),left.reverse());
 const square=r=>r.length===5&&r.every(q=>contains([30,10,33.81,10.66],q))&&
  r.every(q=>q.every(c=>Math.abs(20*c-Math.round(20*c))<1e-6));
 const lake=r=>r.every(q=>contains([31,21.59,33.2,24.1],q));
 for(const [id,path] of [[23400,upper],[23401,lower]]){
  const p=parts(id).find(([r])=>r.some(q=>same(q,w)));
  const coast=join(path,cut(p[0],path.at(-1),path[0]));
  const holes=p.slice(1);
  assert.equal(holes.filter(lake).length,1);
  assert.equal(holes.filter(square).length,id===23401?4:0);
  replace(id,p,[[coast,...holes.filter(r=>!lake(r)&&!square(r))]]);
  repairs.push(bounds(path));
 }
 for(const p of islets)if(lake(p[0]))parts(23401).push(p);
 // The four inland cells line up with the modern north/south Sudan
 // boundary. Neither a lake nor a historical frontier goes through them.
 trimWater(display,repairs,square);

 // The Red Sea clip left a detached headland and doubled back on itself
 // north of the junction with Eritrea. Restore the unbroken coast.
 const a=[38.459285,17.890744],b=[38.495159,18.05308];
 const start=[38.473704,17.919732];
 const p=parts(23401).find(([r])=>r.some(q=>same(q,a)));
 const old=cut(p[0],a,b),shore=[a,...cut(sudan,start,b)];
 replace(23401,p,[[join(shore,cut(p[0],b,a)),...p.slice(1)]]);
 const tip=parts(23401).find(([r])=>r.every(q=>contains([38.5,18.099,38.53,18.118],q)));
 assert.equal(tip[0].length,20);
 move(23401,tip,-1);
 repairs.push(bounds(old),bounds(shore));

 // Mukawwar is a real Red Sea island. Keep it whole, including
 // the strip that was clipped at the 37.25 degree grid line.
 const island=ring=>ring.every(q=>contains([37.21,20.7,37.34,20.87],q));
 const fragment=parts(23401).find(([r])=>island(r));
 const full=physical('SDN').find(([r])=>island(r));
 assert(fragment[0].length===13&&full[0].length===11);
 replace(23401,fragment,[full]);
 repairs.push(bounds(full[0]));
 finish();
}

// The coastal meshes divide the Sudan–Uganda line between two files.
// Retain the dated Kenya–Sudan line at Ilemi. At both ends of that
// line, continue on the matching vertices of the international survey.
export function alignSudan(data,sudan,east,world,borders,repairs,extra){
 const display={
  faces:{features:[...sudan.faces.features,...east.faces.features,data.faces.features[23413]]},
  arcs:{features:[...sudan.arcs.features,...east.arcs.features]}
 };
 const edit=editHistoricalEdges(display,repairs,extra);
 const perimeter=(...keys)=>contours({type:'FeatureCollection',features:world.features.filter(f=>keys.includes(f.properties.country))})[0][0];
 const border=perimeter('sudan','south-sudan');
 const west=[30.860674,3.481829],eastEnd=[34.038696,4.187683];
 const fork=[33.994107,4.225617],ilemi=[34.078157,4.319841];
 const north=land(borders,'SSD-UGA');
 assert.equal(north.length,1165);
 edit.splice(23413,[eastEnd,...north]);
 edit.splice(23411,[ilemi,fork,eastEnd]);
 const chad=land(borders,'SDN-TCD').reverse(),[ca,tail]=lines(borders,'CAF-SDN');
 const congo=land(borders,'COD-SSD').filter((p,i,r)=>!i||!same(p,r[i-1]));
 const westSide=join(cut(border,[24.000149,20.006587],chad[0]),chad,ca,
  [ca.at(-1),...cut(border,[24.232299,8.707188],[24.252218,8.682436]),tail.at(-1)],
  tail.reverse(),land(borders,'CAF-SSD'),congo,[congo.at(-1),west],north.reverse(),[fork,ilemi]);
 edit.splice(23401,westSide.filter((p,i)=>!i||!same(p,westSide[i-1])));
 const ethiopia=land(borders,'ETH-SSD').filter((p,i,r)=>!i||!same(p,r[i-1]));
 // The 1907 outer boundary follows the Kibish north, then turns
 // west near 5°25′. Fit that river to Ethiopia's survey, keeping the
 // interior Sudan–Kenya line and its historic endpoint at the lake.
 // https://library.law.fsu.edu/Digital-Collections/LimitsinSeas/pdf/ibs152.pdf#page=4
 const shore=[35.942688,4.603271],mouth=[35.920835,4.619332];
 const [survey]=world.features.filter(f=>f.properties.country==='ethiopia').flatMap(f=>polygons(f.geometry))
  .find(([r])=>r.some(p=>same(p,shore)));
 const kibish=cut(survey,ethiopia[0],shore).reverse();
 edit.splice(23401,join([mouth,shore],kibish,ethiopia,
  cut(border,ethiopia.at(-1),[38.473704,17.919732])));

 // The two coastal clips met inland of the shared Red Sea headland.
 // Continue both fills and their common line to the actual beach.
 const egypt=perimeter('egypt'),cape=[36.879903,21.999345],inland=[36.184592,21.995609];
 edit.splice(23401,[...cut(border,[36.870408,21.897929],cape),inland]);
 edit.splice(23400,[inland,cape,...cut(egypt,[36.883573,21.999346],[36.905579,22.053106])]);
 edit.finish();
}

// Between Mandera and the sea, a post-1920 strip stopped at an older
// generalized frontier. Its west side is the existing dated boundary.
// Keep that side and the acquisition dates of the small northern cells.
export function alignKenyaCoast(display,kenya,tanzania,borders,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const [[shore],...islands]=contours(kenya);
 const somalia=land(borders,'KEN-SOM').reverse(),ethiopia=land(borders,'ETH-KEN').reverse();
 const end=[41.800121,3.959616];
 // One offshore edge doubled back more than 2 km into dry land just
 // before the Kenya–Somalia junction. Keep both ends of the real bend.
 const coast=cut(shore,[41.497925,-1.695312],somalia[0]);
 assert(same(coast.at(-3),[41.509704,-1.661916]));
 coast.splice(-3,1);
 edit.splice(23952,join(coast,somalia,
  cut(ethiopia,somalia.at(-1),end),[end,[41.8,3.9597975],[41.8,3.9564723]]));
 edit.splice(23961,[[41.7150232,3.9919544],
  ...cut(shore,[41.713421,3.988216],[41.652221,3.973616]),[41.651831,3.9737319]]);
 // At Vanga the clip ran inland to a grid edge on both sides.
 // Meet at the river mouth and use each country's own bank.
 const [[south]]=contours(tanzania);
 const bend=[37.910791,-3.755997],mouth=[39.192777,-4.67402];
 const path=[bend,...cut(land(borders,'KEN-TZA'),[37.9202,-3.769076],mouth)];
 edit.splice(23411,join(path,cut(shore,mouth,[39.252319,-4.574585])));
 edit.splice(23710,join(cut(south,[39.171916,-4.751044],mouth),path.reverse()));
 const offVanga=islands.filter(([r])=>r.every(q=>contains([39.16,-4.69,39.256,-4.563],q)));
 assert.equal(offVanga.length,6);
 for(const p of offVanga){
  edit.parts(23411).push(p);repairs.push(bounds(p[0]));
 }
 edit.finish();
}

// The modern political boundary and the historical administrative
// boundary are different. Mixing them left Bir Tawil out of both fills.
// In 1902 the administration of Bir Tawil passed to Egypt and that of
// Halaib to Sudan. Keep the earlier parallel, the 1899 Wadi Halfa
// salient and the existing Red Sea coast. The new interior line comes
// from the atlas's retained Sudan ADM0 survey, tied to those junctions.
// https://library.law.fsu.edu/Digital-Collections/LimitsinSeas/pdf/ibs018.pdf#page=4
export function alignRedSea(display,data,survey,repairs,extra){
 const egypt=23400,sudan=23401;
 const bir=data.configs[0].face.length,halaib=bir+1;
 assert(bir>=data.faces.features.length+2);
 for(const f of [bir,halaib]){
  display.faces.features.push({type:'Feature',properties:{f},geometry:{type:'MultiPolygon',coordinates:[]}});
 }
 const {parts,replace,splice,finish}=editHistoricalEdges(display,repairs,extra);
 const west=[33.181136,21.995409],apex=[34.084179,21.995454];
 const cape=[36.879903,21.999345],tip=[35.62743,23.147108];
 const land=parts(egypt).find(([r])=>r.some(p=>same(p,west)));
 const [main]=land;
 // A small inlet on the transferred coast was a separate hole in
 // Egypt. Follow its two inner vertices, matching the neutral shore.
 // Leaving it with the old owner would outline a loop inside Halaib.
 const inlet=land.find(r=>r.length===5&&same(r[0],[36.427515,22.4228924]));
 assert(inlet);
 replace(egypt,land,[land.filter(r=>r!==inlet)]);
 const coast=[...cut(main,cape,[36.427207,22.412401]),...inlet.slice(2,4),
  ...cut(main,[36.430643,22.425316],tip)];
 const parallel=cut(main,apex,cape);
 const [reference]=polygons(survey.features[0].geometry).find(([r])=>r.some(([x,y])=>x<34&&y>21.7));
 const path=reference.map(q=>q.map(v=>Math.round(v*1e6)/1e6));
 const north=[tip,...cut(path,[35.618142,23.142007],[34.103344,22.059247]),apex];
 const south=[apex,...cut(path,[34.059172,21.933625],[33.256455,21.934104]),west];
 splice(egypt,[west,...north.slice().reverse()]);
 splice(sudan,join(parallel.slice().reverse(),south));
 parts(bir).push([[west,apex,...south.slice(1)]]);
 parts(halaib).push([join(parallel,coast,north)]);
 finish();
 const changed=new Set();
 for(const [year,{config}] of Object.entries(data.years)){
  const {units,face}=data.configs[config];
  const neighbors=+year<1902?[sudan,egypt]:[egypt,sudan];
  const next=neighbors.map(id=>face[id]);
  if(changed.has(config)){
   assert.deepEqual(face.slice(bir,halaib+1),next);
   continue;
  }
  changed.add(config);
  assert.equal(face.length,bir);
  face.push(...next);
  if(+year>=1902){
   if(face[egypt]>=0)units[face[egypt]].bounds[0][1]=bounds(south)[0][1];
   if(face[sudan]>=0)units[face[sudan]].bounds[1][1]=bounds(north)[1][1];
  }
 }
}

// The 1900 and 1908 outlines left isolated strips on the Dawa and
// the ridges west of Moyale. The protectorate has the same mapped
// frontage here as the colony. Retain the original Ilemi junction.
// https://library.law.fsu.edu/Digital-Collections/LimitsinSeas/pdf/ibs152.pdf#page=4
export function alignProtectorate(display,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 joinDatedPieces(edit,[23410,23412,23960,23961,23952],23411,[36,3.1,42,4.5]);
 // Keep Lamu, the islands and the seaward ends of the surveyed line
 // attached to the coastal strip while the protectorate is active.
 joinDatedPieces(edit,[23952],23411,[39,-5,42,4]);
 edit.finish();
}

// On one side of the lower Orange, the physical mesh follows the river.
// On the other, successive clips alternated between taking and dropping
// its bends. Keep each on the Cape side, preserving the other enclaves.
// https://library.law.fsu.edu/Digital-Collections/LimitsinSeas/pdf/ibs125.pdf
export function alignCapeRivers(display,bechuanaland,repairs,extra){
 const arcs={features:[...display.arcs.features,...bechuanaland]};
 const edit=editHistoricalEdges({faces:display.faces,arcs},repairs,extra);
 joinDatedPieces(edit,[23470,23474,23495,23498,23501,23502,23503,23504,23505,23512,23517,23520,23626],
  23459,[16.35,-29.1,20.01,-27.9]);
 // The same coarse join crossed Cape Point and the south coast.
 joinDatedPieces(edit,[23470,23474,23475],23456,[17.75,-34.91,25.8,-32.65]);
 // The 1881 convention ran down the Limpopo. Transvaal fragments
 // along the bank must disappear and return with the mainland. Nothing
 // south of the river is assigned to Rhodesia by this repair.
 // https://library.law.fsu.edu/Digital-Collections/LimitsinSeas/pdf/ibs117.pdf
 joinDatedPieces(edit,[23488,23502,23563,23648,23649,23655],23583,[28,-25.8,32.1,-22]);
 joinDatedPieces(edit,[23549,23519],23583,[25.36,-26.2,29.5,-22]);
 edit.finish();
}
