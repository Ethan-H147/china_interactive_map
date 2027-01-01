import {insidePoint} from './canadian-land.mjs';
import {alignBurmaDivide} from './burma-coast.mjs';
import {landIndex,polygons} from './geo-index.mjs';
import assert from 'node:assert/strict';
import {bounds,contours,cut,dissolveJoinedPieces,editHistoricalEdges,joinDatedPieces,multi,polygon,same,visit,within} from './empire-edges.mjs';

// The authoring pass clips a 1/20-degree band along each coast. Where
// that band didn't reach the middle of a lake, its uncut centre survived
// as a square "island". These disconnected pieces have no intersection
// with land in the source maps. Leave actual islands and dated lines alone.
const remnants={
 'south-asia':[[24088,[70.2,22.9,70.55,23.15],1]], // Gulf of Kutch
 'east-africa':[[23411,[35.77,2,36.8,4.52],3], // Turkana
  [23710,[29.2,-8.7,33,-4],4]], // Tanganyika and Rukwa
 'west-africa':[[23840,[4.2,9.8,4.7,11],1], // Kainji
  [23796,[-.2,7.41,.3,7.9],2]], // Volta
 'arabia':[[23415,[43,32,44,33.4],1]] // Razzaza
};
const grid=v=>Math.abs(v*20-Math.round(v*20))<1e-6;
export function repairCoastalGrid(region,display,repairs,extra){
 if(!remnants[region]&&!gaps[region])return;
 const edit=editHistoricalEdges(display,repairs,extra),{parts,move,finish}=edit;
 if(gaps[region])closeGaps(gaps[region],display,edit,repairs);
 if(region==='new-zealand'){
  const window=[173.79,-36.058,174.02,-35.851];
  closeCoastalHoles(edit,25348,window,[19],repairs);
  const block=parts(25348).find(([r])=>r.length===5&&within(r,window));
  move(25348,block,-1);
 }
 if(region==='west-africa')closeCoastalHoles(edit,23826,[6.039,4.336,6.107,4.421],[10,7],repairs);
 for(const [id,[w,s,e,n],count] of remnants[region]||[]){
  const blocks=parts(id).filter(([r])=>r.every(([x,y])=>x>=w&&x<=e&&y>=s&&y<=n)&&
   r.slice(1).filter(([x,y],i)=>x===r[i][0]&&grid(x)||y===r[i][1]&&grid(y)).length>=4);
  assert.equal(blocks.length,count,'Unexpected coastal grid at '+id);
  for(const p of blocks)move(id,p,-1);
 }
 finish();
}

// A few broken rings abut surviving islands in the very same cell.
// Only heal identified cuts in contiguous land. Preserve other openings.
export function closeCoastalHoles(edit,id,window,sizes,repairs){
 let count=0;
 for(const p of [...edit.parts(id)]){
  const clean=p.filter((r,i)=>{
   if(!i||!sizes.includes(r.length)||!within(r,window))return true;
   repairs.push(bounds(r));count++;return false;
  });
  if(clean.length!==p.length)edit.replace(id,p,[clean]);
 }
 assert.equal(count,sizes.length,'Unexpected grid holes in '+id);
}

// The same clipping step left holes *inside* uninterrupted land. Trace
// each reviewed loop from a single existing vertex, never a bounding box.
// The key identifies its surrounding dated cell. At international borders
// use the side containing the gap in the atlas, including Northern Cameroons.
// Foreign enclaves and physical lakes have no entry here.
const gaps={
 'new-zealand':{
  25348:[[172.5429569,-43.75],[167.226573,-45.318129],[174.8,-37.3324906],[167.5,-44.9924178],
   [175.6,-37.2502899]]
 },
 'south-asia':{
  24008:[[72.9,19.0002202],[72.87508,19.307762],[72.021701,21.798552],[72.938975,18.816962],
   [72.104503,21.835761],[72.85,19.5205433],[73,18.462911],[72.15919,21.904608]],
  24017:[[89.55,21.757685],[89.934418,21.997707],[91.95045,21.693398],[87.9684945,22.3],
   [90.095958,22.040107],[91.458344,22.797065],[90.010753,22.041205],[89.6612446,21.9],
   [91.2447,22.7],[91.85,22.3250681],[89.12816,21.8],[85.1720498,26.7552035],
   [91.6641586,22.55],[85.5296243,26.7435918]],
  24063:[[91.819946,26.772293]],
  24088:[[68.806418,23.884146]],
  24112:[[80.15,13.7192413],[86.3101085,20.039549],[72.889659,21.64053],[72.8700557,20.95],
   [72.919444,20.787421],[80.05,14.21261]],
  24140:[[72.156505,21.925849],[72.264659,22.295233]],
  24181:[[85.367443,19.832106],[80.892062,15.909156],[85.151378,19.560289]],
  24275:[[76.3571221,9.7],[76.573985,8.942572]],
  24290:[[74.9,12.8541789]],
  24356:[[81.1107889,28.3],[81.1846877,28.2]],
  24516:[[67.519867,24.045071]],
  24841:[[97.078624,17.23135],[97.233653,17.09516],[96.895518,17.38467]]
 },
 'west-africa':{
  23714:[[-12.911936,8.606838]],
  23715:[[-12.25886,7.552395]],
  23761:[[-16.419667,13.255561]],
  23763:[[-15.6,13.4637744],[-15.6629328,13.5]],
  23825:[[3.686778,6.531073]],
  23826:[[7.539317,4.541815],[5.345714,5.357164],[7.0165228,4.55],[5.22283,5.581204],
   [6.859223,4.433539],[7.2427305,4.55],[5.115001,5.80093],[6.7144302,4.45],
   [6.263031,4.395657],[6.660926,4.515664],[6.598806,4.39997],[6.3000048,4.4],
   [8.30836,4.872138],[8.849557,5.441264],[5.4886311,5.15],[8.818043,5.325473],
   [8.84874,5.662372],[8.828899,5.719268]],
  23837:[[10.873827,6.824],[9.284906,6.218966],[9.665716,6.52135],[8.690056,5.005926],
   [9.857368,6.78048],[8.625934,4.907648],[8.845496,5.828102],[9.787589,6.793697],
   [8.919941,5.902778]],
  23840:[[9.427468,6.348218],[9.565193,6.459399],[10.00728,6.899695]],
  23849:[[8.850608,5.805561]],
  23926:[[10.569588,7.11317],[10.833913,6.940234]]
 },
 'south-africa':{
  23456:[[19.122895,-34.337986]]
 },
 'guyana':{
  23169:[[-58.611399,6.55],[-59.4843783,8.1760844]]
 }
};
function closeGaps(selected,display,{parts,replace},repairs){
 const junctions=new Map();
 function link(p,arc){
  const key=String(p);
  if(!junctions.has(key))junctions.set(key,[]);
  junctions.get(key).push(arc);
 }
 for(const e of display.arcs.features){
  const {l,r}=e.properties;
  if(l<0||r>=0||!e.geometry)continue;
  const path=e.geometry.coordinates;
  link(path[0],e);link(path.at(-1),e);
 }
 for(const [owner,starts] of Object.entries(selected)){
  const id=Number(owner);
  for(const start of starts){
   const ring=[start],neighbors=new Set(),seen=new Set();
   do{
    const p=ring.at(-1),next=junctions.get(String(p));
    assert(next?.length===2,'Expected a closed seam at '+p);
    const arc=next.find(e=>!seen.has(e));
    assert(arc,'Repeated coastal edge at '+p);
    seen.add(arc);neighbors.add(arc.properties.l);
    const path=arc.geometry.coordinates;
    ring.push(...(same(p,path[0])?path.slice(1):path.slice(0,-1).reverse()));
   }while(!same(start,ring.at(-1)));
   assert(neighbors.has(id),'Gap is detached from '+id);
   for(const n of neighbors)parts(n);
   const enclosing=neighbors.size===1&&parts(id).find(p=>p.slice(1).some(r=>
    r.length===ring.length&&r.some(q=>same(q,start))));
   if(enclosing)replace(id,enclosing,[enclosing.filter((r,i)=>!i||r.length!==ring.length||!r.some(q=>same(q,start)))]);
   else parts(id).push([ring]);
   repairs.push(bounds(ring));
  }
 }
}

// An administrative outline can enter the coast band next to a border.
// In the hills the resulting dry strips had a sea fill, and at the Indus
// and Naf the end of the band supplied square edges across the channels.
export function alignAsianFrontiers(display,india,pakistan,bangladesh,myanmar,world,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra),{parts,move,splice,finish}=edit;
 const [[west]]=contours(india),[[sindh],...islands]=contours(pakistan);
 const [[arakan]]=contours(myanmar),[[bengal]]=contours(bangladesh);
 function remove(id,region,n){
  const cutoffs=parts(id).filter(([r])=>within(r,region));
  assert.equal(cutoffs.length,n,'Grid fragments on '+id);
  for(const p of cutoffs)move(id,p,-1);
 }
 // The older crop folded back through Ladakh and left two slits
 // in the land. Keep the atlas's unassigned Karakoram area neutral
 // and meet its southern rim from both directions.
 const summit=[77.837724,35.506738],pass=[76.710361,35.692535];
 const rim=world.features.filter(f=>!f.properties.country).flatMap(f=>polygons(f.geometry))
  .find(([r])=>r.some(p=>same(p,pass)));
 const north=world.features.find(f=>f.properties.country==='india');
 const [ridge]=polygons(north.geometry).find(([r])=>r.some(p=>same(p,summit)));
 splice(24527,[[78.054844,35.450431],...cut(ridge,[78.046035,35.492134],summit),
  ...cut(rim[0],pass,summit).reverse().slice(1),[76.709043,35.69405]]);
 // Sir Creek. Use both banks to the existing shared vertex at the
 // head of the creek. Keep the dated Sindh and Kutch junction.
 const mouth=[68.198366,23.841916],shelf=[68,23.57,68.3,23.85];
 remove(24516,shelf,2);
 remove(24088,shelf,2);
 const island=islands.find(([r])=>within(r,shelf));
 assert.equal(island[0].length,65);
 parts(24516).push(island);
 splice(24516,[...cut(sindh,[68.083939,23.834295],mouth),
  ...cut(west,mouth,[68.301435,23.5894]).slice(1)]);
 // The outer bank at Cox's Bazar was doubled back at 21.05 N.
 splice(24063,cut(bengal,[92.099721,21.112048],[92.189934,20.999201]));

 // A step west of the 1914 limit near Tawang survived even in the
 // later configuration. Both pieces lie outside the dated source.
 const tawang=[91.49,27.4,91.705,27.96];
 remove(24833,tawang,2);
 remove(24601,tawang,1);
 splice(24833,[[91.724258,27.736658],[91.6717925,27.4961541],[91.671954,27.495899]]);
 // The Nepal and Burma grid cells also folded back on themselves.
 // Rejoin at the ends of the dated lines without moving those junctions.
 splice(24436,[...cut(west,[80.887249,30.199706],[80.999211,30.190035]),[80.997411,30.199985]]);
 remove(24832,[97.37,28.24,97.59,28.54],6);
 splice(24832,[...cut(arakan,[97.598826,28.520716],[97.402606,28.284849]),
  [97.377859,28.263599],[97.419899,28.250963]]);
 // Follow the bends of the Kali and the shared Nepal / Bhutan outlines.
 // A doubled-back edge of the Kali was also a hole in the same face.
 const kali=parts(24436).find(p=>p.slice(1).some(r=>within(r,[80.2429,29.444,80.25,29.449])));
 const banks=kali.filter(r=>!within(r,[80.2429,29.444,80.25,29.449]));
 assert.equal(kali.length-banks.length,1);
 edit.replace(24436,kali,[banks]);
 splice(24436,cut(west,[80.242919,29.443667],[80.249727,29.44653]));
 splice(24356,cut(west,[80.861459,28.504532],[80.835243,28.506378]));
 splice(24050,[[83.8502169,27.4093917],...cut(west,[83.851999,27.408719],[83.854273,27.404795]),
  [83.8544471,27.4041063]]);
 splice(24248,[[89.159615,26.8133009],...cut(west,[89.128885,26.806529],[89.126711,26.807263]),
  [89.1210434,26.8152282]]);
 // Small pieces in a single dated cell can go below the tile grid
 // independently. Dissolve the cut before simplifying the coast. The
 // editor verifies that every segment of the outside edge survives.
 for(const [id,window] of [
  [24007,[72.861,18.847,72.93,19.17]],   // Mumbai
  [24271,[76.19,10.03,76.221,10.083]],  // Kochi
  [24275,[76.41,8.86,76.67,9.06]],      // Kollam
  [24617,[98.613,10.13,98.657,10.17]],  // Mergui Archipelago
  [24841,[97.79,17.27,98.18,17.72]]     // Lower Burma
 ])dissolveJoinedPieces(edit,id,window);
 finish();
 alignBurmaDivide(display,west,arakan,repairs,extra);

 // Restrict the cleanup to the checked inland stretches of the Nepal,
 // Bhutan, China and Thai borders. Keep the existing lake openings and
 // the delta masks. Inland strips don't reach any marine coastline.
 const dry=[[79.9,25.7,102,31.1],[96.95,17.6,102,25.8],[98.03,15.15,101,17.7]];
 for(const f of display.water.features){
  const keep=polygons(f.geometry).filter(([r])=>{
   if(!dry.some(box=>within(r,box)))return true;
   repairs.push(bounds(r));
   return false;
  });
  f.geometry=multi(keep);
 }
}

// Successive coarse clips of the southern Himalayas left fingers of
// British India on both sides of Sikkim, an eastern strip along Bhutan,
// and a checkerboard in the Duars. Preserve the entire outer boundary
// and use the atlas's shared state and district rivers on the inside.
export function alignHimalayanFoothills(display,india,bengal,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const ids=[24045,24050,24057,24058,24059,24063,24239,24240,24241,24242,24243,24244,24245,
  24246,24247,24248,24249,24506,24601,24706,24707,24708,24753,24757];
 const features=[];
 for(const id of ids)for(const p of [...edit.parts(id)]){
  if(!within(p[0],[87.95,25.999,89.97,28.16]))continue;
  features.push({type:'Feature',properties:{},geometry:polygon(p)});
  edit.move(id,p,-1);
 }
 const [[path,...holes],...tips]=contours({type:'FeatureCollection',features});
 // Keep detached summit pieces with the main Sikkim polygon. The
 // grid pass below will check for sub-metre folds in all of them.
 assert(tips.every(([r])=>within(r,[88.24,27.29,88.92,28.11])));
 edit.parts(24506).push(...tips);
 const ring=(fc,key)=>polygons(fc.features.find(f=>f.properties.id===key).geometry)
  .sort((a,b)=>b[0].length-a[0].length)[0][0];
 const sikkim=ring(india,'IN-SK'),darjeeling=ring(bengal,'IN-D-309'),cooch=ring(bengal,'IN-D-308');
 const west=[88.014825,27.21171],east=[88.745533,27.142025],junction=[88.430649,27.079449];
 const plains=[88.177349,26.579414],sankosh=[89.891251,26.515121],foothills=[88.409257,26.634848];
 const join=(...lines)=>lines.flatMap((v,i)=>i?v.slice(1):v);
 const crest=cut(sikkim,west,east),hill=[plains,...cut(darjeeling,[88.376277,26.592173],foothills)];
 const tista=[...cut(darjeeling,foothills,[88.432947,27.07926]),junction];
 // Approximate the 1865 divide along the north of Cooch Behar.
 // https://ir.nbu.ac.in/server/api/core/bitstreams/0bb12786-300f-4eef-9843-9864b74d3bef/content#page=4
 const lower=[foothills,[88.6,26.598],[88.74,26.481],...cut(cooch,[89.855573,26.466743],[88.885875,26.426384]).reverse(),sankosh];
 // The 1835 grant was narrower than the 1850 acquisition. Generalize
 // the Little Rangit, Balason and eastern drainage either side of the
 // Darjeeling–Kurseong ridge. Both ends use existing Great Rangit bends.
 // https://darjeeling.gov.in/history/
 const w=[88.290208,27.127472],e=[88.347936,27.101319];
 const grant=[w,[88.281,27.118],[88.25,27.108],[88.21,27.077],[88.218,27.062],[88.215,27.053],[88.229,27.045],
  [88.22,27.03],[88.236,27.007],[88.25,26.991],[88.241,26.962],[88.225,26.953],[88.215,26.943],[88.231,26.923],
  [88.236,26.9],[88.259,26.882],[88.275,26.862],[88.316,26.859],[88.34,26.885],[88.321,26.93],
  [88.318,26.964],[88.299,27.001],[88.291,27.042],[88.315,27.065],[88.316,27.085],[88.327,27.097],e];
 const back=v=>[...v].reverse();
 const regions=[
  [24506,join(crest,cut(path,east,west))],
  [24706,join(cut(path,west,plains),hill,tista,back(cut(crest,e,junction)),back(grant),back(cut(crest,west,w)))],
  [24708,join(grant,back(cut(crest,w,e)))],
  [24707,join(lower,cut(path,sankosh,east),back(cut(crest,junction,east)),back(tista))],
  [24045,join(cut(path,plains,sankosh),back(lower),back(hill))]
 ];
 const open=new Set(),toggle=k=>{if(!open.delete(k))open.add(k);};
 visit(path,toggle);
 for(const [id,line] of regions){
  visit(line,toggle);
  edit.parts(id).push(id===24506?[line,...holes]:[line]);
  repairs.push(bounds(line));
 }
 assert.equal(open.size,0,'Foothill divides must cancel inside the original perimeter');
 // The slivers at the foot of the Assam hills and the two isolated
 // splinters beside Tawang follow their adjoining bank in each frame.
 joinDatedPieces(edit,[24601],24063,[91.8,26.76,92.03,26.86]);
 joinDatedPieces(edit,[24063,24601],24833,[92.01,27,92.1,27.45]);
 joinDatedPieces(edit,[24017],24706,[88.09,26.50,88.17,26.71]);
 edit.finish();
}

// In the Terai and Duars, the coarse acquisition outlines left isolated
// pieces of dry land inside India. Keep the earlier assignments. When both
// sides pass to the same unit, the intervening cut must disappear too.
// The Mechi and Bhutan strips follow the 1850 and 1865 transfers.
// https://darjeeling.gov.in/history/
// https://www.mfa.gov.bt/wp-content/uploads/2021/02/Foreign-Policy-Document.pdf#page=3
export function alignIndianDates(data){
 // These end-of-year frames used to share the previous frame. Give
 // each its own ownership table without copying any polygon or tile.
 for(const year of [1808,1817,1835,1845,1850,1865]){
  const frame=data.years[year];
  assert.equal(frame.config,data.years[year-1].config);
  const copy=structuredClone(data.configs[frame.config]);
  frame.config=data.configs.push(copy)-1;
 }
 for(const [year,{config}] of Object.entries(data.years)){
  const {face,units}=data.configs[config];
  // Danish Tranquebar was occupied twice and formally transferred
  // on 7 November 1845. Dates here refer to the last day of the year.
  // https://danmarkshistorien.lex.dk/Tranquebar%2C_1620-1845
  // https://natmus.dk/historisk-viden/verden/asien/indien/tranquebar/den-danske-periode-1620-1845/smaa-historier/salget-til-england/
  face[24370]=+year===1801||year>=1808&&year<1815||year>=1845?units.findIndex(u=>u.key==='india'):-1;
  // The earlier acquisition map lasts until the Titalia restoration.
  // The district grant, Terai, protectorate and Duars enter separately.
  // https://darjeeling.gov.in/history/
  // https://www.sikkim.gov.in/department/departmentmenudetails?url=Menu%3Dsikkim-police%2Fhistory
  // https://kalimpong.gov.in/history/
  const interim=year>=1815&&year<1817;
  face[24506]=interim||year>=1861?face[24017]:-1;
  face[24708]=interim||year>=1835?face[24017]:-1;
  face[24706]=interim||year>=1850?face[24017]:-1;
  face[24707]=year>=1865?face[24017]:-1;
  face[24056]=face[24055]; // Dated Bihar pocket surrounded on both sides
  if(year>=1850){
   face[24057]=face[24058]=face[24059]=face[24017];
  }
  if(year>=1865)face[24599]=face[24063];
  face[24757]=face[24248];
  face[24362]=face[24360];
  face[24363]=face[24048];
  face[24364]=face[24365];
 }
}

// Several inland borders lay inside the coastal processing band. Where
// the old polygon crossed a land frontier, a mask intended for coastal
// overhangs cut a strip of open sea into the adjacent country. The
// historical edge already follows the atlas on these stretches. Release
// only the reviewed mask pieces, leaving both original fills in place.
const dryBorders={
 arabia:[
  ['libya',23.96,19.64,27.51,31.62],
  ['saudi-arabia',46.69,16.93,51.98,19.02], // Aden
  ['saudi-arabia',46.5,28.3,47.9,29.2], // Kuwait
  ['saudi-arabia',34.94,29.15,37.23,30], // Transjordan
  ['syria',36.05,32.25,38.72,33.35],
  ['iran',45.7,32.36,47.33,33.66],['iran',48.07,29.88,48.58,30.55]
 ],
 guyana:[['venezuela',-61.43,5.18,-59.7,8.35],['brazil',-60.76,1.15,-56.58,5.29]],
 'east-africa':[
  ['burundi',29.71,-4.5,30.9,-2.43],['rwanda',30.4,-2.43,30.94,-1.02],
  ['ethiopia',38.08,3.35,41.78,4.3]
 ],
 'west-africa':[['togo',-.06,6.91,.73,11.14],['liberia',-10.79,7.63,-10.35,8.18]],
 malaya:[['thailand',100.08,5.6,102.15,6.75]],
 'south-asia':[['thailand',97.9,10.32,99.55,17.56]]
};
export function protectDryBorders(region,display,world,repairs){
 if(!dryBorders[region])return;
 const tests=dryBorders[region].map(([key,...box])=>{
  const land=world.features.filter(f=>f.properties.country===key)
   .flatMap(f=>polygons(f.geometry)).filter(([r])=>{
    const [[w,s],[e,n]]=bounds(r);
    return w<box[2]&&s<box[3]&&e>box[0]&&n>box[1];
   }).map(p=>landIndex(p));
  assert(land.length,'Missing border neighbor '+key);
  return p=>{
   if(!within(p[0],box))return false;
   const q=insidePoint(p);
   // At the Shatt al-Arab, the detailed Iran and Iraq maps share
   // the surveyed bend. It falls just outside the coarse backdrop.
   if(key==='iran'&&same(p[0][0],[48.4469315,30.0189228]))return true;
   return q&&land.some(test=>test(q));
  };
 });
 display.water.features=display.water.features.filter(f=>{
  const old=polygons(f.geometry);
  const keep=old.filter(p=>{
   if(!tests.some(test=>test(p)))return true;
   repairs.push(bounds(p[0]));
   return false;
  });
  if(keep.length!==old.length)f.geometry=multi(keep);
  return keep.length;
 });
}
