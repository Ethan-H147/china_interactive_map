import {addWorkerSource} from './geo-pack.mjs';
import {countryFill} from './settings.mjs';
import {getMapScene} from './map-scene.mjs';
import {backgroundLandColor} from './map-palette.mjs';
import {internationalBorderPaint} from './adaptive-lines.mjs';
import {attachBorderHandoff,createBorderZoomPolicy} from './border-handoff.mjs';
import './countries.js';
const ids=['globe-overview-land','globe-overview-borders'];
const unclaimed=open=>['all',['!=',['coalesce',['get','claimedBy'],''],open],['any',['!',['has','claimants']],['in',open||'-',['get','claimants']]]];
export async function addGlobeOverview(map){
 let ready=false,disposed=false,bordersVisible=false,handoff,lastCountry,activeCountry=globalThis.AtlasEntry?.current||'start',paintedCountry=activeCountry,pendingCountry,replaceLand=[];
 const wrapHooks=new Map(),borderZoom=createBorderZoomPolicy();
 const pinSources=()=>{for(const id of ids){
  const source=map.getSource(id);if(source)source.reparseOverscaled=false;
  const manager=map.style?.tileManagers?.[id];
  if(manager&&typeof manager.handleWrapJump==='function'&&!wrapHooks.has(manager)){
   const native=manager.handleWrapJump;
   // A globe's single root tile already covers every longitude. Re-keying it
   // when the camera normalizes across the date line needlessly reloads it.
   const handle=function(lng){if(map.getProjection()?.type==='globe'){this._prevLng=lng;return;}return native.call(this,lng);};
   manager.handleWrapJump=handle;wrapHooks.set(manager,{native,handle});
  }
 }};
 // A rapid zoom may outrun the detailed world download. Keep the root
 // tile opaque until the detailed source has actually produced tiles.
 let waitingLand=false,waitingBorders=false;
 function defer(kind){
  if(kind==='borders'){waitingBorders=true;return;}
  waitingLand=true;
  map.setPaintProperty(ids[0],'fill-opacity',1);
 }
 function resume(kind){
  if(kind==='borders'){waitingBorders=false;map.triggerRepaint();return;}
  function paintedDetail(){
   if(!waitingLand||!map.getLayer('world-land')||!map.isSourceLoaded('world-land'))return;
   map.off('render',paintedDetail);waitingLand=false;
   map.setPaintProperty(ids[0],'fill-opacity',opacity);
  }
  map.on('render',paintedDetail);map.triggerRepaint();
 }
 const snapshot=()=>({ready,activeCountry,overview:!!getMapScene(map)?.overview,borders:handoff?.snapshot(),borderZoom:borderZoom.snapshot(),sourceZoom:0,reparseOverscaled:false});
 const sync=()=>{
  if(disposed)return;pinSources();if(!ready&&ids.every(id=>map.getSource(id)&&map.isSourceLoaded(id)))ready=true;
  const scene=getMapScene(map),supported=!!handoff?.snapshot().supported;
  // Prepare precise strokes before the root tile's coordinate quantization becomes visible.
  // Border detail changes independently of the land overview.
  const borderState=borderZoom.update(map.getZoom(),ready&&supported);
  // The canonical package owns these exact strokes. Suppress adapter copies at
  // source preparation as well as drawing, while the resident root covers loading.
  scene?.setBorderOwnership(ready&&supported);
  scene?.setBorderPreparation(borderState.prepare);
  scene?.setOverview(ready&&map.getZoom()<(scene.overview?5.25:4.75));
  // The frame gate draws one border set after checking the current tile data.
  // Keep the previous zoom-based fallback for unsupported renderer versions.
  const showBorders=supported||!!scene?.overview;
  if(showBorders!==bordersVisible&&map.getLayer(ids[1])){bordersVisible=showBorders;map.setPaintProperty(ids[1],'line-opacity',showBorders?1:0);}
 };
 const countryChanged=(country,{replaceContexts=[]}={})=>{
  activeCountry=country;
  const key=JSON.stringify([country,replaceContexts]);if(lastCountry===key){sync();return;}
  lastCountry=key;replaceLand=replaceContexts;
  const registry=globalThis.AtlasCountries,definition=registry.countries[country],replaced=replaceContexts.length?replaceContexts:definition?.snapshot?.replaces;
  if(map.getLayer(ids[0])){
   const color=country==='china'?'#e9dfc9':countryFill(definition)||'#d7d7d3';
   map.setPaintProperty(ids[0],'fill-color',country==='start'?'#c8c9c6':['case',['==',['get','country'],country],color,backgroundLandColor()]);
   map.setFilter(ids[0],['all',unclaimed(country),...(replaced?.length?[['!',['in',['get','country'],['literal',replaced]]]]:[])]);
   pendingCountry=country;
  }else paintedCountry=country;
  if(map.getLayer(ids[1]))map.setFilter(ids[1],['all',unclaimed(country),...(definition?.ownFrontier?[['any',['!=',['get','overviewOwner'],'atlas-frontiers'],['!',['in',' '+country+' ',['concat',' ',['get','countries'],' ']]]]]:[])]);
  sync();
 };
 const refreshPalette=()=>{lastCountry=undefined;countryChanged(activeCountry,{replaceContexts:replaceLand});};
 // A new palette reaches the land only after its worker tiles reload. Layers drawn
 // outside the tiles (the polar cap) follow this, not the entry, so both change together.
 const painted=()=>{if(pendingCountry!==undefined&&map.getSource(ids[0])&&map.isSourceLoaded(ids[0])){paintedCountry=pendingCountry;pendingCountry=undefined;map.triggerRepaint();}};
 const controller={snapshot,defer,resume,setCountry:countryChanged,refreshPalette,paintedCountry:()=>paintedCountry,destroy(){disposed=true;handoff?.destroy();map.off('render',sync);map.off('render',painted);map.off('move',sync);map.off('style.load',pinSources);map.off('webglcontextrestored',pinSources);for(const [manager,{native,handle}]of wrapHooks)if(manager.handleWrapJump===handle)manager.handleWrapJump=native;wrapHooks.clear();globalThis.removeEventListener?.('atlas-developer-change',refreshPalette);getMapScene(map)?.setOverview(false);getMapScene(map)?.setBorderPreparation(false);getMapScene(map)?.setBorderOwnership(false);if(map.getLayer(ids[1]))map.setPaintProperty(ids[1],'line-opacity',0);}};
 // Source tile 0 is the whole world. Reusing its buffers at every camera zoom
 // avoids waiting for a new grid of worker tiles during a fast zoom or reversal.
 // Invisible paint keeps both root tiles warm even when opening a saved city
 // view. Land fades independently; borders switch after their tiles are ready.
 await Promise.all(ids.map(id=>addWorkerSource(map,id,'data/'+id+'.bin',{type:'geojson',maxzoom:0,tolerance:0,buffer:64})));
 pinSources();
 const opacity=['interpolate',['linear'],['zoom'],6.5,1,7,0];
 map.addLayer({id:ids[0],source:ids[0],type:'fill',metadata:{atlas:{role:'land',overview:true}},paint:{'fill-color':backgroundLandColor(),'fill-opacity':opacity,'fill-antialias':false}});
 map.addLayer({id:ids[1],source:ids[1],type:'line',metadata:{atlasInternationalBorder:true,atlas:{role:'border',overview:true}},layout:{'line-join':'round','line-cap':'round'},paint:{...internationalBorderPaint(),'line-opacity':0,'line-opacity-transition':{duration:0,delay:0}}});
 handoff=attachBorderHandoff(map,{rootLayer:ids[1],enabled:()=>ready,preferCoarse:()=>waitingBorders||borderZoom.update(map.getZoom(),ready).coarse});
 map.on('render',sync);map.on('render',painted);map.on('move',sync);map.on('style.load',pinSources);map.on('webglcontextrestored',pinSources);
 globalThis.AtlasGlobeOverviewController=controller;
 globalThis.addEventListener?.('atlas-developer-change',refreshPalette);
 countryChanged(activeCountry);map.triggerRepaint();return controller;
}
