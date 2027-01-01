// Prepare the retained historical geometry for the shared vector renderer.
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {polygons} from './geo-index.mjs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {alignBechuanaland} from './bechuanaland-seam.mjs';
import {alignLimpopo} from './limpopo-seam.mjs';
import {closeSurveyHoles,alignCanadianSurvey,alignLakeBanks} from './empire-canada-frontier.mjs';
import {alignCanadianLand} from './canadian-land.mjs';
import {alignGambia,gambiaDates,alignGoldCoast,alignNorthwestFrontier,alignRiverSettlements,alignWestAfricanFrontiers,restoreDryFrontier} from './empire-frontiers.mjs';
import {trimCoastalFolds} from './empire-edges.mjs';
import {alignNorthAmericanShores,canadianClaims,restorePostLand,restoreEasternPostLand,restoreStLawrenceBanks} from './empire-north-america.mjs';
import {alignBrunei} from './brunei-seam.mjs';
import {alignAden,alignBengal,alignCameroons,alignEmirates,alignGuiana,alignLevant,alignPerim,alignQatar,alignSomaliland} from './empire-estuaries.mjs';
import {alignAsianFrontiers,alignHimalayanFoothills,alignIndianDates,protectDryBorders,repairCoastalGrid} from './empire-grid.mjs';
import {alignAntarctic,alignCyprus,alignFalklands,alignIreland,alignMaldives,alignMediterranean,alignNewZealandIslands,alignPacific,alignJava,alignTerritoryViews,clearWorldOverhangs,matchContext} from './empire-islands.mjs';
import {alignMalaya,alignMalayStates} from './malaya-coast.mjs';
import {alignAssamFrontier,alignBurma} from './burma-coast.mjs';
import {alignFrenchSettlements,alignWesternIndia} from './india-enclaves.mjs';
import {alignCapeRivers,alignKenyaCoast,alignNile,alignProtectorate,alignRedSea,alignRhodesia,alignSouthAfrica,alignSudan,alignVictoria} from './empire-africa.mjs';
import {alignNatal} from './empire-natal.mjs';
import {alignAlberta} from './alberta-seam.mjs';
import {alignOregonSeam} from './oregon-seam.mjs';
// Pieces with identical owners on every date can share one feature-state ID.
// Keep their original rings and holes, including disconnected islands.
export function groupHistoricalFaces(configs){
 const groups=new Map(),representatives=[];
 const ids=configs[0].face.map((_,i)=>{
  const owners=configs.map(config=>config.face[i]);
  if(owners.every(owner=>owner<0))return -1;
  const key=owners.join(',');
  if(!groups.has(key)){groups.set(key,representatives.length);representatives.push(i);}
  return groups.get(key);
 });
 return {ids,representatives};
}

function compactPartition(retained){
 const {ids,representatives}=groupHistoricalFaces(retained.configs);
 // Allocate IDs in the original order so local fixes only affect local tiles.
 const pairs=new Map();
 const pair=({l,r})=>{l=ids[l]??-1;r=ids[r]??-1;return l<r?[r,l]:[l,r];};
 for(const arc of retained.arcs.features){
  const [l,r]=pair(arc.properties);
  if(l!==r)pairs.set(l+','+r,null);
 }
 const repairs=alignAlberta(retained);
 const faces=retained.faces.features.flatMap(({properties:{f},geometry})=>ids[f]<0?[]:[{type:'Feature',properties:{id:ids[f]},geometry}]);
 for(const {properties,geometry} of retained.arcs.features){
  const [l,r]=pair(properties);
  if(!geometry||l===r)continue;
  const key=l+','+r;
  if(!pairs.get(key))pairs.set(key,{type:'Feature',properties:{l,r},geometry:{type:'MultiLineString',coordinates:[]}});
  pairs.get(key).geometry.coordinates.push(geometry.coordinates);
 }
 retained.configs=retained.configs.map(config=>({...config,face:representatives.map(i=>config.face[i])}));
 return {faces,edges:[...pairs.values()].map(f=>f||{geometry:null}),repairs,count:representatives.length};
}
export async function prepareAtlanticHistory(root,country){
 const {decodeData}=await import(pathToFileURL(root+'/dist/geo-pack.mjs'));
 const base='dist/data/europe/'+country+'/history/',pins=[];
 const pinned=file=>{const bytes=fs.readFileSync(root+'/'+file);pins.push({file,sha256:createHash('sha256').update(bytes).digest('hex')});return bytes;};
 const read=async file=>decodeData(pinned(file));
 const retained=await read(base+'borders.bin');
 const fc=features=>({type:'FeatureCollection',features});
 let faces=[],edges=[],waters=[],partition,bechuanaland,brunei,limpopo,canadianLand;
 const empireRepairs=[],empireEdges=[],baseLand=[];
 const land=f=>({...f,properties:{id:f.properties.f,...(f.properties.f<0?{neutral:true}:{})}});
 if(country==='canada'){
  partition=compactPartition(retained);
  ({faces,edges}=partition);
 }else if(country==='united-states'){
  const display=await read(base+'coastal-display.bin');
  if(display.historySource!==retained.source.sha256)throw Error('US coast does not match chronology');
  faces=display.faces.features.map(land);edges=display.arcs.features;waters=display.water.features;
  // Compile the existing Canadian context into this source rather than starting
  // a second runtime renderer for Rupert's Land.
  const canada=await read('dist/data/europe/canada/history/borders.bin'),offset=retained.faces.features.length;
  const used=new Set(),configs=[],frames=new Map(),years={};
  for(const [year,dated]of Object.entries(retained.years)){
   const context=+year<=1869?canada.configs[canada.years[Math.max(+year,1866)].config]:null;
   const contextUnit=context?.units.find(u=>u.key==='ruperts-land');
   const key=dated.config+':'+(contextUnit?canada.years[Math.max(+year,1866)].config:'none');
   if(!frames.has(key)){
    const config=structuredClone(retained.configs[dated.config]);
    if(contextUnit){const index=config.units.length;config.units.push(contextUnit);
     context.face.forEach((owner,f)=>{if(context.units[owner]===contextUnit){config.face[offset+f]=index;used.add(f);}});
    }
    frames.set(key,configs.length);configs.push(config);
   }
   years[year]={...dated,config:frames.get(key)};
  }
  for(const config of configs)for(let id=0;id<offset+canada.faces.features.length;id++)if(config.face[id]==null)config.face[id]=-1;
  retained.configs=configs;retained.years=years;
  faces.push(...canada.faces.features.filter(f=>used.has(f.properties.f)).map(f=>({...f,properties:{id:offset+f.properties.f}})));
  edges.push(...canada.arcs.features.filter(f=>used.has(f.properties.l)||used.has(f.properties.r)).map(f=>({...f,properties:{...f.properties,l:used.has(f.properties.l)?offset+f.properties.l:-1,r:used.has(f.properties.r)?offset+f.properties.r:-1}})));
 }else if(country==='united-kingdom'){
  const replaced=new Set(retained.coasts.flatMap(entry=>entry.faces));
  faces=retained.faces.features.filter(f=>!replaced.has(f.properties.f)).map(land);
  edges=retained.arcs.features.filter(f=>!replaced.has(f.properties.l)&&!replaced.has(f.properties.r));
  const regions=async path=>(await read('dist/data/'+path+'/first.bin')).regions;
  let eastAfrica,southAfrica,perim,settlements;
  const borders=await read('dist/data/country-border-previews.bin');
  const world=await read('dist/data/world-land.bin');
  const countryLand=id=>fc(world.features.filter(f=>f.properties.country===id));
  const iran=await regions('europe/iran');
  // The retained Natural Earth map units have the physical shore before
  // the historical clipping grid. No network lookup is needed.
  const outlines=JSON.parse(gunzipSync(pinned('scripts/boundary-sources/uk-history/outlines.json.gz')));
  const physical=code=>polygons(outlines.world.find(f=>f.properties.code===code).geometry);
  const coasts=new Map(),packages=[];
  let canadianSurvey;
  for(const entry of retained.coasts){
   const display=await read(base+entry.file);
   if(entry.id!=='south-africa')repairCoastalGrid(entry.id,display,empireRepairs,empireEdges);
   // The Australian cells form a complete, non-overlapping land partition.
   // Keep them as the backdrop even outside the years of British rule.
   if(entry.id==='australia')baseLand.push(...display.faces.features.filter(f=>f.geometry.coordinates.length).map(f=>f.properties.f));
   if(entry.id==='new-zealand')alignNewZealandIslands(display,retained,await regions('europe/new-zealand'),empireRepairs,empireEdges);
   if(entry.id==='antarctic')coasts.set('antarctica',alignAntarctic(display,await read('dist/data/antarctica/coast.bin'),empireRepairs,empireEdges));
   if(entry.id==='falklands')coasts.set('argentina',alignFalklands(display,retained,empireRepairs,empireEdges));
   if(entry.id==='mediterranean'){
    alignCyprus(display,retained,await regions('europe/cyprus'),empireRepairs,empireEdges);
    const greece=await regions('europe/greece');
    alignMediterranean(display,await regions('europe/spain'),greece,await regions('europe/albania'),world,empireRepairs,empireEdges);
   }
   if(entry.id==='guyana')alignGuiana(display,await regions('europe/guyana'),empireRepairs,empireEdges);
   if(entry.id==='south-asia'){
    const india=await regions('europe/india'),bangladesh=await regions('europe/bangladesh');
    alignFrenchSettlements(display,india,empireRepairs,empireEdges);
    alignWesternIndia(display,india,retained.faces.features.length,empireRepairs,empireEdges);
    // These three maps normally get their land from the India adapter.
    // Without it the UK overview turned into ocean at detail zoom.
    // Use their existing joined outlines under all years, before the
    // estuary masks trim the seaward part of the Bangladesh divisions.
    for(const key of ['nepal','bhutan','bangladesh']){
     const context=await read('dist/data/europe/'+key+'/context.bin');
     for(const f of context.features)display.faces.features.push({...f,properties:{f:-1}});
    }
    alignBengal(display,india,bangladesh,physical,empireRepairs,empireEdges);
    coasts.set('sundarbans',bangladesh.features.filter(f=>f.properties.id==='BD40').flatMap(f=>polygons(f.geometry)));
    alignMaldives(display,await regions('europe/maldives'),empireRepairs,empireEdges);
    const myanmar=await regions('europe/myanmar');
    alignBurma(display,myanmar,bangladesh,empireRepairs,empireEdges);
    alignAssamFrontier(display,empireRepairs,empireEdges);
    const pakistan=await regions('europe/pakistan');
    alignAsianFrontiers(display,india,pakistan,bangladesh,myanmar,world,empireRepairs,empireEdges);
    // Upper Burma is a single dated partition here. After independence
    // its edge still meets the China backdrop more precisely than the
    // coarse gray layer, including where a narrow neutral tile drops out.
    baseLand.push(24832);
    const bengal=await read('dist/data/europe/india/second/IN-WB.bin');
    alignHimalayanFoothills(display,india,bengal.regions,empireRepairs,empireEdges);
    await alignNorthwestFrontier(display,retained,pakistan,empireRepairs,empireEdges);
    const afghanistan=await regions('europe/afghanistan');
    await restoreDryFrontier(display,world,pakistan,fc([...iran.features,...afghanistan.features]),
     [60.7,25.304,74.683,37.182],empireRepairs);
    matchContext(display,world.features.filter(f=>['iran','pakistan'].includes(f.properties.country)),
     [...iran.features,...pakistan.features],[[61.516,25.15,61.745,25.328]],empireRepairs);
   }
   if(entry.id==='western-pacific'){
    const coast=alignPacific(display,await regions('europe/papua-new-guinea'),await regions('europe/solomon-islands'),empireRepairs,empireEdges);
    coasts.set('papua-new-guinea',coast);
   }
   if(entry.id==='java'){
    const base='dist/data/archipelago/indonesia-';
    const districts=[];
    for(const code of ['ID33','ID35'])districts.push(...(await read(base+code+'.bin')).second.features);
    alignJava(display,(await read(base+'overview.bin')).first,districts,empireRepairs,empireEdges);
   }
   if(entry.id==='west-africa'){
    alignCameroons(display,await regions('europe/cameroon'),await regions('europe/nigeria'),borders,empireRepairs,empireEdges);
    await alignWestAfricanFrontiers(display,retained,world,empireRepairs,empireEdges);
    alignRiverSettlements(display,empireRepairs,empireEdges);
    const districts=await read('dist/data/europe/gambia/second/GM04.bin');
    settlements=alignGambia(display,await regions('europe/gambia'),districts.regions,empireRepairs,empireEdges);
    alignGoldCoast(display,retained,await regions('europe/ghana'),empireRepairs,empireEdges);
   }
   if(entry.id==='east-africa'){
    alignSomaliland(display,world,empireRepairs,empireEdges);
    eastAfrica=display;
   }
   if(entry.id==='south-africa'){
    const modern=await read('dist/data/southern-africa/botswana/first.bin');
    bechuanaland=alignBechuanaland(retained,display,modern.regions);
    limpopo=alignLimpopo(retained,display,bechuanaland.extra);
    const reference={};
    for(const id of ['zambia','malawi','tanzania'])reference[id]=await regions('europe/'+id);
    for(const id of ['eswatini','lesotho'])reference[id]=await regions('southern-africa/'+id);
    alignRhodesia(retained,display,eastAfrica,borders,reference,empireRepairs,empireEdges);
    alignSouthAfrica(retained,display,bechuanaland.extra,reference,empireRepairs,empireEdges);
    repairCoastalGrid(entry.id,display,empireRepairs,empireEdges);
    alignCapeRivers(display,bechuanaland.extra,empireRepairs,empireEdges);
    southAfrica=display;
   }
   if(entry.id==='arabia'){
    const reference={};
    for(const id of ['kenya','uganda','tanzania'])reference[id]=await regions('europe/'+id);
    alignVictoria(retained,eastAfrica,display,reference,empireRepairs,empireEdges);
    alignNile(display,world,physical,empireRepairs,empireEdges);
    alignSudan(retained,display,eastAfrica,world,borders,empireRepairs,empireEdges);
    alignKenyaCoast(eastAfrica,reference.kenya,reference.tanzania,borders,empireRepairs,empireEdges);
    alignProtectorate(eastAfrica,empireRepairs,empireEdges);
    alignLevant(display,world,empireRepairs,empireEdges);
    const iraq=countryLand('iraq');
    await restoreDryFrontier(display,world,iraq,iran,[44.23,30,48.548,37.348],empireRepairs);
    await restoreDryFrontier(display,world,iraq,await regions('europe/turkey'),
     [42.22,36.972,44.91,37.542],empireRepairs);
    const yemen=await regions('europe/yemen');
    alignAden(display,yemen,empireRepairs,empireEdges);
    perim=alignPerim(display,retained,yemen,empireRepairs,empireEdges);
    const sudan=await read('scripts/boundary-sources/coastal-oceania/SDN-adm0.geojson.gz');
    alignRedSea(display,retained,sudan,empireRepairs,empireEdges);
    alignEmirates(display,await regions('europe/united-arab-emirates'),empireRepairs,empireEdges);
    alignQatar(display,await regions('europe/qatar'),empireRepairs,empireEdges);
   }
   if(entry.id==='north-america'){
    const modern=await read('dist/data/europe/canada/first.bin');
    const us='dist/data/europe/united-states/history/';
    const survey=JSON.parse(gunzipSync(pinned('scripts/boundary-sources/us-canada/ibc-v1.3.geojson.gz')));
    const claims=canadianClaims(await read('dist/data/europe/canada/history/borders.bin'));
    const localEdges=[];
    alignNorthAmericanShores(retained,display,modern.regions,await read(us+'borders.bin'),
     await read(us+'coastal-display.bin'),survey,claims,empireRepairs,localEdges);
    const patches=closeSurveyHoles(display,borders,empireRepairs,localEdges);
    const arcs=fc([...display.arcs.features,...localEdges].filter(e=>e.geometry));
    canadianLand=await alignCanadianLand(retained,{...display,arcs},modern.regions,claims);
    empireEdges.push(...localEdges);
    canadianSurvey={display,arcs,patches,regions:modern.regions};
   }
   if(entry.id==='malaya'){
    const country=await read('dist/data/europe/brunei/context.bin');
    const malaysia=await read('dist/data/southeast-asia/malaysia-first.bin');
    const districts=await read('dist/data/southeast-asia/malaysia/MY-13.bin');
    brunei=alignBrunei(display,country,malaysia,districts,retained);
    coasts.set('brunei',[...country.features,...malaysia.features].flatMap(f=>polygons(f.geometry)));
    alignMalaya(display,malaysia,(await read('dist/data/southeast-asia/singapore-first.bin')).regions,empireRepairs,empireEdges);
    const negeri=await read('dist/data/southeast-asia/malaysia/MY-05.bin');
    alignMalayStates(display,malaysia,negeri,retained,empireRepairs,empireEdges);
   }
   protectDryBorders(entry.id,display,world,empireRepairs);
   packages.push(display);
   console.log('Prepared',entry.id,display.faces.features.length,'physical cells');
  }
  // The overview water package contains shared lake cutouts and source overhangs.
  // It becomes ordinary water features in the same tile source and fill layer.
  const overview=await read(base+retained.coastWater);
  const water=overview.features||overview.water?.features;
  if(!water)throw Error('Unsupported UK overview water');
  // Append any extra survey chronologies after the original regional
  // IDs have been assigned. All coasts keep their existing draw order.
  if(canadianSurvey){
   const {display,arcs,regions,patches}=canadianSurvey,extra=[];
   await alignCanadianSurvey(retained,{faces:display.faces,arcs},regions,borders,patches,empireRepairs,extra);
   // Use the regional survey here. The lower-resolution overview mask
   // merely clears the world backdrop underneath this layer.
   alignLakeBanks({faces:display.faces,arcs},regions,display.water.features,empireRepairs,extra);
   empireEdges.push(...extra);
  }
  alignIndianDates(retained);
  restorePostLand(retained);
  gambiaDates(retained,settlements);
  await alignNatal(southAfrica,bechuanaland.extra,retained,read,empireRepairs,empireEdges);
  for(const display of packages){
   for(const f of display.faces.features)faces.push(land(f));
   for(const e of display.arcs.features)edges.push(e);
   waters.push(...display.water.features);
  }
  alignIreland(retained,empireRepairs);
  alignTerritoryViews(retained,faces,perim);
  await clearWorldOverhangs(read,world,faces,waters,empireRepairs,coasts);
  edges.push(...bechuanaland.extra,...brunei.extra,...empireEdges);
  waters.push(...water);
  trimCoastalFolds(faces,edges,waters,empireRepairs);
 }else throw Error('Unsupported tiled chronology: '+country);
 const faceCount=partition?.count??Math.max(retained.faces.features.length,...faces.map(f=>f.properties.id+1));
 const neutralId=country==='united-kingdom'?retained.faces.features.length:faceCount,waterId=neutralId+1;
 faces=faces.map(f=>f.properties.id<0?{...f,properties:{id:neutralId,neutral:true}}:f);
 faces.push(...waters.map(f=>({...f,properties:{id:waterId,water:true}})));
 edges=edges.map((f,id)=>!f.geometry?null:({...f,properties:{id,l:f.properties.l??-1,r:f.properties.r??-1,coast:!!f.properties.coast,selectionOnly:!!f.properties.selectionOnly}})).filter(Boolean);
 const seam=country==='united-states'?alignOregonSeam(faces,edges):null;
 const data={...retained,faces:fc(faces),arcs:fc(seam?.edges||edges)};
 if(country==='united-kingdom'){
  restoreEasternPostLand(data,empireRepairs);
  restoreStLawrenceBanks(data,empireRepairs);
 }
 const inputSha256=createHash('sha256').update(JSON.stringify(pins)).digest('hex');
 // The North American package's neutral geometry is its full modern land
 // union (reconcileNorthAmerica returns neutral: land), not a coastal band.
 // It owns the US/Canadian backdrop even after their historical units leave.
 return {data,inputSha256,sources:pins,empireRepairs,repairs:partition?.repairs||seam?.repairs||[...bechuanaland.repairs,...brunei.repairs,...limpopo,...canadianLand,...empireRepairs],extra:{country,...(baseLand.length?{baseLand}:{}),faceCount:partition?.count??Math.max(faceCount,waterId+1,data.configs[0].face.length),...(partition?{interiorOnly:true}:{}),replaceContexts:country==='united-kingdom'?['united-states','canada']:[],coasts:retained.coasts?.map(({bounds,areas,minZoom})=>({bounds,areas,minZoom}))}};
}
