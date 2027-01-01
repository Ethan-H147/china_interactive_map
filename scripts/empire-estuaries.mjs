import assert from 'node:assert/strict';
import clip from 'polygon-clipping';
import {polygons} from './geo-index.mjs';
import {bounds,cut,contours,editHistoricalEdges,line,multi,same,within} from './empire-edges.mjs';

// Keep the neutral context consistent with a repaired shore where the
// administrative polygons extend across an estuary. Cut only the excess
// inside the reviewed window. Never erase an island or its base fill.
function trimBackdrop(display,land,window,repairs){
 const [w,s,e,n]=window;
 const intersects=([r])=>{
  const [[x,y],[X,Y]]=bounds(r);
  return x<e&&X>w&&y<n&&Y>s;
 };
 const rect=[[[w,s],[e,s],[e,n],[w,n],[w,s]]];
 const sea=clip.difference(rect,...land.filter(intersects));
 for(const f of display.faces.features){
  if(f.properties.f>=0)continue;
  const parts=polygons(f.geometry);
  if(!parts.some(intersects))continue;
  f.geometry=multi(parts.flatMap(p=>intersects(p)?clip.difference(p,sea):[p]));
 }
 repairs.push([[w,s],[e,n]]);
}

export function alignBengal(display,india,bangladesh,country,repairs,extra){
 const physical=country('BGD');
 const {parts,move,replace,finish}=editHistoricalEdges(display,repairs,extra);
 const id=24017;
 const mainland=parts(id).find(([r])=>r.some(p=>same(p,[88.942391,21.933356])));
 const coast=clip.union(...[...india.features,...bangladesh.features]
  .filter(f=>['IN-WB','BD40'].includes(f.properties.id)).map(f=>polygons(f.geometry)));
 // The modern Indo-Bangladeshi frontier clipped the Sundarbans in two.
 // The snapshot uses one coastline through both halves of the delta.
 const west=[88.949364,22.069985],mouth=[89.044182,21.849513];
 const shore=cut(coast[0][0],west,mouth);
 const islands=[88.8,21.55,89.11,21.94];
 const onBorder=([r])=>within(r,islands)&&r.some(([x])=>x>=88.94);
 for(const p of [...parts(id)])if(onBorder(p))move(id,p,-1);
 for(const p of coast.slice(1).filter(onBorder))parts(id).push(p);
 const creeks=coast[0].slice(1).filter(r=>within(r,[89.04,22,89.07,22.14]));
 // The division boundaries run across the open mouth of the Meghna.
 // Rejoin the surviving Natural Earth riverbanks at their original
 // vertices and retain the detailed modern islands east of the channel.
 const a=[90.205728,21.804809],b=[91.219199,22.506949];
 const river=cut(physical[0][0],[91.176566,22.536419],[90.217621,21.813463]).reverse();
 // The Chattogram administrative outline follows a maritime boundary
 // off Sandwip. Return to the physical coast before the seaward step,
 // meeting the dated triangle on its original northern vertex.
 const north=[91.411053,22.704996],south=[91.762573,22.320532];
 const bay=cut(physical[0][0],[91.754405,22.374661],[91.498709,22.727281]).reverse();
 const path=[...shore,...cut(mainland[0],mouth,a).slice(1),...river,
  ...cut(mainland[0],b,north),...bay,...cut(mainland[0],south,west)];
 replace(id,mainland,[[path,...mainland.slice(1),...creeks]]);
 const riverIslands=[90.29,21.83,91.22,23.4];
 for(const p of [...parts(id)])if(within(p[0],riverIslands)&&p[0][0][0]<90.9)move(id,p,-1);
 const delta=physical.slice(1).filter(([r])=>within(r,riverIslands));
 assert.equal(delta.length,17);
 parts(id).push(...delta);
 for(const p of [...parts(24102)]){
  assert(within(p[0],[91,22.5,91.35,22.72]));
  move(24102,p,within(p[0],[91.28,22.69,91.34,22.72])?id:-1);
 }
 repairs.push(bounds(shore),bounds(river));
 trimBackdrop(display,[...parts(id),...parts(24099),...parts(24100)],[91.41,22.256,91.805,22.733],repairs);
 trimBackdrop(display,parts(id),[88.92,21.59,89.13,22.13],repairs);
 // Follow the last bend above the Meghna mouth. Stopping at 22.772
 // leaves a triangular tab between the two banks.
 trimBackdrop(display,parts(id),[90.2,21.76,91.224,22.772],repairs);
 trimBackdrop(display,parts(id),[90.37,22.771,90.407,22.777],repairs);
 finish();
}
function latitude(path,from,y){
 const i=path.findIndex(p=>same(p,from)),[x1,y1]=path[i],[x2,y2]=path[i+1];
 assert(y1<y&&y<y2);
 const p=[x1+(x2-x1)*(y-y1)/(y2-y1),y];
 path.splice(i+1,0,p);return p;
}

// The coastal refinement followed the neighboring Wouri estuary all
// the way down the French side. Join the two regions at the two
// vertices where the dated boundary already meets the modern shore.
export function alignCameroons(display,cameroon,nigeria,borders,repairs,extra){
 const {parts,move,replace,finish}=editHistoricalEdges(display,repairs,extra);
 const id=23849,west=[9.336254,3.91695],east=[11.207125,6.427086];
 const source=contours({...cameroon,features:cameroon.features.filter(f=>['CM007','CM010'].includes(f.properties.id))});
 const mainland=parts(id).find(([r])=>r.some(p=>same(p,west)));
 const coast=cut(source[0][0],west,east);
 assert.equal(coast.length,2133);
 const rest=cut(mainland[0],east,west);
 repairs.push(bounds(cut(mainland[0],west,east)),bounds(coast));
 replace(id,mainland,[[[...coast,...rest.slice(1)],...mainland.slice(1)]]);
 for(const p of [...parts(id)])if(within(p[0],[9.4,3.8,9.7,4.04]))move(id,p,-1);
 // Rejoin the coast on the two banks of the Cross River. The
 // intervening channel is open water. Inland, both faces use the
 // surveyed Nigerian frontier down to the same estuary vertex.
 function trace(owner,a,b,path){
  const p=parts(owner).find(([r])=>r.some(q=>same(q,a))&&r.some(q=>same(q,b)));
  const old=cut(p[0],a,b),rest=cut(p[0],b,a);
  assert(old.length<150,'Unexpected Cameroons perimeter');
  replace(owner,p,[[path.concat(rest.slice(1,-1),[path[0]]),...p.slice(1)]]);
  repairs.push(bounds(old),bounds(path));
 }
 const nigerian=contours(nigeria),ng=nigerian[0][0],cm=source[0][0];
 const fork=[8.622563,4.905161],channel=[8.59283,4.807564];
 const river=[fork,...cut(cm,[8.618916,4.903264],channel)];
 trace(23837,[8.558116,4.814439],fork,[[8.558116,4.814439],
  ...cut(ng,[8.564359,4.819528],[8.592208,4.80733]),...river.slice().reverse()]);
 trace(23849,fork,[8.546702,4.79921],[...river,
  ...cut(cm,channel,[8.547945,4.802709]).slice(1),[8.546702,4.79921]]);
 trace(23826,[8.546702,4.79921],[8.549164,4.804185],
  [[8.546702,4.79921],[8.547945,4.802709],[8.549164,4.804185]]);

 const u=[8.399939,4.792547],w=[8.475841,4.70893],bend=[8.503031,4.706733],shore=[8.534226,4.716805];
 const westBank=[8.476168,4.693911],eastBank=[8.508512,4.705661];
 for(const p of [...parts(23826)])if(within(p[0],[8.38,4.73,8.401,4.79]))move(23826,p,-1);
 trace(23826,u,w,cut(ng,u,westBank));
 trace(23853,w,bend,cut(ng,westBank,eastBank));
 trace(23837,bend,shore,[...cut(ng,eastBank,[8.531638,4.712167]),shore]);
 // At Bakassi the five dated lines run through a narrow tidal
 // channel. Carve out only the open water between the two banks,
 // keeping the dated ownership on each side and both river islands.
 const tip=[8.538976,4.701767],end=[8.593534,4.486369];
 trace(23849,shore,end,[shore,...cut(cm,tip,end)]);
 for(const p of [...parts(23849)])if(within(p[0],[8.643,4.484,8.645,4.485]))move(23849,p,-1);
 const outlet=[8.674332,4.557076];
 trace(23849,end,outlet,cut(cm,end,outlet));
 const sandbanks=[8.6,4.48,8.68,4.56];
 const estuary=parts(id).find(([r])=>r.some(q=>same(q,outlet)));
 const kept=estuary.filter(r=>!within(r,sandbanks));
 assert.equal(estuary.length-kept.length,2);
 // Snap the two sub-metre cuts where the sandbank meets the shore.
 const [bar]=source.find(([r])=>within(r,sandbanks));
 const shared=bar.map(q=>same(q,[8.624507,4.48485])?[8.624511,4.484849]:
  same(q,[8.615183,4.485808])?[8.615181,4.485808]:q);
 replace(id,estuary,[kept,[shared]]);
 const inlet=[cut(ng,[8.531638,4.712167],[8.564359,4.819528])
  .concat(cut(cm,[8.551209,4.802211],tip),[[8.531638,4.712167]])];
 const bay=[8.5,4.7,8.57,4.82];
 // Clip only a short arc on each mainland polygon. A polygon
 // difference on the full mainland would also simplify distant coasts.
 const trim=(id,a,b,via)=>{
  const [r]=parts(id).find(([r])=>r.some(q=>same(q,a)));
  const [main,...islets]=clip.difference([[...cut(r,a,b),via,a]],inlet);
  const keep=[main,...islets].find(([ring])=>ring.some(q=>same(q,via)));
  assert(keep[0].some(q=>same(q,a))&&keep[0].some(q=>same(q,b)));
  const path=cut(keep[0],a,b);
  assert(!path.some(q=>same(q,via)));
  trace(id,a,b,path);
  parts(id).push(...[main,...islets].filter(p=>p!==keep));
 };
 trim(23826,[8.477721,4.721508],[8.553045,4.914371],[8.47,4.91]);
 trim(23849,channel,[8.530595,4.693452],[8.62,4.7]);
 for(const id of [23837,23850,23853,23855,23859,23860]){
  for(const p of [...parts(id)])if(p[0].some(q=>within([q],bay))){
   replace(id,p,clip.difference(p,inlet));
  }
 }
 const islands=nigerian.slice(1).filter(([r])=>within(r,[8.55,4.79,8.59,4.82]));
 assert.equal(islands.length,2);
 const left=[8.562194,4.799027],right=[8.571964,4.804545];
 const small=islands.find(([r])=>r.some(q=>same(q,left)));
 small[0]=[...cut(small[0],right,left),...cut(cm,[8.571776,4.803531],[8.563786,4.800091]).reverse(),right];
 parts(23837).push(...islands);
 repairs.push(bounds(inlet[0]));

 // The two separate Northern Cameroons sections are bounded in the
 // east by the same frontier as the adjoining Nigerian districts.
 // Preserve the historical internal lines and the dated transitions.
 const frontier=borders.features.find(f=>f.properties.pair==='CMR-NGA').geometry.coordinates.slice().reverse();
 const j=[11.203296,6.53779],corner=[11.200899,6.436595],meeting=[11.198752,6.437072];
 trace(23849,[11.207125,6.427086],corner,cut(cm,[11.207125,6.427086],meeting));
 trace(23860,corner,j,cut(cm,meeting,j));
 const a=[11.538107,6.824],b=[12.821788,8.966],c=[12.887338,9.340209];
 const d=[13.145543,9.522523],e=[14.177687,12.52658];
 const x=latitude(frontier,[11.583033,6.821772],6.824),y=latitude(frontier,[12.833112,8.954341],8.966);
 const k=[12.903543,9.340296],l=[13.148242,9.520255],m=[14.18594,12.524923];
 trace(23837,j,a,cut(frontier,j,x));
 trace(23926,a,b,cut(frontier,x,y));
 trace(23837,b,c,cut(frontier,y,k));
 trace(23926,d,e,cut(frontier,l,m));
 // Keep the matching endpoints of their shared inland edge as well.
 const inland=cut(parts(23840).find(([r])=>r.some(q=>same(q,e)))[0],d,e);
 const lake=[13.570292,13.705643];
 trace(23840,c,lake,[...cut(frontier,k,l),...inland.slice(1,-1),...cut(ng,m,[13.610545,13.70838]),lake]);
 finish();
}

// The atlas's Qatar coastline and Saudi boundary meet at the inlets
// on either side of the peninsula. The old 0.05-degree staircase cut
// across Khor Al Adaid and stranded pieces of the opposite shore.
export function alignQatar(display,qatar,repairs,extra){
 const {parts,replace,move,finish}=editHistoricalEdges(display,repairs,extra);
 const [main,...islands]=contours(qatar);
 const id=23428,a=[50.854833,24.907917],b=[51.564755,24.910349];
 const old=parts(id).find(([r])=>r.some(q=>same(q,a)));
 const path=cut(main[0],a,b);
 const ring=path.concat(cut(old[0],b,a).slice(1));
 replace(id,old,[[ring,...old.slice(1)]]);
 repairs.push(bounds(cut(old[0],a,b)),bounds(path));
 const south=([r])=>within(r,[50.7,24.44,51.7,24.9]);
 for(const p of [...parts(id)])if(south(p))move(id,p,-1);
 for(const p of islands.filter(south)){
  parts(id).push(p);repairs.push(bounds(p[0]));
 }
 finish();
}

// The eastern boundary runs from 48 E, 8 N to 49 E, 9 N and then
// follows the meridian to the Gulf of Aden. See British Foreign Office,
// Italian Somaliland, Handbook 128, p. 2 (Anglo-Italian Protocol, 1894).
// https://arcadia.sba.uniroma3.it/bitstream/2307/5257/1/Italian%20Somaliland.pdf#page=8
export function alignSomaliland(display,world,repairs,extra){
 const {parts,replace,finish}=editHistoricalEdges(display,repairs,extra);
 const [main,...islands]=contours({type:'FeatureCollection',features:world.features.filter(f=>f.properties.country==='somalia')});
 const id=23998,a=[46.97923,7.996567],b=[48.983955,11.244659];
 const previous=parts(id).find(([r])=>r.some(q=>same(q,a)));
 const removed=cut(previous[0],a,b),p=removed.at(-2);
 assert(same(p,[49.014912,11.254593]));
 const end=[49,b[1]+(49-b[0])*(p[1]-b[1])/(p[0]-b[0])];
 // Retain the dated eastern limit. At Zeila the original cutter left
 // two partial islands and a wedge reaching across the Djibouti border.
 const zeila=[43.354286,11.413671],ethiopia=[47.98824,8.00411];
 const west=cut(main[0],zeila,ethiopia);
 const coast=cut(previous[0],b,zeila);
 const outline=[...coast,...west.slice(1),[48,8],[49,9],end,b];
 replace(id,previous,[[outline,...previous.slice(1)]]);
 const group=([r])=>within(r,[43.32,11.4,43.5,11.55]);
 const before=parts(id).filter(group),after=islands.filter(group);
 assert.equal(before.length,3);
 assert.equal(after.length,3);
 for(const old of before)replace(id,old,[]);
 parts(id).push(...after);
 for(const [r] of after)repairs.push(bounds(r));
 repairs.push(bounds(removed),bounds(west));
 finish();
}

// The original settlement mask was a rectangle. Follow the generalized
// land boundary instead, fitting the headlands and harbour entrances to
// the existing Yemen coast. The timeline uses a single footprint for
// Aden, not a survey of each successive acquisition.
// https://www.britishempire.co.uk/images2/adenstate1965map.jpg
// https://www.britishempire.co.uk/images2/aden1922map.jpg
export function alignAden(display,yemen,repairs,extra){
 const {parts,replace,move,finish}=editHistoricalEdges(display,repairs,extra);
 const city=23439,protectorate=23440;
 const [main,...islands]=contours(yemen);
 const land=[[44.806002,12.770703],[44.8154,12.7803],[44.8295,12.7905],
  [44.8402,12.7972],[44.8528,12.8098],[44.8622,12.8164],[44.8864,12.8311],
  [44.8981,12.8331],[44.9248,12.8374],[44.9455,12.8453],[44.9698,12.8693],
  [44.9824,12.8791],[44.9888,12.8847],[44.9947,12.8928],[45.0345,12.91],
  [45.0473,12.9165],[45.0739,12.925],[45.091049,12.928873]];
 const west=land[0],east=land.at(-1),a=[44.759029,12.766945],b=[45.095592,12.936301];
 const nearby=ring=>within(ring,[44.8,12.72,45.06,12.86]);
 const settlement=[cut(main[0],west,east).concat(land.slice(0,-1).reverse()),...main.slice(1).filter(nearby)];
 const p=parts(protectorate).find(([r])=>r.some(q=>same(q,a)));
 // Two vintages of the protectorate outline cross the same bay near
 // Khor Umayrah. The older line had become a gap after the 1922
 // transition, cutting the beach off from its own hinterland.
 // https://www.raf.mod.uk/what-we-do/our-history/air-historical-branch/regional-studies-post-coldwar-narratives/flight-from-the-middle-east-by-acm-sir-david-lee/#page=191
 const point=[43.891465,12.649648];
 const perimeter=[...cut(main[0],point,west),...land.slice(1),...cut(main[0],east,b).slice(1),...cut(p[0],b,point).slice(1)];
 replace(protectorate,p,[[perimeter,...p.slice(1)]]);
 // The coarse clip had split both peninsulas along diagonal seams
 // and assigned fragments of the coast west of the bay to Aden.
 for(const id of [city,23442])for(const q of [...parts(id)])move(id,q,-1);
 parts(city).push(settlement,...islands.filter(([r])=>nearby(r)));
 for(const id of [protectorate,23444,23445,25860]){
  for(const q of [...parts(id)])if(within(q[0],[43.82,12.56,44.75,12.83]))move(id,q,-1);
 }
 adenFrontier({parts,move,replace},main[0],repairs);
 repairs.push(bounds(settlement[0]),bounds(cut(p[0],point,b)),bounds(cut(main[0],point,west)));
 finish();
}

// In the Levant the regional clip both doubled back along latitude
// 32.8 and classified a staircase of inland Syria as open water.
// Follow the existing shared frontier around Galilee instead, retaining
// the mandate's common river line with Transjordan to the south.
// https://www.palquest.org/en/historictext/41057/british-french-demarcation-line-between-syria-and-palestine
export function alignLevant(display,world,repairs,extra){
 const {parts,replace,splice:shore,finish}=editHistoricalEdges(display,repairs,extra);
 const modern=(...ids)=>contours({type:'FeatureCollection',features:world.features.filter(f=>ids.includes(f.properties.country))})[0];
 const [west]=modern('israel','palestine'),[east]=modern('jordan');
 const a=[35.565612,32.607546],b=[35.087315,32.991736],c=[35.861288,32.735514];
 const meeting=[35.642696,32.681363];
 const river=[a,...cut(west,[35.566287,32.607942],meeting)];
 function splice(id,start,end,path){
  const p=parts(id).find(([r])=>r.some(q=>same(q,start)));
  const old=cut(p[0],start,end);
  replace(id,p,[[path.concat(cut(p[0],end,start).slice(1)),...p.slice(1)]]);
  repairs.push(bounds(old),bounds(path));
 }
 splice(23402,a,b,[...river,...cut(west,meeting,b).slice(1)]);
 splice(23417,c,a,[...cut(east,c,meeting),...river.reverse().slice(1)]);
 // The two backdrop surveys leave narrow triangular holes between
 // their shared vertices. Retain the existing Jordanian bank and
 // close the dry background all the way to the opposite bank.
 const gaps=modern('syria','jordan').slice(1).filter(r=>within(r,[35.66,32.68,35.76,32.74]));
 assert.equal(gaps.length,2);
 display.faces.features.push({type:'Feature',properties:{f:-1},geometry:multi(gaps.map(r=>[r]))});
 for(const ring of gaps)repairs.push(bounds(ring));
 // Keep the mandate and the Sinai edge on the same path all the
 // way to the Mediterranean. Use a single junction south of Eilat.
 const sinai=contours({type:'FeatureCollection',features:world.features.filter(f=>f.properties.country==='egypt')})
  .find(([r])=>r.some(q=>same(q,[34.21864,31.32621])))[0];
 const redSea=[34.883074,29.488974],mediterranean=[34.21864,31.32621];
 const taba=[34.909236,29.498542],border=cut(west,mediterranean,taba);
 // The coarse junction doubled back for 2.5 km along the beach.
 // Keep the coastline continuous and end the shared line on land.
 shore(23400,[...cut(sinai,[34.806687,29.395377],redSea),
  ...cut(west,[34.904325,29.493186],[34.910826,29.496286]),...border.slice().reverse(),
  ...cut(sinai,mediterranean,[34.149274,31.276956]).slice(1)]);
 // Join the two sides of the gulf at one coastal point. This preserves
 // the timeline's generalized Jordan extent, including the southern end.
 const aqaba=[34.97846,29.542887],inland=[34.989833,29.651964];
 const arava=cut(east,[34.997177,29.628245],aqaba);
 shore(23402,[...cut(west,[34.539609,31.654404],mediterranean),...border.slice(1),
  ...cut(west,[34.910826,29.496286],[34.976515,29.5426]),...arava.slice().reverse(),inland]);
 shore(23417,[inland,...arava,...cut(east,aqaba,[34.953197,29.348782]).slice(1)]);
 const mask=display.water.features.find(f=>polygons(f.geometry).some(([r])=>r.some(q=>same(q,[35.6686869,33.15]))));
 assert(mask?.geometry.type==='Polygon'&&within(mask.geometry.coordinates[0],[35.6,32.79,35.86,33.32]));
 repairs.push(bounds(mask.geometry.coordinates[0]));
 display.water.features=display.water.features.filter(f=>f!==mask);

 // Transjordan and Iraq share the same source junctions in all their
 // frames. The old generalized lines left a triangular water gap at
 // the Saudi corner. Follow the Saudi edge of that gap exactly.
 const saudi=modern('saudi-arabia')[0],a1=[39.154465,32.107845],b1=[39.204812,32.159183];
 const start=[34.953197,29.348782];
 shore(23417,[...cut(east,start,a1),...cut(saudi,b1,a1).reverse().slice(1),...cut(east,b1,c).slice(1)]);
 // Two overlap cells followed the old coarse lines. Keeping them
 // would double paint Jordan and Iraq and leave detached pieces on
 // the opposite side of the frontier when the neighboring mandate
 // is inactive. Retire only those shapes, preserving all IDs.
 // https://agda.ae/en/archives/TNA/FCO/8/627
 for(const [id,count,window] of [[25858,1,[38.67,31.91,39.151,32.12]],[25857,8,[48.01,29.83,48.56,30.49]]]){
  assert.equal(parts(id).length,count);
  for(const p of [...parts(id)]){
   assert(within(p[0],window));
   repairs.push(bounds(p[0]));
   replace(id,p,[]);
  }
 }
 const corner=[...cut(east,a1,b1),...cut(saudi,b1,a1).slice(1)];
 display.faces.features.push({type:'Feature',properties:{f:-1},geometry:multi([[corner]])});
 repairs.push(bounds(corner));

 // The source for the mandate is one fixed footprint. The 34 N
 // coastal cutoff interrupted its frontier with Iran and sliced Lake
 // Tharthar in half. Keep the land and all of its actual lake rings
 // together. A clipped fragment near Mandali now belongs to the bank.
 const iraq=modern('iraq');
 for(const p of [...parts(23415)]){
  if(p[0].length>1000)replace(23415,p,[iraq]);
  else{
   assert(within(p[0],[45.84,33.62,45.86,33.64]));
   replace(23415,p,[]);
  }
 }
 // Use the two sides of the same 90-segment Iraq–Kuwait survey.
 // Only the northern shoreline of Kuwait and Warbah were split here.
 const kw=contours({type:'FeatureCollection',features:world.features.filter(f=>f.properties.country==='kuwait')});
 shore(23416,cut(kw[0][0],[48.018749,29.949862],[46.70015,29.087259]));
 const warbah=([r])=>within(r,[48,29.94,48.17,30.04]);
 const old=parts(23416).filter(warbah),whole=kw.filter(warbah);
 assert.equal(old.length,3);
 assert.equal(whole.length,1);
 for(const p of old)replace(23416,p,[]);
 parts(23416).push(...whole);
 repairs.push(bounds(whole[0][0]));
 const missed=kw.filter(([r])=>within(r,[48.46,28.64,48.71,29.09]));
 assert.equal(missed.length,2);
 for(const p of missed){
  parts(23416).push(p);
  repairs.push(bounds(p[0]));
 }
 finish();
}

// In the interior, the clipping band mistook part of the Saudi frontier
// for sea. Restore the two retained Cliopatria paths on either side of
// 1936, intersected with the same Yemen boundary as the territory record.
// Only the two small pieces of the old frontier leave the protectorate.
function adenFrontier({parts,move,replace},main,repairs){
 const id=23440,late=23447,early=23448;
 const a=[47.726488,17.6054184],b=[46.950115,16.614723];
 const north=[47.5075611,17.2188671],tip=[47.5030166,17.2075039];
 const turn=[47.502117,17.193314],corner=[47.4973417,17.193314];
 const fork=[47.4412058,17.1017045],bend=[47.420269,17.064737],join=[47.3647704,17.0567443];
 const end=[47.025729,16.950001];
 const frontier=[a,north,tip,turn,corner,[47.466702,17.116701],[47.466675,17.116685],
  [47.454529,17.109541],fork,bend,join,[47.1833,16.950001],end,b];
 const p=parts(id).find(([r])=>r.some(q=>same(q,a)));
 // The western land frontier meets the strait at Ra's Hisn Murad.
 // https://commons.wikimedia.org/wiki/File:Perim_and_Bab-el-Mandeb_Peninsula.png
 // https://www.geonames.org/74659/ra-s-hisn-murad.html
 const west=[43.593681,12.886029],cape=[43.504779,12.674788],east=[43.531122,12.688976];
 const path=frontier.concat(cut(p[0],b,west).slice(1),[[43.504,12.68]],cut(main,cape,east),cut(p[0],east,a).slice(1));
 replace(id,p,[[path,...p.slice(1)]]);
 repairs.push(bounds(cut(p[0],a,b)),bounds(cut(p[0],west,east)),bounds([cape,west]));
 for(const i of [id,early,late])for(const q of [...parts(i)]){
  if(within(q[0],[46.5,16.6,47.8,17.62]))move(i,q,-1);
 }
 parts(late).push([[b,end,[47,16.950001],[46.9729929,16.9860361],b]],[[corner,turn,tip,corner]]);
 parts(early).push([[join,bend,fork,[47.437145,17.099316],join]],[[north,a,[47.599998,17.450001],north]]);
}

// Perim is present in the physical map but outside the dated mainland
// mask. It joined the Aden settlement in 1857 and was administered with
// South Arabia after 1963. The earlier occupation ended within 1799.
// https://www.qdl.qa/archive/81055/vdc_100029481177.0x000004
// https://digitallibrary.un.org/record/3810458/files/A_6700_Rev-1%28PartII%29-EN.pdf#page=142
export function alignPerim(display,data,yemen,repairs,extra){
 const island=yemen.features.flatMap(f=>polygons(f.geometry)).find(([r])=>within(r,[43.38,12.63,43.45,12.68]));
 assert(island&&island[0].length>600);
 // Neutral, water and the Canadian coast corrections already have IDs.
 const id=Math.max(data.faces.features.length+2,data.configs[0].face.length);
 const owners=new Map();
 for(const [year,{config}] of Object.entries(data.years)){
  const c=data.configs[config],owner=+year<1857?-1:c.face[23439];
  if(owners.has(config))assert.equal(owners.get(config),owner);
  owners.set(config,owner);
 }
 for(const [index,owner] of owners){
  const {face}=data.configs[index];
  while(face.length<id)face.push(-1);
  assert.equal(face.length,id);
  face.push(owner);
 }
 display.faces.features.push({type:'Feature',properties:{f:id},geometry:multi([island])});
 repairs.push(bounds(island[0]));
 for(const ring of island)extra.push(line(id,-1,ring));
 return id;
}

// The Trucial States use the ARE footprint throughout their dated run.
// Its southern frontier and both Oman enclaves should coincide with the
// existing preview lines, even where they meet the shore at Musandam.
// Retain the dated islands elsewhere in the Gulf.
export function alignEmirates(display,emirates,repairs,extra){
 const {parts,replace,move,finish}=editHistoricalEdges(display,repairs,extra);
 const id=23429,[main,...islands]=contours(emirates);
 const a=[51.858345,23.981466],b=[56.04921,25.894971];
 const p=parts(id).find(([r])=>r.some(q=>same(q,a)));
 const coast=cut(main[0],a,b);
 const inlet=[55.495337,25.480353],port=[55.465788,25.442096];
 const bay=cut(main[0],inlet,port);
 const ring=coast.concat(cut(p[0],b,inlet).slice(1),bay.slice(1),cut(p[0],port,a).slice(1));
 repairs.push(bounds(bay));
 const eastern=r=>within(r,[56.15,25.18,56.39,25.60]);
 const western=r=>within(r,[51.6,24.2,51.7,24.38]);
 const holes=p.slice(1).filter(r=>!eastern(r));
 replace(id,p,[[ring,...holes,...main.slice(1).filter(eastern)]]);
 repairs.push(bounds(cut(p[0],a,b)),bounds(coast));
 for(const q of [...parts(id)]){
  // The 53.4 E block lies entirely offshore, even at full detail.
  if(eastern(q[0])||western(q[0])||within(q[0],[53.399,24.31,53.45,24.41]))move(id,q,-1);
 }
 for(const q of islands)if(eastern(q[0])||western(q[0])){
  parts(id).push(q);
  repairs.push(bounds(q[0]));
 }
 finish();
}

// The coastal cut turned inland up the Corentyne. Reuse its shared
// bank with Suriname right up to the existing vertex at the estuary.
export function alignGuiana(display,guyana,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 edit.splice(23169,cut(contours(guyana)[0][0],[-56.604503,1.936124],[-57.189367,5.559957]));
 edit.finish();
}
