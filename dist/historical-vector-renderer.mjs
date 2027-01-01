import {decodeData,fetchBytes} from './geo-pack.mjs';
import {membershipFilter} from './interaction-policy.mjs';
import {mapPalette} from './map-palette.mjs';
import {russiaHistoricalSelectionColors} from './russia-history.mjs';
import {setHistoricalCoastCoverage} from './historical-coast-detail.mjs';

// The immutable historical scene replaces the existing first-level source
// and four layers in place. Dates change paint only; the tile source stays put.
export function createHistoricalVectorRenderer(map,{country,base,scene,selectionColors=country==='russia'?russiaHistoricalSelectionColors:{}}){
 // The empire uses alternative extents on the same land in different
 // periods. Inactive extents must leave the active territory visible.
 const alternateExtents=country==='united-kingdom';
 const key=country+'-first',sources=[key,key+'-edges',key+'-outlines'];
 const ids={fill:key+'-fill',lines:key+'-lines',selected:key+'-selected',selectedFill:key+'-selection-fill'};
 const layers=new Set(Object.values(ids)),registry=globalThis.AtlasCountries.countries;
 const related=Object.values(registry).filter(entry=>entry.parent===country&&entry.snapshot);
 // Western modern Poland lies outside every Russian historical footprint.
 // Its neutral land must remain beneath the snapshot's opaque eastern cells.
 const replaced=[...new Set([country,...related.flatMap(entry=>entry.snapshot.replaces||[]),...(registry[country].map.historyContexts||[])])].filter(id=>country!=='russia'||id!=='poland');
 const url=new URL(base+'history/tiles/scene.bin',document.baseURI).href;
 let data,loading,controller,generation=0,original,current,selected='',committed=false,labelFrame=0;
 const labels=new Map(),picks=new Map(),frames=new Map();
 let outlinedConfig,drawable,interior,shades,strokes,background,loadedFaces;
 const palette=new Map();
 const locationKey=({lng,lat})=>(((lng+180)%360+360)%360-180).toFixed(7)+','+lat.toFixed(7);
 const identity=u=>u&&(u.selectionGroup||u.id||u.key||u.version||u.state);
 const shade=color=>{const rgb=/^#[a-f\d]{6}$/i.test(color)&&[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));return rgb?'#'+rgb.map(v=>Math.round(v*.72+255*.28).toString(16).padStart(2,'0')).join(''):color;};
 const unit=(config,id)=>id==null?null:config.units[config.face[id]];
 const subset=(values,field='id')=>membershipFilter(field,values);
 // Only physical cells participate in paint and hover. Retained authoring
 // tables also contain cells dissolved into their canonical neighbors.
 function frame(config){
  let value=frames.get(config);if(value){frames.delete(config);frames.set(config,value);return value;}
  const groups=new Map();
  for(const id of drawable){const index=config.face[id],u=config.units[index];if(!u)continue;
   const key=identity(u);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(id);
  }
  value={groups,hover:new Map()};frames.set(config,value);if(frames.size>4)frames.delete(frames.keys().next().value);return value;
 }
 // Large claims can contain thousands of islands. Hover only lasts until
 // movement starts, so IDs in unloaded tiles never need hover state.
 function forgetTiles(event){
  if(event?.sourceId&&event.sourceId!==key)return;
  loadedFaces=null;for(const value of frames.values())value.hover.clear();
 }
 function hoverIds(config,picked){
  const {groups,hover}=frame(config),group=identity(picked),all=groups.get(group)||[];
  if(all.length<256||!map.isSourceLoaded(key))return all;
  if(!hover.has(group)){
   loadedFaces??=new Set(map.querySourceFeatures(key,{sourceLayer:'faces'}).map(f=>f.id));
   hover.set(group,all.filter(id=>loadedFaces.has(id)));
  }
  return hover.get(group);
 }

 function load(){
  if(loading)return loading;const token=generation;controller=new AbortController();const signal=controller.signal;
  const task=(async()=>{const value=await decodeData(await fetchBytes(url,{signal}),{signal});if(token!==generation)throw new DOMException('History closed','AbortError');
   if(value.version!==1||value.tiles.version!==1)throw Error('Unsupported Historical scene');
   data=value;data.hostFaces=new Map();
   // Some archives key their dated units by name-independent source key.
   for(const config of data.configs)for(const u of config.units)u.id??=u.key;
   drawable=data.renderFaces||Array.from({length:data.faceCount},(_,id)=>id);
   interior=data.edges.filter(([,l,r,coast,selectionOnly])=>r>=0&&!coast&&!selectionOnly&&l!==r);
   for(const [location,face]of Object.entries(data.labels)){const [lng,lat]=location.split(',').map(Number);labels.set(locationKey({lng,lat}),face);}return data;
  })().catch(error=>{if(loading===task)loading=null;throw error;});loading=task;return loading;
 }
 function save(){
  if(original)return;
  scene?.hoverPlace?.(null);const style=map.getStyle();
  original={sources:new Map(sources.map(id=>[id,structuredClone(style.sources[id])])),layers:style.layers.filter(layer=>layers.has(layer.id)).map(layer=>structuredClone(scene?.baseLayer(layer)||layer)),international:scene?.baseVisibility(country+'-international')??map.getLayoutProperty(country+'-international','visibility')??'visible'};
  if(original.layers.length!==4)throw Error('Historical scene requires its four existing layers');
  for(const layer of original.layers)map.removeLayer(layer.id);
  for(const id of sources)map.removeSource(id);
  const sceneURL=new URL(data.tiles.manifest||url,url);sceneURL.searchParams.set('v',data.tiles.contentSha256);
  const tiles='atlas-history://'+country+'/{z}/{x}/{y}?'+new URLSearchParams({scene:sceneURL.href});
  map.addSource(key,{type:'vector',tiles:[tiles],minzoom:0,maxzoom:data.tiles.maxzoom,promoteId:'id',attribution:original.sources.get(key).attribution});
  for(const layer of original.layers){
   const face=layer.type==='fill',selection=layer.id===ids.selected||layer.id===ids.selectedFill;
   const atlas={...(layer.metadata?.atlas||{}),...(selection?{role:'selection',preserveSelectionOpacity:true,stableSelectionFill:false,selection:false,selectionDraw:false,visibleStates:null}:{}),historicalSnapshot:true};
   const paint={...layer.paint};
   if(face){paint['fill-antialias']=false;paint['fill-opacity']=layer.id===ids.fill?1:0;}
   else paint['line-opacity']=selection?0:['case',['boolean',['feature-state','frontier'],false],.85,0];
   const {filter,...definition}=layer;
   const layout={...layer.layout,visibility:'visible'};
   // Coastal masks also contain the holes of lakes and islands from a
   // coarser backdrop. Exact land wins, including during selection.
   // Channel masks follow the exact bank and exclude islands. Draw them
   // above neutral land where tile clipping can close a hole at the edge.
   if(face&&alternateExtents)layout['fill-sort-key']=['case',
    ['has','channel'],2,['has','water'],0,['has','neutral'],1,3];
   map.addLayer({...definition,source:key,'source-layer':face?'faces':'edges',metadata:{...layer.metadata,atlas},layout,paint});
   scene?.setLayerWarming(layer.id,true);
  }
  map.on('sourcedata',reveal);map.on('render',reveal);reveal();
  map.on('movestart',forgetTiles);map.on('sourcedata',forgetTiles);
  if(country!=='russia')map.on('sourcedata',refreshLabels);
  if(data.coasts?.length)setHistoricalCoastCoverage(map,data.coasts);
 }
 function reveal(){
  if(!original||committed||!map.getSource(key)||!map.isSourceLoaded(key))return;
  committed=true;
  for(const id of layers)scene?.setLayerWarming(id,false);
  scene?.setSnapshot(country,{replaceContexts:[...new Set([...replaced,...(data.replaceContexts||[])])],keepWater:country!=='russia',preserveContextFeatures:country!=='russia'});
  map.off('sourcedata',reveal);map.off('render',reveal);map.fire('atlashistoryready',{country});map.triggerRepaint();
 }
 // Rendered picking becomes available after visible tiles load. A failed
 // lookup before that point must not leave a modern label cached forever.
 function refreshLabels(event){
  if(event.sourceId!==key||!original||!committed||labelFrame||!map.isSourceLoaded(key))return;
  labelFrame=requestAnimationFrame(()=>{labelFrame=0;if(original&&current)map.fire('atlashistoryready',{country});});
 }
 // A changed data-driven paint expression causes MapLibre to rebuild tile
 // buckets. Keep the style stable and change only cells and edges that differ.
 function draw(config,colorOf,colorsByKind){
  const previous=current;current=config;save();
  const oldSize=palette.size,water=map.getPaintProperty('background','background-color');
  // Include later dates' colors on entry. Introducing a new division type
  // while scrubbing should not invalidate every visible tile.
  if(!oldSize&&colorsByKind)for(const color of Object.values(colorsByKind)){
   if(color&&!palette.has(color))palette.set(color,palette.size+1);
  }
  const colors=config.units.map(u=>{
   const color=colorOf(u);
   if(!palette.has(color))palette.set(color,palette.size+1);
   return palette.get(color);
  });
  if(oldSize!==palette.size||background!==water){
   background=water;
   const rgb=/^#[a-f\d]{6}$/i.test(water)?'rgb('+[1,3,5].map(i=>parseInt(water.slice(i,i+2),16)).join(',')+')':water;
   const fallback=data.baseLand?.length?['case',subset(data.baseLand),mapPalette.country,'rgba(0,0,0,0)']:
    data.interiorOnly||alternateExtents?'rgba(0,0,0,0)':mapPalette.country;
   for(const id of [ids.fill,ids.selectedFill]){
    const pairs=[...palette].flatMap(([color,value])=>[value,id===ids.fill?color:selectionColors[color]||shade(color)]);
    map.setPaintProperty(id,'fill-color',['case',['==',['get','water'],true],rgb,
     ...(alternateExtents?[['has','neutral'],mapPalette.country]:[]),
     ['match',['number',['feature-state','shade'],0],...pairs,fallback]]);
   }
  }
  shades??=new Uint16Array(data.faceCount);
  for(const id of drawable){
   const value=colors[config.face[id]]||0;
   if(shades[id]===value)continue;
   shades[id]=value;map.setFeatureState({source:key,sourceLayer:'faces',id},{shade:value});
  }
  if(previous===config)return;
  if(alternateExtents)picks.clear();
  strokes??=new Uint8Array(interior.length);
  for(let i=0;i<interior.length;i++){
   const [id,l,r]=interior[i],a=config.face[l],b=config.face[r];
   const visible=+(a!==b&&(data.interiorOnly?a>=0&&b>=0:a>=0||b>=0));
   if(strokes[i]===visible)continue;
   strokes[i]=visible;map.setFeatureState({source:key,sourceLayer:'edges',id},{frontier:!!visible});
  }
 }
 function outline(config,picked){
  if(!original)return;
  const next=identity(picked)||'';
  if(selected===next&&outlinedConfig&&(outlinedConfig===config||!next))return;
  const previous=outlinedConfig&&selected?frame(outlinedConfig).groups.get(selected):null;
  selected=next;outlinedConfig=config;
  const wanted=selected?frame(config).groups.get(selected)||[]:[];
  if(previous?.length===wanted.length&&wanted.every((id,i)=>previous[i]===id))return;
  // Shared edges already carry both adjacent face IDs. Test their ownership
  // directly rather than sending hundreds of thousands of edge IDs to paint.
  const boundary=!selected?['literal',false]:['!=',subset(wanted,'l'),subset(wanted,'r')];
  map.setPaintProperty(ids.selectedFill,'fill-opacity',['case',['==',['get','water'],true],alternateExtents?0:1,subset(wanted),1,0]);
  map.setPaintProperty(ids.selected,'line-opacity',['case',boundary,1,0]);
 }
 function syncControls({borders=true}={}){
  if(!original)return;
  for(const id of layers){
   const value=id===ids.lines&&!borders?'none':'visible';
   if(map.getLayoutProperty(id,'visibility')!==value)map.setLayoutProperty(id,'visibility',value);
  }
  if(map.getLayer(country+'-international')&&map.getLayoutProperty(country+'-international','visibility')!=='none')map.setLayoutProperty(country+'-international','visibility','none');
 }
 function at(location,config,accept=true){
  const cacheKey=locationKey(location),cached=picks.get(cacheKey)??labels.get(cacheKey);
  if(cached!==undefined){
   if(!accept||unit(config,cached))return cached;
   if(!alternateExtents)return null;
  }
  if(!original)return null;
  const transform=map.transform||map._camera?.transform;if(transform?.isLocationOccluded?.(location))return null;
  const point=map.project(location),canvas=map.getCanvas();if(point.x<0||point.y<0||point.x>canvas.clientWidth||point.y>canvas.clientHeight)return null;
  const hit=map.queryRenderedFeatures(point,{layers:[ids.fill]}).find(f=>f.properties.water||!accept||unit(config,+f.properties.id));
  const face=hit&&!hit.properties.water?+hit.properties.id:null;if(face!==null){picks.set(cacheKey,face);if(picks.size>512)picks.delete(picks.keys().next().value);}return face;
 }
 function remove(){
  if(!original)return;
  map.off('sourcedata',reveal);map.off('render',reveal);scene?.hoverPlace?.(null);
  map.off('movestart',forgetTiles);map.off('sourcedata',forgetTiles);forgetTiles();
  map.off('sourcedata',refreshLabels);cancelAnimationFrame(labelFrame);labelFrame=0;
  const saved=original;original=null;committed=false;
  for(const id of layers)if(map.getLayer(id))map.removeLayer(id);
  if(map.getSource(key))map.removeSource(key);
  for(const [id,source]of saved.sources)map.addSource(id,source);
  for(const layer of saved.layers)map.addLayer(layer);
  if(map.getLayer(country+'-international'))map.setLayoutProperty(country+'-international','visibility',saved.international);
  if(data.coasts?.length)setHistoricalCoastCoverage(map,null);
  current=outlinedConfig=null;selected='';frames.clear();palette.clear();shades=strokes=background=undefined;scene?.setSnapshot(null);
 }
 return {layers,load,prepare(){if(!data)throw Error('Historical scene is unavailable');},draw,outline,remove,syncControls,
  get data(){return data;},unit,
  coversLabel(center){return at({lng:center[0],lat:center[1]},current,false)!==null;},
  hoverIds,
  find(config,id){
   const index=config.units.findIndex(u=>u.id===id);if(index<0)return null;
   const picked=config.units[index],label=labels.get(locationKey({lng:picked.label[0],lat:picked.label[1]}));
   // Labels can lie offshore or over a different owner in another year.
   const face=unit(config,label)===picked?label:config.face.indexOf(index);
   return face<0?null:{unit:picked,face};
  },
  pick(point,config=current){return at(map.unproject(point),config);},pickLocation(location,config=current){return at(location,config);},
  dispose(){remove();generation++;controller?.abort();controller=loading=data=drawable=interior=null;picks.clear();labels.clear();frames.clear();}
 };
}
