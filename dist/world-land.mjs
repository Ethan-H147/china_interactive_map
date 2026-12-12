import {getMapScene} from './map-scene.mjs';
import {addBorderPreviews} from './border-previews.mjs';
import {addGlobeOverview} from './globe-overview.mjs';
import {addAntarcticCap} from './antarctic-cap.mjs';
import {backgroundLandColor,syncBackgroundLand} from './map-palette.mjs';
import {addWorkerSource} from './geo-pack.mjs';
import {internationalLineSourceOptions,internationalBorderPaint} from './adaptive-lines.mjs';

export {addBorderPreviews};

// One in-flight request per layer group. Keep the coarse map after a network
// failure and retry on the next zoom gesture, never on every render frame.
function onZoom(map,root,threshold,load,kind,changed){
 if(!root||map.getZoom()>=threshold)return load();
 root.defer(kind);
 let pending=false;
 function start(){
  if(pending||map.getZoom()<threshold)return;
  pending=true;
  load().then(()=>{
   map.off('zoom',start);
   root.resume(kind);changed();
  }).catch(error=>{
   console.warn('Atlas detail unavailable:',kind,error);
   map.once('zoomstart',()=>{pending=false;start();});
  });
 }
 map.on('zoom',start);
}
async function addDetailedLand(map){
 // Tiles at maxzoom always keep full detail, so tolerance only thins sub-pixel points below it.
 // At 0 every lower zoom keeps all 4.2M points: about 2.4 GB in the map worker, which a phone
 // browser cannot hold. 0.375 px (MapLibre's default) keeps it near 240 MB on phones.
 await addWorkerSource(map,'world-land','data/world-land.bin',{
  type:'geojson',tolerance:globalThis.AtlasEntry?.lowMemory?.375:0,buffer:64,maxzoom:8,
  attribution:'World land: <a href="https://www.naturalearthdata.com/">Natural Earth</a> (public domain) · <a href="data/world-land-sources.json">Atlas sources &amp; licenses</a> · © OpenStreetMap contributors'
 });
 // Background land and country outlines come from one shared topology.
 // These features never enter country routing or acquire a clickable-country palette.
 // Beneath the overview's land, which may have been added first.
 map.addLayer({id:'world-land',metadata:{atlas:{role:'land',landPalette:true}},type:'fill',source:'world-land',paint:{
  'fill-color':backgroundLandColor(),'fill-antialias':false
 }},map.getLayer('globe-overview-land')?'globe-overview-land':undefined);
 // China's non-atlas land neighbours at the precision of China's outline, in a band along it
 // (build-china-neighbours.mjs), so they meet China without gaps; loaded after the world map.
 // Each polygon is its own feature (polygon-parts.mjs), unsimplified like the other portals. China's
 // own displayed land, under its simplified portal, is in the portal grey.
 // Sub-pixel tile simplification, as for China's own fills.
 addWorkerSource(map,'china-neighbour-land','data/china-neighbours.bin',{type:'geojson',tolerance:.25,maxzoom:12},'parts').then(()=>{
  // China's own land is left out while China's map is open (app.js syncPortals keeps this current).
  map.addLayer({id:'china-neighbour-land',metadata:{atlas:{role:'land'}},type:'fill',source:'china-neighbour-land',filter:['!',['in',['get','country'],['literal',globalThis.AtlasCountries?.countries[globalThis.document?.documentElement.dataset.atlas]?.snapshot?.replaces||(globalThis.document?.documentElement.dataset.atlas==='china'?['china']:[])]]],paint:{'fill-color':backgroundLandColor(),'fill-antialias':false}},map.getStyle().layers[map.getStyle().layers.findIndex(l=>l.id==='world-land')+1]?.id);
 }).catch(error=>console.warn('China neighbours',error));
}

export {createModernContext} from './modern-context.mjs';
const overviews=new WeakMap(),caps=new WeakMap();
// The globe overview's land and borders and the pole cap are all a map that opens on the
// overview (Antarctica) draws besides its own country, so app.js adds them before that view
// and the rest of world land after it. Each is added once per map.
export function addOverview(map){
 if(!overviews.has(map))overviews.set(map,addGlobeOverview(map).catch(error=>{console.warn('Globe overview unavailable',error);return null;}));
 return overviews.get(map);
}
export function addPoleCap(map){if(!caps.has(map))caps.set(map,addAntarcticCap(map));return caps.get(map);}
// deferBorderPreviews: a map that opens on the globe overview draws no detailed borders in its
// first view, so their 2 MB file is requested after it (app.js).
export async function addWorldLand(map,{deferBorderPreviews=false,changed=()=>{}}={}){
 const overview=addOverview(map);
 const outlines=addWorkerSource(map,'world-country-outlines','data/world-country-outlines.bin',{...internationalLineSourceOptions,attribution:'Country outlines: <a href="https://www.naturalearthdata.com/">Natural Earth</a> · reconciled atlas display edges'}).then(()=>true,error=>{console.warn('World country outlines',error);return false;});
 const root=await overview;
 // Start fetching before the overview-to-detail handoff. Views already
 // zoomed in and browsers without the overview load immediately.
 const land=onZoom(map,root,4.5,()=>addDetailedLand(map),'land',changed);
 const borders=deferBorderPreviews?null:onZoom(map,root,3.5,()=>addBorderPreviews(map),'borders',changed);
 await Promise.all([land,borders]);
 await addPoleCap(map);
 // Root-tile globe land can paint over small inland holes when zoomed in.
 // Keep these permanent water surfaces above land fills and below all
 // borders, matching the current sea palette and fading for satellite imagery.
 const nzWater='new-zealand-inland-water';
 // Fetch independent water sources concurrently, retaining draw order below.
 await Promise.all([
  addWorkerSource(map,'canada-lake-water','data/canada-lakes.bin',{type:'geojson',tolerance:0,maxzoom:12,buffer:64},'parts'),
  addWorkerSource(map,'narva-reservoir-water','data/russia/baltic-water.bin',{type:'geojson',tolerance:0,maxzoom:16,buffer:64,attribution:'Narva Reservoir: © OpenStreetMap contributors'},'parts'),
  addWorkerSource(map,'major-lake-water','data/major-lake-cutouts.bin',{type:'geojson',tolerance:0,maxzoom:16,buffer:128,attribution:'Lake surfaces: Natural Earth (public domain) · <a href="data/major-lake-cutouts-sources.json">Sources</a>'},'parts'),
  addWorkerSource(map,'americas-inland-water','data/americas-inland-water.bin',{type:'geojson',tolerance:0,maxzoom:16,buffer:128},'parts'),
  addWorkerSource(map,nzWater,'data/europe/new-zealand/inland-water.bin',{
  type:'geojson',tolerance:.25,maxzoom:16,buffer:128,
  attribution:'Lake surfaces: © Toitū Te Whenua LINZ · <a href="data/europe/new-zealand/sources.json">Sources</a>'
 },'parts')
 ]);
 // Use the base palette so changing from night to day restores water too.
 const seaColor=getMapScene(map)?.basePaint('background','background-color')??map.getPaintProperty('background','background-color');
 map.addLayer({id:'canada-lake-water',source:'canada-lake-water',type:'fill',metadata:{atlas:{role:'water',sea:true,satellite:{fill:'fade'}}},paint:{'fill-color':seaColor,'fill-antialias':false}});
 map.addLayer({id:'narva-reservoir-water',source:'narva-reservoir-water',type:'fill',filter:['==',['get','osmRelation'],1310009],metadata:{atlas:{role:'water',sea:true,satellite:{fill:'fade'}}},paint:{'fill-color':seaColor,'fill-antialias':false}});
 map.addLayer({id:'major-lake-water',source:'major-lake-water',type:'fill',metadata:{atlas:{role:'water',sea:true,satellite:{fill:'fade'}}},paint:{'fill-color':seaColor,'fill-antialias':false}});
 map.addLayer({id:'americas-inland-water',source:'americas-inland-water',type:'fill',metadata:{atlas:{role:'water',sea:true,satellite:{fill:'fade'}}},paint:{'fill-color':seaColor,'fill-antialias':false}});
 map.addLayer({id:nzWater,source:nzWater,type:'fill',metadata:{atlas:{role:'water',sea:true,satellite:{fill:'fade'}}},paint:{'fill-color':seaColor,'fill-antialias':false}});
 if(await outlines)map.addLayer({id:'world-country-outlines',type:'line',source:'world-country-outlines',metadata:{atlasInternationalBorder:true,atlas:{role:'border'}},layout:{'line-join':'round','line-cap':'round'},paint:internationalBorderPaint()});
 globalThis.addEventListener?.('atlas-developer-change',()=>syncBackgroundLand(map));
}
