import assert from 'node:assert/strict';
import {polygons,landIndex,lineIndex,metres} from './geo-index.mjs';
import {geographicAreaKm2} from './geographic-area.mjs';
import {insidePoint} from './canadian-land.mjs';
import {closeCoastalHoles} from './empire-grid.mjs';
import {bounds,contours,cut,editHistoricalEdges,same,visit,within} from './empire-edges.mjs';

// The inland posts in the early global grid are symbols several dozen
// kilometres across. Give their cells the surrounding land's chronology.
// In particular this preserves Oregon Country, BC and the later Dominion.
export function restorePostLand(data){
 const neighbors=[
  [1302,[1269,1296,1297,1300,1301,1303,1304,1305,1306,1307,1321,1329,1330,1331,1654,2910]],
  [1336,[1299,1315,1316,1333]],
  [1551,[1317,1318,1319,1320]],
  [1352,[1327,1332]]
 ];
 for(const c of data.configs){
  const unit=c.units.find(u=>u.key==='british-north-america');
  if(!unit)continue;
  for(const [neighbor,ids] of neighbors)for(const id of ids){
   if(c.units[c.face[id]]===unit)c.face[id]=c.face[neighbor];
  }
  // A small clipped piece on the Lake Athabasca shore.
  if(c.units[c.face[25874]]===unit)c.face[25874]=c.face[1197];
  // Keep the territory label on land that still belongs to it.
  if(unit.label[0]<-110&&unit.label[0]>-120){
   const anchor=c.units[c.face[930]]===unit?1763:1805;
   unit.label=data.configs[data.years[anchor].config].units.find(u=>u.key===unit.key).label;
  }
 }
}

// The colonial grid uses detached cells for inland posts. Several cross
// survey lines or share a face ID with a real colony. Split only those
// rings, after the Canada survey, leaving every physical vertex in place.
export function restoreEasternPostLand(data,repairs){
 const {configs,years}=data;
 const changed=new Map(),splits=new Map();
 // First frame in which each detached group joins the surrounding land.
 // The Michigan and Niagara grid footprints never form part of a larger
 // British holding on the US side. Keep the surveyed river islands separate.
 const whole=[
  [1763,[632,695,723]],
  [1769,[520,522,526,633,637,657,658]],
  [Infinity,[648,649,650,652,940,1185]],
  // The same symbols continue on the opposite shore after the survey
  // splits them. Retain Niagara and York from the 1805 belt of settlement,
  // the Detroit bank from 1815 and the later Canadian territorial series.
  [1805,[668,1160,1163,1165,1178,1179,1184,8776,8777,8779,10228,10229,10232,10233,10234,10239,10960,11219,11222,11224,11242]],
  [1815,[654,655,8754,8756,8762,8763,8764,8765,8766,8767,11226,11229,11230,11248,25619]],
  [1866,[1159,1161,10247,10253]]
 ];
 const pieces=[
  // Appalachian frontier, Connecticut River and the Mohawk valley.
  [1763,[95],[-83.54,34.67,-83.07,35.01]],
  [1763,[95,623],[-72.27,44.18,-71.76,44.52]],
  [1769,[95],[-81.56,36.73,-81.09,37.07]],
  [1763,[95],[-79.2,39.96,-78.7,40.3]],
  [1763,[95],[-77.77,40.8,-77.27,41.14]],
  [1763,[630],[-79.88,38.86,-79.4,39.2]],
  [1763,[629],[-79.79,40.22,-79.3,40.55]],
  [1763,[629,643],[-75.72,43.01,-75.21,43.35]],
  [1769,[89,707],[-80.16,40.16,-79.66,40.49]],
  // Upper St Lawrence, Wabash and Maumee.
  [1769,[625,672],[-76.4,43.95,-75.35,44.77]],
  [1769,[678],[-75.438,44.754,-75.428,44.763]],
  [Infinity,[707],[-87.15,40.22,-86.65,40.55]],
  [Infinity,[10],[-85.54,40.93,-85.03,41.27]],
  [1853,[8790],[-77.35,46.15,-76.83,46.49]],
  [1805,[8602],[-79.14,43.19,-79.07,43.22]],
  // North-channel fragments share IDs with earlier southern Ontario.
  [1866,[1163,1165,8765,10233],[-84.8,45.87,-83.21,47.13]]
 ];
 const transfers=[];
 for(const [until,ids] of whole)for(const id of ids)changed.set(id,{id,until});
 for(const [until,ids,box] of pieces)for(const id of ids){
  const key=id+'/'+until;
  if(!splits.has(key)){
   const next=configs[0].face.length+splits.size;
   splits.set(key,next);
   changed.set(next,{id,until});
  }
  const next=splits.get(key);
  transfers.push({id,next,match:p=>within(p[0],box)});
 }
 splitDatedParts(data,repairs,transfers);
 const first=new Map();
 for(const [year,{config}] of Object.entries(years))if(!first.has(config))first.set(config,+year);
 for(const [i,c] of configs.entries()){
  for(const [target,{id,until}] of changed)c.face[target]=first.get(i)<until?-1:c.face[id];
  // The Fort William symbol outlasted the adjacent district. Follow
  // its mainland neighbor and anchor the label on the surviving island.
  c.face[1314]=c.face[1310];
  const bna=c.units.find(u=>u.key==='british-north-america');
  if(bna&&first.get(i)>=1824&&first.get(i)<1846){
   assert.equal(c.units[c.face[25570]],bna,'Fort William label must stay on British land');
   bna.label=[-89.186161,48.451782];
  }
 }
}

// On the Beauport shore, the same strip stays attached to a much
// larger inland polygon at the eastern limit of the historical claim.
// Separate it at the dated junction, keeping every surveyed shoreline point.
function splitBeauportBank(data,repairs){
 const start=[-70.724237,47.11087],end=[-70.727531,47.103315];
 const land=data.faces.features.find(f=>f.properties.id===673&&polygons(f.geometry).some(([r])=>r.some(q=>same(q,start))));
 const parts=polygons(land.geometry);
 const polygon=parts.find(([r])=>r.some(q=>same(q,start)));
 const shore=cut(polygon[0],start,end);
 assert.equal(shore.length,102);
 const strip=[shore.concat([start])],inside=landIndex(strip);
 assert(!polygon.slice(1).some(r=>inside(r[0])));
 const index=polygon[0].findIndex(q=>same(q,start));
 assert(same(polygon[0][index+shore.length-1],end));
 polygon[0].splice(index+1,shore.length-2);
 parts.push(strip);
 const edges=data.arcs.features;
 const coast=edges.find(e=>e.properties.l===673&&e.properties.r===-1&&e.geometry.coordinates.some(p=>same(p,end)));
 const path=coast.geometry.coordinates,i=path.findIndex(p=>same(p,end));
 assert(i>0&&i<path.length-1);
 coast.geometry.coordinates=path.slice(0,i+1);
 const id=edges.at(-1).properties.id+1;
 edges.push({...coast,properties:{...coast.properties,id},geometry:{type:'LineString',coordinates:path.slice(i)}});
 repairs.push(bounds(path));
 return {strip,join:[end,start]};
}

// The background water mask stops inside the Beauharnois channel.
// Trace the missing water from the same neutral land used by the atlas,
// including the three inland channels and the islands within each ring.
function valleyfieldWater(data,repairs){
 const land=data.faces.features.filter(f=>f.properties.neutral).flatMap(f=>polygons(f.geometry));
 const west=[-74.229245,45.250348];
 const [main,...holes]=land.find(([r])=>r.some(p=>same(p,west)));
 const channel=[...cut(main,west,[-73.950471,45.273969]),
  ...cut(main,[-73.940474,45.268348],[-74.218257,45.179002]),west];
 const lakes=holes.filter(r=>within(r,[-74.19,45.25,-73.96,45.33]));
 assert.equal(lakes.length,3);
 const water=data.faces.features.find(f=>f.properties.water);
 for(const r of [channel,...lakes]){
  const inside=landIndex([r]);
  const islands=land.filter(([ring])=>inside(ring[0])).map(([ring])=>ring);
  data.faces.features.push({...water,properties:{...water.properties,channel:true},geometry:{type:'Polygon',coordinates:[r,...islands]}});
  repairs.push(bounds(r));
 }
}

// The reconstructed St Lawrence cut through islands and the surveyed
// riverbank. Thin strips between the two lines were assigned to 1866
// Canada only, even when both banks were in the same earlier territory.
export function restoreStLawrenceBanks(data,repairs){
 const {faces,configs}=data;
 const beauport=splitBeauportBank(data,repairs);
 valleyfieldWater(data,repairs);
 const shore=673,banks=[677,8602,1143],contacts=new Map(),strips=new Map();
 for(const f of faces.features)if(f.properties.id===shore)for(const p of polygons(f.geometry)){
  if(!within(p[0],[-74.705,44.99,-70.2,47.44]))continue;
  const neighbors=new Set();
  strips.set(p,neighbors);
  for(const r of p)visit(r,k=>contacts.set(k,neighbors));
 }
 // Match the exact shared segments, never a nearest point across water.
 for(const f of faces.features)if(banks.includes(f.properties.id)){
  for(const p of polygons(f.geometry))for(const r of p)visit(r,k=>contacts.get(k)?.add(f.properties.id));
 }
 const groups=new Map(banks.map(id=>[id,new Set()]));
 for(const [p,neighbors] of strips){
  // Islets surrounded by the Montréal–Trois-Rivières reach have no
  // shared land edge. Leave isolated pieces outside that reach alone.
  if(!neighbors.size&&within(p[0],[-74.14,45.34,-72.25,46.49]))neighbors.add(677);
  if(within(p[0],[-74.705,44.99,-74.5,45.12]))neighbors.add(1143);
  if(!neighbors.size)continue;
  // At a dated junction, extend the bank only during common ownership.
  const id=[...neighbors].find(i=>configs.every(({face})=>face[i]<0||
   [...neighbors].every(j=>face[j]===face[i])));
  assert(id,'No common St Lawrence bank chronology');
  groups.get(id).add(p);
  if(p===beauport.strip)assert.equal(id,8602);
 }
 const transfers=[];
 for(const [bank,parts] of groups){
  const next=configs[0].face.length;
  for(const {face} of configs)face.push(face[bank]);
  transfers.push({id:shore,next,match:p=>parts.has(p)});
 }
 splitDatedParts(data,repairs,transfers);
 const edges=data.arcs.features;
 const next=transfers.find(t=>t.match(beauport.strip)).next;
 edges.push({type:'Feature',properties:{id:edges.at(-1).properties.id+1,l:next,r:shore,coast:false,selectionOnly:false},
  geometry:{type:'LineString',coordinates:beauport.join}});
 // Verify both sides before quantization. Some bank tips are narrower
 // than one tile coordinate even at the highest stored zoom.
 const moved=new Set(transfers.map(t=>t.next)),sides=new Map();
 for(const f of faces.features)if(moved.has(f.properties.id)){
  for(const p of polygons(f.geometry))for(const r of p)visit(r,k=>sides.set(k,new Set([f.properties.id])));
 }
 for(const f of faces.features)if(f.properties.id===shore||banks.includes(f.properties.id)){
  for(const p of polygons(f.geometry))for(const r of p)visit(r,k=>sides.get(k)?.add(f.properties.id));
 }
 for(const {properties:{id,l,r},geometry} of edges)if(moved.has(l)||moved.has(r)){
  visit(geometry.coordinates,k=>{
   const pair=sides.get(k);
   assert(pair?.has(l)&&(r<0||pair.has(r))&&pair.size===(r<0||r===l?1:2),'St Lawrence fill mismatch at arc '+id+' '+k);
  });
 }
}

function splitDatedParts({faces,arcs},repairs,transfers){
 const byId=new Map(),segments=new Map(),splitIds=new Set(transfers.map(t=>t.id));
 for(const f of faces.features){
  const id=f.properties.id;
  if(!splitIds.has(id))continue;
  if(!byId.has(id))byId.set(id,[]);
  byId.get(id).push(f);
 }
 for(const {id,next,match} of transfers){
  let count=0;
  for(const f of byId.get(id)){
   const moved=[],kept=[];
   for(const p of polygons(f.geometry))(match(p)?moved:kept).push(p);
   if(!moved.length)continue;
   count+=moved.length;
   f.geometry={type:'MultiPolygon',coordinates:kept};
   const split={...f,properties:{...f.properties,id:next},geometry:{type:'MultiPolygon',coordinates:moved}};
   faces.features.push(split);
   for(const p of moved){
    repairs.push(bounds(p[0]));
    for(const r of p)visit(r,k=>{
     const sides=segments.get(k)||new Map();
     sides.set(id,next);segments.set(k,sides);
    });
   }
  }
  assert(count,'No rings to split from '+id);
 }
 // Match every segment to its fill on each side. Preserve stable stroke IDs.
 for(const {properties:edge,geometry} of arcs.features){
  if(!splitIds.has(edge.l)&&!splitIds.has(edge.r))continue;
  for(const side of ['l','r']){
   const old=edge[side];if(!splitIds.has(old))continue;
   let target;
   visit(geometry.coordinates,k=>{
    const id=segments.get(k)?.get(old)??old;
    target??=id;
    assert.equal(target,id,'Dated split crosses arc '+edge.id);
   });
   if(target!=null)edge[side]=target;
  }
 }
}

function dissolvePostRings(edit){
 // Two interior symbols share an ID with actual coastal settlements.
 // Dissolve just their rings and the identical holes on the opposite side.
 for(const box of [[-123.24,52.71,-122.58,53.07],[-125.98,53.65,-125.3,54.01]]){
  const found=edit.parts(1328).filter(([r])=>within(r,box));
  assert.equal(found.length,1);
  const [ring]=found[0];
  const opposite=r=>r.length===ring.length&&r.every(p=>ring.some(q=>same(p,q)));
  const parent=edit.parts(1551).find(p=>p.slice(1).some(opposite));
  assert(parent,'Missing BC post perimeter');
  edit.replace(1551,parent,[parent.filter(r=>!opposite(r))]);
  edit.move(1328,found[0],-1);
 }
}

// Only release disconnected pieces identified in the coastal grid.
// The neutral land already provides the physical shore in these areas.
function release(edit,id,box,count){
 const blocks=edit.parts(id).filter(([r])=>within(r,box));
 assert.equal(blocks.length,count,'Unexpected shoreline at '+id+' '+box);
 for(const p of blocks)edit.move(id,p,-1);
}

// The coastal mask crossed Lake Borgne and attributed part of the
// Mississippi delta to British West Florida. Its 1783 Spanish successor
// in the US timeline uses the same Newberry survey. Stop at the Pearl
// River, retaining the banks on both sides beyond the shared vertices.
function westFlorida(edit,us,coastal,repairs){
 const config=us.configs[us.years[1783].config];
 const features=coastal.faces.features.filter(f=>config.units[config.face[f.properties.f]]?.key==='foreign:spanish-west-florida');
 const channel=contours({type:'FeatureCollection',features})[0][0];
 const path=cut(channel,[-89.722486,30.162213],[-89.6261605,30.155037]);
 assert.equal(path.length,45);
 edit.splice(925,path);
 release(edit,925,[-89.97,29.48,-88.6,30.165],208);
 closeCoastalHoles(edit,925,[-88.03,30.74,-87.98,30.78],[8,6],repairs);
}

// At the Great Lakes the automatic fringe regularly jumped from one
// side of a strait to another. The undisturbed endpoints are on the
// retained Cliopatria claims. Follow those lines up to the actual shore
// without imposing today's US–Canada boundary on the earlier posts.
function greatLakes(edit){
 const {splice}=edit;
 // North shore of Lake Superior, south of the Grand Portage claim.
 release(edit,720,[-90.67,47.68,-89.69,47.951],2);
 splice(720,[[-90.1,47.993771],[-90.05,47.993771]]);

 // Downriver from Detroit and on Lake St Clair. Several strips on the
 // Michigan side were even attributed to Canada after the 1783 handoff.
 for(const [id,n] of [[25571,4],[25572,1],[25573,1],[25574,1]])
  release(edit,id,[-83.56,41.79,-82.8,42.61],n);
 release(edit,648,[-82.91,42.56,-82.59,42.76],3);

 // The 1762 and 1769 Niagara polygons share this southern side.
 splice(648,[[-78.859428,42.821339],[-78.8,42.821339]]);
 release(edit,648,[-79,43.24,-78.13,43.38],1);
 // Oswego and the 1769 eastern shore of Lake Ontario.
 splice(520,[[-76.6549367,43.3851773],[-76.633255,43.342072]]);
 const cape=[[-76.05,43.8339097],[-76.010185,43.863411],[-76.0378498,43.9]];
 splice(520,cape);
 splice(521,cape.slice().reverse());
 release(edit,625,[-76.36,43.95,-76.15,44.151],5);

 // The northern peninsula's lake-facing bands are outside both
 // reconstructions. Keep the real Sault Ste Marie and Mackinac posts.
 release(edit,648,[-85.63,46.399,-84.94,46.78],1);
 release(edit,648,[-84.36,46.09,-84.14,46.31],1);
 release(edit,648,[-85.51,45.87,-83.99,46.201],7);
 release(edit,649,[-85.51,45.93,-83.69,46.18],11);
 release(edit,652,[-84.85,45.839,-84.7,45.92],1);
 // Match the 1762 Michilimackinac footprint on the lower peninsula
 // until 1781. Keep the original strait all the way around the tip.
 splice(652,[[-84.9009237,45.7468061],[-84.869812,45.69326],[-84.951355,45.69326],
  [-84.8993643,45.65],[-84.79393,45.562271],[-84.5809802,45.6],
  [-84.424286,45.627762],[-84.4799502,45.6582911]]);
}

// Match fragments by an interior point on the same physical island.
// Clipping a complicated island against a coarse dated footprint can
// otherwise produce a dozen tiny pieces with different owners.
function wholeIslands(display,edit,window,choose,repairs){
 const neutral=display.faces.features.find(f=>f.properties.f===-1);
 const islands=polygons(neutral.geometry).filter(([r])=>within(r,window))
  .map(p=>({p,contains:landIndex(p),pieces:[]}));
 for(const f of display.faces.features){
  const id=f.properties.f;
  if(id<0)continue;
  for(const p of polygons(f.geometry)){
   if(!within(p[0],window))continue;
   const sample=insidePoint(p);
   if(!sample)continue;
   const island=islands.find(it=>it.contains(sample));
   if(island)island.pieces.push([id,p]);
  }
 }
 for(const {p,pieces} of islands){
  const target=choose(p,pieces);
  if(target==null)continue;
  // The two sources can start the same closed ring at different points.
  if(pieces.length===1&&pieces[0][0]===target){
   const keys=new Set();
   for(const r of p)visit(r,k=>keys.add(k));
   for(const r of pieces[0][1])visit(r,k=>keys.delete(k));
   if(!keys.size)continue;
  }
  for(const [id,old] of pieces)edit.move(id,old,-1);
  edit.parts(target).push(p);repairs.push(bounds(p[0]));
 }
}
function islandsOfTheStraits(data,display,edit,canada,repairs){
 // Only the affected islands. The landward claims and mainland limits
 // stay in their dated cells on both sides of the Straits of Mackinac.
 wholeIslands(display,edit,[-85.67,45.51,-84.33,45.96],
  (p,pieces)=>pieces.some(([id])=>id===652)?652:null,repairs);

 // British Columbia's later shore and the neutral North American
 // footprint share the same island vertices. Use the dates on the
 // corresponding side of the channel, even for a cut through an islet.
 const bc=canada.features.find(f=>f.properties.id==='CA-BC');
 const canadian=new Set(polygons(bc.geometry).map(([r])=>String(bounds(r))));
 const frame=data.configs[data.years[1835].config];
 const isOregon=([id])=>frame.units[frame.face[id]]?.key==='oregon';
 wholeIslands(display,edit,[-123.74,48.4,-122.7,48.987],([ring],pieces)=>{
  if(!pieces.some(isOregon))return;
  return canadian.has(String(bounds(ring)))?1328:1380;
 },repairs);
}

// In Hudson Bay a four-sided rectangle
// survived in both the historical fill and the neutral context, in open
// water southeast of the Mirage Islands. Keep the modern map unchanged.
function nunavut(display,edit,repairs){
 const square=[-91.516,62.499,-91.499,62.513];
 const neutral=display.faces.features.find(f=>f.properties.f===-1);
 const sea=polygons(neutral.geometry).find(([r])=>r.length===5&&within(r,square));
 assert(sea&&sea[0].some(p=>same(p,[-91.5,62.5])));
 release(edit,1197,square,1);
 neutral.geometry.coordinates=polygons(neutral.geometry).filter(p=>p!==sea);
 display.water.features.push({type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:sea}});

 // A separate narrow opening in the high Arctic is a river. Complete
 // its missing bend using the other bank in the shared physical mesh.
 const river=[-105.97,75.499,-105.907,75.528];
 const both=polygons(neutral.geometry).flat().find(r=>r.length===10&&within(r,river));
 const old=edit.parts(12745).find(p=>p.slice(1).some(r=>r.length===9&&within(r,river)));
 assert(old&&both);
 edit.replace(12745,old,[old.map(r=>r.length===9&&within(r,river)?both:r)]);
 repairs.push(bounds(both));
}

// The display policy fills the Chiputneticook Lakes on both sides of
// the IBC survey. A second clip of the shore had left wedges classified
// as neither side, plus scraps of the old approximate Canada outline.
// Keep the three crossings of the inland, dated claim lines and both
// openings of the tideway. Only the lake section uses the surveyed line.
function stCroix(display,edit,survey,repairs){
 const window=[-68,45.23,-67.32,45.944];
 const {parts,replace,splice}=edit;
 for(const [id,count] of [[10,17],[89,34],[846,75],[874,25],[866,11],[736,12],[814,5]]){
  release(edit,id,window,count);
 }
 const north=[-67.781095,45.943032],south=[-67.429952,45.206299];
 const nb=parts(846).find(([r])=>r.some(q=>same(q,north)));
 const clean=nb.filter((r,i)=>!i||!within(r,window));
 assert.equal(nb.length-clean.length,11);
 replace(846,nb,[clean]);
 const maine=parts(89).find(([r])=>r.some(q=>same(q,south)));
 const wedge=maine.find(r=>r.length===6&&within(r,[-67.809,45.695,-67.803,45.718]));
 assert(wedge);
 replace(89,maine,[maine.filter(r=>r!==wedge)]);

 const neutral=display.faces.features.find(f=>f.properties.f===-1);
 const openings=polygons(neutral.geometry).flat();
 const upper=openings.find(r=>r.length===14&&within(r,[-67.47,45.24,-67.45,45.25]));
 const lower=openings.find(r=>r.length===26&&within(r,[-67.46,45.201,-67.425,45.242]));
 const head=[-67.4667804,45.2491051],foot=[-67.4538088,45.2411667],mouth=[-67.4536711,45.2411013];

 const river=survey.features.find(f=>f.properties.SectionNum===2).geometry.coordinates.slice().reverse();
 // Intersections of the same colonial dividing lines with the survey.
 const a=[-67.80405569799586,45.87591538198198];
 const b=[-67.62909045453408,45.61961145720433];
 const c=[-67.43710143086142,45.338370199438295];
 const first=[north,...cut(river,[-67.781067,45.943013],[-67.80382,45.876062]),a];
 const second=[...cut(river,[-67.8045,45.875639],[-67.631794,45.621368]),b];
 const third=[...cut(river,[-67.623986,45.616295],[-67.436423,45.338822]),c];
 const fourth=cut(river,[-67.440605,45.336037],[-67.466805,45.249578]);
 splice(846,[...first,...second,...third,...fourth,...cut(upper,head,foot),...cut(lower,mouth,south)]);

 const elbow=[-67.8044924,45.8765551];
 const inland=[[-67.440221,45.34294],[-67.6276355,45.6174801]];
 splice(10,[elbow,...first.reverse()]);
 splice(89,[...cut(lower,south,mouth),...cut(upper,foot,head),...fourth.reverse(),
  c,...inland,...second.reverse(),a,elbow]);
 const claim=[b,...third,...inland,b];
 parts(10).push([claim.slice().reverse()]);
 repairs.push(bounds(claim));

 // Just below the tideway, a detached sub-metre triangle in the
 // opposite bank lost its fill to tile rounding but kept a line.
 release(edit,89,[-67.3295,45.15429,-67.32948,45.15431],1);
 splice(846,[[-67.328363,45.155211],[-67.329831,45.154025]]);
}

// Both sides of the settled Quebec–Labrador boundary already use the
// modern survey. Where the earlier claims cross it, separately rounded
// intersections left paper-thin strips. They were marked as coastline,
// so sections of the 1927 frontier vanished. Rejoin only those cuts.
function labrador(display,edit,canada,repairs){
 const province=id=>polygons(canada.features.find(f=>f.properties.id===id).geometry);
 const quebec=new Set(),border=[];
 for(const [ring] of province('CA-QB'))visit(ring,k=>quebec.add(k));
 for(const [ring] of province('CA-NL'))visit(ring,(k,a,b)=>{
  if(quebec.has(k))border.push([a,b]);
 });
 const distance=lineIndex(border),near=p=>distance(p)<.3;
 const scraps=edit.parts(25788).filter(([ring])=>ring.every(near));
 assert.equal(scraps.length,59);
 // On the Atlantic shore two more detached strips project onto a
 // single coastal segment. Their two sides are centimetres apart.
 release(edit,12056,[-55.79589,49.44365,-55.79510,49.44397],1);
 release(edit,25797,[-60.15224,55.38282,-60.13035,55.3866],1);
 closeCoastalHoles(edit,25788,[-57.66012,54.48846,-57.66011,54.48847],[4],repairs);
 const hits=new Map();
 for(const p of scraps){
  for(const q of p[0])hits.set(String(q),q);
  edit.move(25788,p,-1);
 }
 // Near 66°13′ W the same rounding
 // left an empty strip between the two sides.
 const bend=[-66.2168465,52.2555904];
 for(const f of display.arcs.features)if(f.geometry&&f.properties.coast){
  for(const p of f.geometry.coordinates)if(Math.abs(p[0]-bend[0])<.00001&&metres(p,bend)<.25)hits.set(String(p),p);
 }
 const snaps=new Map(),stations=[];
 for(const p of hits.values()){
  const shared=stations.find(q=>metres(p,q)<.3);
  if(shared)snaps.set(String(p),shared);
  else stations.push(p);
 }
 const trace=ring=>{
  if(!ring.some(p=>snaps.has(String(p))))return ring;
  const path=[];
  for(const p of ring){
   const q=snaps.get(String(p))||p;
   if(path.length>=2&&same(q,path.at(-2)))path.pop();
   else if(!path.length||!same(q,path.at(-1)))path.push(q);
  }
  return path;
 };
 for(const id of [673,1197,1656,10629,12057,25789,25834]){
  for(const p of [...edit.parts(id)]){
   const next=p.map(trace);
   if(next.some((r,i)=>r!==p[i])){
    assert(next.every(r=>r.length>=4));
    edit.replace(id,p,[next]);
   }
  }
 }
}

// The 1866 Canadian chronology was simplified before clipping to the
// imperial map. Along the lakes that left some detached pieces assigned
// by modern province, splitting islands between Rupert's Land and Canada.
// Check these pieces against the original 1866 cells before the transfer.
export function canadianClaims(history){
 const index=(key,year=1866)=>{
  const {face,units}=history.configs[history.years[year].config];
  return landIndex(history.faces.features.filter(f=>units[face[f.properties.f]]?.key===key)
   .flatMap(f=>polygons(f.geometry).flat()));
 };
 const rupert=index('ruperts-land'),labrador=index('NL');
 return {
  rupert:p=>p[0]>=-99&&p[0]<-64&&p[1]>47.9&&p[1]<61&&rupert(p),
  labrador,arctic:index('arctic',1876),earlyArctic:index('arctic'),
  hudson:rupert,northWestern:index('north-western')
 };
}

function alignNorthernShores(data,display,edit,canada,claims,repairs){
 // On Lake of the Woods the old clip also cut multiple holes in an
 // island. The Ontario coast and neutral land agree around each one.
 const lake=[-95.1,49.055,-94.3,49.5];
 const ontario=canada.features.find(f=>f.properties.id==='CA-ON');
 const islands=new Set(polygons(ontario.geometry).filter(([r])=>within(r,lake)).map(([r])=>String(bounds(r))));
 wholeIslands(display,edit,lake,([ring],pieces)=>{
  if(islands.has(String(bounds(ring)))&&pieces.length&&pieces.every(([id])=>id===1197))return 1197;
 },repairs);
 for(const id of [25568,25569,25570,673]){
  for(const p of [...edit.parts(id)]){
   if(!within(p[0],[-90.6,47.98,-85.4,50]))continue;
   const q=insidePoint(p);
   if(q&&claims.rupert(q))edit.move(id,p,1197);
  }
 }

 // These are fragments of the outer shore, separated from the rest of
 // Labrador by the former generalized coastline. Keep the earlier inland
 // boundary and the island-only years. Only restore the dates on which
 // the adjacent Labrador coast (1656) was already part of Newfoundland.
 const shore=[];
 for(let id=25770;id<=25788;id++){
  // The two exclusions are a collapsed cell and a piece with its own dates.
  if(id===25775||id===25787)continue;
  const pieces=edit.parts(id);
  // Confirm that every substantive piece is in the 1866 coastal survey.
  for(const p of pieces)if(geographicAreaKm2({type:'Polygon',coordinates:p})>.001){
   const q=insidePoint(p);
   assert(q&&claims.labrador(q),'Unexpected Labrador coast at '+q);
  }
  shore.push(id);
 }
 for(const config of data.configs){
  const coast=config.face[1656];
  if(config.units[coast]?.key!=='newfoundland')continue;
  for(const id of shore)config.face[id]=coast;
 }
}

// The North-Western Territory leaves the timeline in 1870. The islands
// still held as British Arctic claims did not pass to Canada until 1880.
// The late 1870s Canadian map separates them from the Keewatin mainland.
// https://www.canada.ca/en/canadian-heritage/services/historical-boundaries-canada.html
function arcticIslands(data,edit,claims){
 // Rejoin coastal scraps of the same physical islands. The much larger
 // mainland and the transferred part of Baffin retain their boundaries.
 for(const id of [1302,1197,25586,25625,12745,21608,673]){
  for(const p of [...edit.parts(id)]){
   if(!within(p[0],[-127,61,-60,84]))continue;
   const q=insidePoint(p);
   if(!q)continue;
   let target=id;
   if(claims.arctic(q)){
    if(claims.earlyArctic(q))target=21608;
    else if(id!==12745&&claims.northWestern(q))target=25625;
   }else if(claims.hudson(q))target=1197;
   else if(id===21608&&claims.northWestern(q))target=1302;
   if(target===id)continue;
   assert(geographicAreaKm2({type:'Polygon',coordinates:p})<1200,'Unexpected mainland overlap at '+q);
   edit.move(id,p,target);
  }
 }
 const early=bounds(edit.parts(21608).flatMap(([r])=>bounds(r)));
 const limits=bounds([12745,21608,25625].flatMap(id=>edit.parts(id).flatMap(([r])=>bounds(r))));
 for(const config of data.configs){
  const {face,units}=config;
  if(units[face[21608]]?.key==='arctic-territories'&&units[face[25625]]?.key==='north-western-territory'){
   units[face[21608]].bounds=early;
  }
  if(face[12745]>=0||units[face[25625]]?.key!=='arctic-territories')continue;
  face[12745]=face[25625];
  face[12710]=face[1197]; // adjacent Keewatin shore
  const group=units[face[12745]];
  group.bounds=limits;
  group.label=[-99.3,72.66];
 }
}

// The display mesh is shared by every year. Repair it before the
// existing Canadian ownership pass so its island checks see the new arcs.
export function alignNorthAmericanShores(data,display,canada,us,coastal,survey,claims,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 islandsOfTheStraits(data,display,edit,canada,repairs);
 closeCoastalHoles(edit,1380,[-124.23,43.35,-122.89,47.27],[12,7,12,7,16,14,14],repairs);
 westFlorida(edit,us,coastal,repairs);
 greatLakes(edit);
 nunavut(display,edit,repairs);
 stCroix(display,edit,survey,repairs);
 labrador(display,edit,canada,repairs);
 alignNorthernShores(data,display,edit,canada,claims,repairs);
 arcticIslands(data,edit,claims);
 dissolvePostRings(edit);
 edit.finish([10,89,846,874]);
}
