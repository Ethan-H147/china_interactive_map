import assert from 'node:assert/strict';
import {polygons} from './geo-index.mjs';
import {borderingCell,bounds,cut,dissolveJoinedPieces,editHistoricalEdges,joinDatedPieces,same} from './empire-edges.mjs';

// In 1937 Burma became separately administered. The change of source at
// that date introduced a spurious "acquisition" of the edges of its own
// islands. Put those pieces on the matching side of the older dated frontier.
export function alignBurma(display,myanmar,bangladesh,repairs,extra){
 const {parts,move,replace,finish}=editHistoricalEdges(display,repairs,extra);
 const bordering=borderingCell(display,24844);
 const arakan=24617,pegu=24841,upper=24832;
 for(const p of [...parts(24844)]){
  let to=bordering(p);
  if(to===24948)to=pegu;
  if(to==null){
   // Detached islands of the Mergui Archipelago and delta have no
   // shared edge. Use the same acquisition as the adjacent island group.
   const [[x,y]]=bounds(p[0]);
   assert(y<16.5&&x>93&&x<99);
   to=x>97?arakan:pegu;
  }
  assert([arakan,pegu,upper,24664].includes(to));
  move(24844,p,to);
 }
 for(const [from,to] of [[24849,arakan],[24948,pegu]])for(const p of [...parts(from)])move(from,p,to);

 const vertices=new Set(display.faces.features.filter(f=>f.properties.f>=0).flatMap(f=>polygons(f.geometry).flat(2).map(String)));
 for(const f of myanmar.features){
  const id={'MM-012':arakan,'MM-006':arakan,'MM-017':pegu}[f.properties.id];
  if(!id)continue;
  for(const p of polygons(f.geometry)){
   if(p[0].some(q=>vertices.has(String(q))))continue;
   const [[w,s],[e,n]]=bounds(p[0]);
   assert(e-w<.06&&n-s<.06);
   parts(id).push(p);repairs.push([[w,s],[e,n]]);
  }
 }
 // A straight chord across the Naf ran through the middle of an
 // Arakan island. Follow both banks up to their existing shared junction.
 const bank=(collection,code)=>polygons(collection.features.find(f=>f.properties.id===code).geometry)[0][0];
 const west=bank(bangladesh,'BD20'),east=bank(myanmar,'MM-012');
 const fork=[92.265147,21.061103],north=[92.265076,21.061096];
 function patch(id,start,end,path){
  const p=parts(id).find(([r])=>r.some(q=>same(q,start)));
  const updated=[start,...path,end,...cut(p[0],end,start).slice(1)];
  replace(id,p,[[updated,...p.slice(1)]]);
  repairs.push(bounds([start,...path,end]));
 }
 parts(25837);parts(25835);
 patch(24063,[92.257091,20.981106],fork,[
  [92.2589937,21],[92.2669067,21],...cut(west,[92.266505,21.001445],north)
 ]);
 patch(arakan,fork,[92.2746828,21],[
  ...cut(east,north,[92.271598,21.000323]),[92.271689,21]
 ]);
 finish();
}

// Clipping each dated outline against modern Myanmar also captured
// pieces of Assam and Manipur on the far side of the divide. Before
// Upper Burma enters the chronology these were isolated colored strips,
// hundreds of kilometres from Arakan and Tenasserim. Keep the same
// frontier on the Indian side, including the estuary on the Naf.
// https://www.nam.ac.uk/explore/second-burma-war
// https://www.nam.ac.uk/explore/third-burma-war
export function alignAssamFrontier(display,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const upper=[24617,24626,24629,24664,24678,24693,24758,24759,24815,24935,24939,24940,24941];
 joinDatedPieces(edit,upper,24832,[93,22.89,97.6,28.3]);
 joinDatedPieces(edit,[24626,24815],24617,[92.9,21,94.2,22.9]);
 // Use only pieces sharing the Indian bank. Other polygons with the
 // same source IDs also occur in Ladakh and on distant islands.
 joinDatedPieces(edit,[24619,24672,24677],24083,[95.29,26.6,97.5,28.1]);
 joinDatedPieces(edit,[24527,24619,24694],24551,[93.41,23.81,94.24,24.1]);
 joinDatedPieces(edit,[24619,24643],24365,[93.3,23.55,95.03,25.99]);
 joinDatedPieces(edit,[24619,24624,24642,24647],24063,[92,20.8,95.2,26.3]);
 for(const id of [24063,24083,24365,24551,24617,24832])dissolveJoinedPieces(edit,id,[92,20.8,97.6,28.21]);
 edit.finish();
}

// The atlas's Burma outline is also the source for the neutral border.
// Between the Naf and the northern tripoint the two historical banks had
// a coarser, displaced line. Keep their separate acquisition dates, then
// splice the same survey into both banks, including the Arakan junction.
export function alignBurmaDivide(display,india,mm,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 joinDatedPieces(edit,[24248,24365],24083,[95.35,26.65,96.23,27.3]);
 joinDatedPieces(edit,[24248,24365,24078],24063,[94.58,25.42,95.11,26.22]);
 joinDatedPieces(edit,[24365],24063,[93.14,22.87,93.19,22.92]);
 joinDatedPieces(edit,[24365],24063,[93.34,23.60,93.44,23.73]);
 joinDatedPieces(edit,[24551],24083,[93.34,23.68,93.405,23.76]);
 for(const id of [24083,24063,24832])dissolveJoinedPieces(edit,id,[92.9,22.86,97.52,28.29]);

 // Keep the next interior vertex of each dated boundary. Each tie
 // between it and the survey also belongs to the cell on the other side.
 const shoulder=[95.070343,26.515121],manipur=[94.601972,25.550728];
 const churachand=[93.063087,24.200613],chin=[93.351242,23.6863],naf=[92.265076,21.061096];
 const upper=[97.402606,28.284849],tripoint=[97.345699,28.216399],naga=[95.099989,26.50588];
 const shomra=[94.649087,25.405831],tuivai=[93.326174,24.048525],tiau=[93.40916,23.720824];
 const split=[93.164139,22.910414],ridge=[93.182671,22.464836];
 // Two triangular offcuts separated the surveyed ridge from the
 // contemporary reference line. Keep the inland dates, including the
 // shorter extent in the wartime frames. This is a cartographic proxy
 // for the disputed eastern sector.
 assert.equal(joinDatedPieces(edit,[24662,24663],-1,[96.36,28.25,97.26,28.45]),2);
 const foot=[95.716499,28.379536],bend=[96.26229,28.408604],turn=[96.369579,28.55954];
 const apex=[96.188736,28.765244],tawang=[91.671954,27.495899];
 const tip=[97.350056,28.239264],fork=[97.350247,28.240266];
 edit.splice(24833,[apex,...cut(india,turn,tawang)]);
 edit.splice(24601,[foot,...cut(india,bend,turn),apex]);
 edit.splice(24083,[shoulder,...cut(mm,tripoint,naga).reverse(),...cut(india,tripoint,bend).slice(1),foot]);
 edit.splice(24063,[shoulder,...cut(mm,naga,shomra),manipur].reverse());
 edit.splice(24551,[manipur,...cut(mm,shomra,tuivai),churachand].reverse());
 edit.splice(24083,[churachand,...cut(mm,tuivai,tiau),chin].reverse());
 edit.splice(24063,[chin,...cut(mm,tiau,naf)].reverse());
 edit.splice(24617,[ridge,...cut(mm,split,naf)]);
 // The last few kilometres at the northern end use slightly different
 // vertex spacing. Carry every intermediate point into the Burmese side.
 edit.splice(24832,[...cut(mm,upper,fork),...cut(india,tripoint,tip).reverse(),...cut(mm,tripoint,split).slice(1),ridge]);
 edit.finish();
}
