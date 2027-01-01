import assert from 'node:assert/strict';
import {polygons,landIndex} from './geo-index.mjs';
import {bounds,editHistoricalEdges,same,cut,within} from './empire-edges.mjs';

// Use the very same shared coast and enclave rings as the India map. The
// four French settlements are separate from their surroundings except in the
// dated occupations already represented by the Indian chronology.
export function alignFrenchSettlements(display,india,repairs,extra){
 const {parts,replace,move,splice,finish}=editHistoricalEdges(display,repairs,extra);
 const state=code=>polygons(india.features.find(f=>f.properties.id===code).geometry);
 const remove=(id,b)=>{for(const p of [...parts(id)])if(within(p[0],b))move(id,p,-1);};
 function put(id,p){parts(id).push(p);repairs.push(bounds(p[0]));}
 function restore(id,code,start,end,select,adjust=path=>path){
  const previous=parts(id).find(([r])=>r.some(p=>same(p,start)));
  const [main,...islands]=state(code);
  const path=adjust(cut(main[0],start,end)),rest=cut(previous[0],end,start);
  const holes=main.slice(1).filter(r=>within(r,select));
  const ring=[...path,...rest.slice(1)];
  replace(id,previous,[[ring,...previous.slice(1),...holes]]);
  for(const p of islands)if(within(p[0],select))put(id,p);
  repairs.push(bounds(path),bounds(cut(previous[0],start,end)));
 }

 // The southern clipping line also squared off Dhanushkodi. Both
 // banks meet the atlas shoreline again on the same stretch of sand.
 splice(24112,cut(state('IN-TN')[0][0],[79.384386,9.194399],[79.40209,9.195372]));
 const east=[79.55,10.54,79.98,12.13];
 for(const id of [24168,24169,24171,24368,24370,25838,25839])remove(id,east);
 restore(24112,'IN-TN',[79.858598,10.553211],[79.901727,12.091487],east,path=>{
  // The clipped Karaikal cell is free after restoring the actual
  // enclave. Reuse it for Tranquebar so the other 1846 acquisitions
  // sharing the old template retain their own dates.
  assert.equal(parts(24370).length,0);
  put(24370,tranquebar(path));
  return path;
 });
 const west=[75.49,11.50,75.69,11.77];
 for(const id of [24163,24166,24167])remove(id,west);
 restore(24164,'IN-KL',[75.517188,11.71653],[75.610719,11.50723],west);
 const delta=[82.15,16.56,82.42,16.995];
 remove(24184,delta);
 remove(24266,[82.35,16.9,82.37,16.95]);
 remove(24180,[82.24,16.84,82.38,16.995]);
 remove(24180,[82.31,16.56,82.35,16.62]);
 restore(24181,'IN-AP',[82.345215,16.735676],[82.283706,17.001071],delta);

 for(const p of state('IN-PY')){
  const [[x,y]]=bounds(p[0]);
  put(x<76?24166:x>82?24184:y<11.1?24171:24168,p);
 }
 // The generalized trapezoid was over Calcutta and shifted between
 // editions. Retain the adjacent cells' other dated transitions.
 for(const [from,to] of [[24019,24015],[24020,24015],[24021,24015],[24023,24015],[24377,24380],[24378,24380],[24375,24041],[24376,24379],[24043,24017],[24025,24015],[24373,24015]]){
  for(const p of [...parts(from)])if(within(p[0],[88.3,22.58,88.55,22.8]))move(from,p,to);
 }
 const town=chandernagore();
 const bengal=parts(24017).find(p=>landIndex(p)(town[0]));
 assert(town.every(landIndex(bengal)));
 replace(24017,bengal,[[...bengal,town]]);
 put(24020,[town.slice().reverse()]);
 finish();
}

// Danish Tranquebar. Approximate the inland boundary from figure 3
// (c. 1810). The western and northern limits are generalized where the
// map is indistinct. Preserve the common edge with French Karaikal and
// use the exact atlas shore, including the short inlet north of the fort.
// https://dwis.dk/images/Dokumenter/Specialer/Indien/Brimnes.Konstruktion_og_beherskelse_af_Indien.rhus_1991.pdf#page=28
// The 1480px scan has about 360px per half Danish mile. Register the
// fort to Dansborg and follow the sheet's north arrow.
// https://forts.in/forts/fort-dansborg/
function tranquebar(path){
 const trace=[
  [316,966],[303,962],[291,952],[294,936],[291,927],[296,908],[294,894],[298,878],
  [297,859],[286,849],[276,843],[269,831],[258,823],[254,813],[254,790],[241,796],
  [231,795],[227,786],[230,769],[215,777],[202,778],[195,781],[178,782],[174,761],
  [174,739],[166,724],[174,703],[171,688],[177,666],[170,639],[174,620],[165,600],
  [162,580],[180,566],[191,556],[203,556],[218,550],[233,557],[247,554],[255,546],
  [261,548],[265,567],[275,569],[291,562],[305,561],[318,553],[326,546],[339,552],
  [353,556],[373,563],[391,573],[407,585],[422,601],[440,594],[455,589],[468,582],
  [477,571],[489,560],[502,553],[513,544],[529,535],[552,529],[565,522],[577,506],
  [582,494],[587,476],[588,452],[598,442],[602,415],[606,399],[592,403],[578,400],
  [563,396],[545,400],[535,404],[520,404],[500,410],[509,393],[518,386],[514,378],
  [505,367],[507,349],[504,332],[507,313],[502,288],[511,273],[513,243],[533,241],
  [569,243],[597,242],[621,232]
 ];
 const round=x=>Math.round(x*1e7)/1e7;
 const a=[79.808072,10.999939];
 const border=trace.map(([x,y])=>{
  const u=x-773,v=775-y;
  return [round(79.8558+(u-.02*v)*10.46/109250),round(11.0246+(v+.02*u)*10.46/110620)];
 });
 const lat=border.at(-1)[1],i=path.findIndex(p=>same(p,[79.85557,11.042692]));
 assert(i>0&&same(path[i+1],[79.857115,11.086209]));
 const [x,y]=path[i],[u,v]=path[i+1],b=[round(x+(u-x)*(lat-y)/(v-y)),lat];
 path.splice(i+1,0,b);
 const inland=[a,...border,b],shore=cut(path,a,b),k=path.findIndex(p=>same(p,a));
 path.splice(k,shore.length,...inland);
 return [[...shore,...inland.slice(0,-1).reverse()]];
}

// Surveyor General's Office, French Settlement of Chandernagore (1872).
// https://commons.wikimedia.org/wiki/File:Map_of_French_Chandannagar.jpg
// Approximate trace in the 960px scan, at 298px/mile on the true meridian.
// Register the Governor's House to the Archaeological Survey of India site:
// https://asikolkata.in/monument-sites/dupleix-palace/
function chandernagore(){
 const points=[
  [524,117],[551,126],[592,139],[640,154],[629,177],[622,200],[620,209],[635,211],
  [660,218],[674,222],[663,268],[647,266],[645,281],[647,289],[642,315],[634,316],
  [626,347],[618,377],[628,385],[637,390],[639,400],[650,405],[675,413],[680,416],
  [685,407],[697,409],[701,401],[712,407],[711,412],[729,429],[734,437],[700,468],
  [689,483],[676,505],[654,524],[635,545],[614,573],[593,601],[567,632],[543,664],
  [527,687],[518,710],[514,740],[515,777],[505,809],[508,873],[512,909],[529,934],
  [538,959],[554,985],[573,1010],[582,1029],[590,1063],[596,1085],[602,1120],[602,1153],
  [567,1144],[533,1138],[489,1128],[447,1117],[401,1101],[367,1093],[346,1088],[317,1085],
  [294,1080],[260,1068],[233,1063],[204,1047],[197,1038],[177,997],[182,962],[182,944],
  [196,913],[192,881],[188,856],[182,840],[185,826],[208,776],[218,763],[224,753],
  [226,728],[218,711],[202,685],[199,667],[201,646],[217,569],[228,537],[235,510],
  [240,504],[254,502],[261,492],[278,465],[296,438],[309,422],[315,395],[322,385],
  [337,378],[354,353],[366,333],[375,310],[389,284],[402,267],[407,243],[413,219],
  [428,210],[477,195],[494,161],[506,141],[524,117]
 ];
 const metre=1609.344/298,lon=88+22/60+8/3600,lat=22+51/60+23/3600;
 const round=n=>Math.round(n*1e6)/1e6;
 return points.map(([x,y])=>[round(lon+(x-505)*metre/102650),round(lat+(736-y)*metre/110735)]);
}

// Several vintages of the same foreign exclaves were overlaid along
// Bombay Presidency. Trace each margin once, retaining the inland seams.
export function alignWesternIndia(display,india,neutralId,repairs,extra){
 const neutral={type:'Feature',properties:{f:neutralId},geometry:{type:'MultiPolygon',coordinates:[]}};
 display.faces.features.push(neutral);
 const {parts,move,replace,finish}=editHistoricalEdges(display,repairs,extra);
 const state=code=>polygons(india.features.find(f=>f.properties.id===code).geometry);
 const find=(id,point)=>parts(id).find(([r])=>r.some(p=>same(p,point)));
 function discard(ids,box){
  for(const id of ids)for(const p of [...parts(id)])if(within(p[0],box))move(id,p,-1);
 }
 function revise(id,a,b,path,holes,add=[]){
  const p=find(id,a);
  assert(same(path[0],a)&&same(path.at(-1),b));
  const ring=path.concat(cut(p[0],b,a).slice(1));
  replace(id,p,[[ring,...p.slice(1).filter(r=>!holes||!within(r,holes)),...add]]);
  repairs.push(bounds(path),bounds(cut(p[0],a,b)));
 }
 const north=24008,south=24210,gujarat=state('IN-GJ')[0];
 const mh=state('IN-MH')[0][0],ka=state('IN-KA')[0][0];
 const goa=[73.64,14.6,74.59,15.82];
 discard([north,24317,24318,24365],goa);
 const start=[73.675382,15.727022],fork=[74.118354,15.652041],end=[74.085688,14.900642];
 const point=[74.308659,15.374485],inland=[74.519356,15.264675];
 const join=[point,[74.394484,15.341756],inland];
 revise(north,start,inland,[...cut(mh,start,fork),...cut(ka,fork,point).slice(1),...join.slice(1)],goa);
 revise(south,inland,end,[...join.slice().reverse(),...cut(ka,point,end).slice(1)]);

 const daman=[72.7,20.01,73.26,20.5];
 discard([24169,24389,24390,24391,24561,24562],daman);
 const dist=24112,hi=[72.868538,20.491614],edge=[72.904114,20.414881];
 const low=[72.821236,20.367663],tip=[72.837257,20.343388];
 const corner=[72.992439,20.407675];
 const coast=gujarat[0];
 revise(dist,hi,corner,[...cut(coast,hi,edge),corner]);
 // The same coast south of Daman is a separate, earlier holding.
 const thin=find(dist,tip),stop=[72.810005,20.353645];
 const rest=cut(thin[0],stop,tip);
 replace(dist,thin,[[[...rest,low,...cut(coast,low,stop).slice(1)]]]);
 repairs.push(bounds(thin[0]));
 // Dadra and Nagar Haveli are two separate pockets. The smaller of
 // them is a hole in Gujarat, detached from the main territory.
 const dadra=gujarat.slice(1).find(r=>within(r,daman));
 const nagar=state('IN-DH').find(([r])=>within(r,[72.9,20,73.25,20.365]))[0];
 revise(north,corner,tip,[corner,...cut(coast,edge,low),tip],daman,[dadra,nagar]);
 repairs.push(bounds(dadra),bounds(nagar));
 const from=[70.875804,20.722859],to=[71.049958,20.730944];
 revise(north,from,to,cut(coast,from,to));
 // Keep the foreign settlements neutral on both sides of their borders.
 // This is the existing neutral scene ID, never a selectable British unit.
 parts(neutralId).push(...state('IN-GA'),...state('IN-DH'),[dadra]);
 alignDatedShores(parts,move);
 finish();
 neutral.properties.f=-1;
}

// Disconnected pieces of the same Bombay coast were assigned to different
// outline revisions. A revision must not cut holes in the succeeding one.
function alignDatedShores(parts,move){
 const box=[72.72,18.574,73.16,19.4];
 for(const [to,from] of [
  [24007,[23999,24001,24003,24005,24013]],
  [24008,[24002,24004,24006,24507,24553,24556,24557]],
  [24088,[24000,24580,24582]]
 ])for(const id of from)for(const p of [...parts(id)])if(within(p[0],box))move(id,p,to);

 // Comparing the acquisition dates across successive outlines exposes
 // small pieces that leave British India even as both neighbors stay.
 // Use the existing longer-lived ownership of the adjoining coast. The
 // French and Portuguese settlements above retain their own timelines.
 for(const [to,from] of [
  [24008,[24507]],[24088,[24583]],[24551,[24705]], // Gujarat and Konkan
  [24112,[24400,24456,24318,24169]],[24516,[24737]],[24464,[24741,24742]],
  [24271,[24276,24278]],[24275,[24310,24312]], // Malabar
  [24175,[24396]],[24181,[24227,24231]], // Coromandel
  [24017,[24104,24111,24093,24094,24095,24203]] // Bengal
 ])for(const id of from)for(const p of [...parts(id)])move(id,p,to);
}
