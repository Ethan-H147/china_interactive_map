import './countries.js';
import {globeLatitudeLimit,mercatorLatitudeLimit,minimumGlobeViewZoom} from './globe-navigation.mjs';
const registry=globalThis.AtlasCountries,countries=registry.ids;
const colorMetrics=['none','population','populationDensity','gdp','gdpPerCapita'];
export const controls=[...new Set(countries.flatMap(id=>registry.countries[id].controls||[]))];
export function validate(value){
 if(!value||value.v!==1||!countries.includes(value.country)||!Array.isArray(value.center)||value.center.length!==2||!value.center.every(Number.isFinite)||!registry.countries[value.country].worldCopies&&(value.center[0]<-180||value.center[0]>180)||Math.abs(value.center[1])>(registry.countries[value.country].freeGlobePan?globeLatitudeLimit:mercatorLatitudeLimit)||!Number.isFinite(value.zoom)||value.zoom<(registry.countries[value.country].freeGlobePan ? minimumGlobeViewZoom:.5)||value.zoom>16)return null;
 const layerValues={...value.layers};for(const [legacy,targets]of Object.entries(registry.countries[value.country].view.layerAliases||{}))for(const id of [targets].flat())if(layerValues[id]===undefined&&typeof layerValues[legacy]==='boolean')layerValues[id]=layerValues[legacy];
 const layers={};for(const id of controls){const v=layerValues[id];if(id==='satellite-opacity'){if(Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100)layers[id]=String(v);}else if(typeof v==='boolean')layers[id]=v;}
 const options=registry.countries[value.country].view,language=options.languages.includes(value.language)?value.language:options.language;
 return {v:1,country:value.country,center:registry.countries[value.country].worldCopies?[((value.center[0]+180)%360+360)%360-180,value.center[1]]:value.center,zoom:value.zoom,...(Number.isFinite(value.bearing)&&Math.abs(value.bearing)>.0001?{bearing:((value.bearing+180)%360+360)%360-180}:{}),selection:typeof value.selection==='string'||typeof value.selection==='number'?String(value.selection).slice(0,80):null,scope:options.scopes.includes(value.scope)?value.scope:'',mode:value.mode===3&&options.maxMode===3?3:value.mode===2?2:1,locked:value.locked===true,language,colorBy:colorMetrics.includes(value.colorBy)?value.colorBy:"none",layers};
}
// Stable layer names keep links independent of registry order and new controls.
const layerName=id=>id.replace(/-layer$/,'');
const layerIds=new Map(controls.map(id=>[layerName(id),id]));
export function fromHash(hash){
 const match=registry.viewRoute.exec(hash);
 if(!match||match[2].length>10000)return null;
 const country=match[1].toLowerCase(),encoded=match[2];
 try{
  // Links created by the original Copy map view link action contain JSON.
  if(/^(%7b|\{)/i.test(encoded)){
   const value=validate(JSON.parse(decodeURIComponent(encoded)));
   return value?.country===country?value:null;
  }
  const [camera,...fields]=encoded.split('&');
  const parts=camera.split(',');
  if(parts.length<3||parts.length>4||parts.some(x=>!x.trim()||!Number.isFinite(Number(x))))return null;
  const [zoom,lat,lng,bearing]=parts.map(Number),params=new URLSearchParams(fields.join('&'));
  const layers={};
  for(const key of (params.get('layers')||'').split(',')){
   const id=layerIds.get(key.replace(/^-/,''));
   if(id&&id!=='satellite-opacity')layers[id]=!key.startsWith('-');
  }
  if(params.has('opacity'))layers['satellite-opacity']=params.get('opacity');
  return validate({v:1,country,zoom,center:[lng,lat],bearing,layers,selection:params.get('place'),scope:params.get('scope'),
   language:params.get('lang'),mode:Number(params.get('mode')),locked:params.get('lock')==='1',colorBy:params.get('color')});
 }catch{return null;}
}
export function hashFor(view){
 const v=validate(view);if(!v)return null;
 const camera=[v.zoom,v.center[1],+v.center[0].toFixed(6)];
 if(v.bearing)camera.push(+v.bearing.toFixed(4));
 const params=new URLSearchParams();
 if(v.selection)params.set('place',v.selection);
 if(v.scope)params.set('scope',v.scope);
 if(v.language!==registry.countries[v.country].view.language)params.set('lang',v.language);
 if(v.mode!==1)params.set('mode',v.mode);
 if(v.locked)params.set('lock','1');
 if(v.colorBy!=='none')params.set('color',v.colorBy);
 const layers=[];
 for(const [id,value] of Object.entries(v.layers)){
  if(id==='satellite-opacity')params.set('opacity',value);
  else layers.push((value?'':'-')+layerName(id));
 }
 if(layers.length)params.set('layers',layers.join(','));
 return '#'+v.country+'/view='+camera.join(',')+(params.size?'&'+params.toString().replaceAll('%2C',','):'');
}
const storageKey='boundary-atlas-view-v2-',legacyKey='boundary-atlas-view-v1-';
// v1 views could record the previous country's camera after an interrupted
// country flight. Keep their settings once, without the camera.
export function read(country,storage){
 try{const view=validate(JSON.parse(storage.getItem(storageKey+country)));if(view)return view;}catch{}
 try{const legacy=validate(JSON.parse(storage.getItem(legacyKey+country)));storage.removeItem?.(legacyKey+country);return legacy&&{...legacy,camera:false};}catch{return null;}
}
export function write(view,storage){const valid=validate(view);if(!valid)return;try{storage.setItem(storageKey+valid.country,JSON.stringify(valid));}catch{}}
