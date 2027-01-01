import {settlementFeatures,settlementDotLayers} from './settlement-layer.mjs';
import {onMapHover} from './pointer-performance.mjs';
export function createCityDots(map,host){
 const source='argentina-city-points',layer='argentina-city-dots';
 let points=[],layers=[],hovered=false;const index=new Map();
 const visible=()=>host.active()&&host.enabled?.()!==false;
 function install(value){
  if(map.getSource(source))return;
  index.clear();for(const record of value)index.set(record.id,record);
  const records=value.map(r=>({...r,center:r.point,minzoom:3+Math.log2(r.cityRank||1)*.6}));
  const data=settlementFeatures(records);
  points=records.map((record,i)=>({...record,dotzoom:data.features[i].properties.dotzoom}));
  map.addSource(source,{type:'geojson',promoteId:'id',data,attribution:'City locations: <a href="https://www.argentina.gob.ar/georef">Georef / INDEC</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>'});
  layers=settlementDotLayers(layer,data,host.color).map(def=>{map.addLayer({...def,source});return def.id;});
  sync();
 }
 function sync(){
  if(!map.getLayer(layer))return;
  for(const id of layers)map.setLayoutProperty(id,'visibility',visible()?'visible':'none');
  if(!visible())clearHover();
  map.setFilter(layer,['==',['get','id'],host.selected()?.id||'']);
 }
 function labels(bounds){
  if(!visible())return [];
  const selected=host.selected()?.id,zoom=map.getZoom();
  return points.filter(r=>bounds.contains(r.center)&&(r.id===selected||zoom>r.dotzoom-.25))
   .map(r=>({...r,pointLabel:true,className:'settlement-label',onClick:()=>host.select(r.id),selected:r.id===selected,priority:1+1/(r.cityRank||1)}));
 }
 function hit(point){
  if(!visible()||!map.getLayer(layer))return;
  // A larger hit area leaves the visible dot small, including on touchscreens.
  const x=point.x??point[0],y=point.y??point[1];
  const hits=map.queryRenderedFeatures([[x-8,y-8],[x+8,y+8]],{layers});
  let closest,distance=Infinity;
  for(const feature of hits){const r=index.get(feature.properties.id);if(!r)continue;const p=map.project(r.point),d=(p.x-x)**2+(p.y-y)**2;if(d<distance){distance=d;closest=r;}}
  return closest;
 }
 function clearHover(){if(!hovered)return;const canvas=map.getCanvas?.();if(canvas){canvas.style.cursor='';canvas.title='';}hovered=false;}
 onMapHover(map,e=>{const r=hit(e.point),canvas=map.getCanvas?.();if(r&&canvas){canvas.style.cursor='pointer';canvas.title=r.en;hovered=true;}else clearHover();});
 function clear(){clearHover();for(const id of layers)if(map.getLayer(id))map.removeLayer(id);if(map.getSource(source))map.removeSource(source);points=[];layers=[];index.clear();}
 return{install,sync,hit,clear,labels,source};
}
