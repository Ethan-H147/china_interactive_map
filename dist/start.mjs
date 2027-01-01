import {getSettings} from './settings.mjs';
import {internationalBorderPaint} from './adaptive-lines.mjs';

// MapLibre's globe has a circumference of 512 CSS pixels at zoom zero.
export function worldCamera(container){
 const diameter=.9*Math.min(container.clientWidth,container.clientHeight);
 return {center:[32,23],zoom:Math.log2(diameter*Math.PI/512)};
}

export async function chooseOnMap(map){
 const layer='globe-overview-land',canvas=map.getCanvas(),container=map.getContainer();
 const tooltip=document.createElement('div');
 tooltip.className='region-tooltip start-tooltip';tooltip.hidden=true;
 container.append(tooltip);
 const borders='globe-overview-borders';
 map.setPaintProperty(borders,'line-width',.8);
 function hit(point){
  // MapLibre snaps a point outside the sphere to its horizon.
  const projected=map.project(map.unproject(point));
  if(Math.hypot(projected.x-point.x,projected.y-point.y)>1)return;
  return map.queryRenderedFeatures(point,{layers:[layer]})
   .map(feature=>feature.properties.country)
   .find(id=>AtlasCountries.countries[id]&&AtlasDev.allows(id));
 }
 const clear=()=>{canvas.style.cursor='';tooltip.hidden=true;};
 function hover({point}){
  if(map.isMoving())return;
  const id=hit(point);
  if(!id){clear();return;}
  canvas.style.cursor='pointer';
  if(!getSettings().hoverInfo)return;
  tooltip.textContent=AtlasCountries.countries[id].en;tooltip.hidden=false;
  tooltip.style.left=Math.min(point.x+14,container.clientWidth-tooltip.offsetWidth-8)+'px';
  tooltip.style.top=(point.y>tooltip.offsetHeight+20?point.y-tooltip.offsetHeight-12:point.y+14)+'px';
 }
 const choose=({point})=>{const id=hit(point);if(id)AtlasEntry.remember(id);};
 const reset=()=>map.jumpTo(worldCamera(container));
 const events={mousemove:hover,mouseout:clear,movestart:clear,click:choose,resize:reset};
 for(const [type,handler]of Object.entries(events))map.on(type,handler);
 const controls=new AbortController();
 for(const [id,action]of [['zoom-in',()=>map.zoomIn()],['zoom-out',()=>map.zoomOut()],['fit-map',reset]]){
  document.getElementById(id).addEventListener('click',action,{signal:controls.signal});
 }
 const fit=document.getElementById('fit-map'),oldTitle=fit.title;
 fit.title='Show world';fit.setAttribute('aria-label',fit.title);
 await AtlasEntry.firstCountry;
 for(const [type,handler]of Object.entries(events))map.off(type,handler);
 controls.abort();clear();tooltip.remove();
 map.setPaintProperty(borders,'line-width',internationalBorderPaint()['line-width']);
 fit.title=oldTitle;fit.setAttribute('aria-label',oldTitle);
}
