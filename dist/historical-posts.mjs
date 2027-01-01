import {settlementDotPaint,settlementFeatures} from './settlement-layer.mjs';

// A point describes a site without assigning the surrounding land to it.
// Keep the small locality overlay independent of the immutable border tiles.
export function createHistoricalPosts(map,country,records){
 const source=country+'-outposts';
 // Skip most map queries outside the sites' extent, allowing for touch targets at low zoom.
 const longitudes=records.map(r=>r.center[0]),latitudes=records.map(r=>r.center[1]);
 const minLon=Math.min(...longitudes)-2,maxLon=Math.max(...longitudes)+2;
 const minLat=Math.min(...latitudes)-2,maxLat=Math.max(...latitudes)+2;
 let active=new Map(),signature='',selected='';
 function remove(){
  if(map.getLayer(source))map.removeLayer(source);
  if(map.getSource(source))map.removeSource(source);
  signature=selected='';active.clear();
 }
 function sync(year){
  const rows=records.filter(r=>year>=r.from&&year<r.until);
  const key=rows.map(r=>r.id+'/'+r.from).join(',');
  if(key===signature)return;
  if(!rows.length){remove();return;}
  signature=key;
  active=new Map(rows.map(r=>[r.id,r]));
  const data=settlementFeatures(rows);
  if(map.getSource(source)){map.getSource(source).setData(data);return;}
  map.addSource(source,{type:'geojson',promoteId:'id',data});
  const paint=settlementDotPaint('#a34d3c');
  paint['circle-stroke-width']=['case',['boolean',['feature-state','selected'],false],2.5,paint['circle-stroke-width']];
  map.addLayer({id:source,source,type:'circle',minzoom:3,paint});
 }
 function select(id){
  const next=active.has(id)?id:'';
  if(next===selected)return;
  if(selected&&map.getSource(source))map.removeFeatureState({source,id:selected},'selected');
  selected=next;
  if(next)map.setFeatureState({source,id:next},{selected:true});
 }
 function hit(point,id){
  if(!active.size)return;
  if(id)return active.get(id);
  const x=point.x??point[0],y=point.y??point[1];
  if(map.getZoom()<3)return;
  const {lng,lat}=map.unproject([x,y]);
  const lon=((lng+180)%360+360)%360-180;
  if(lat<minLat||lat>maxLat||lon<minLon||lon>maxLon)return;
  const pad=document.documentElement.hasAttribute('data-sheet')?8:2;
  const hits=map.queryRenderedFeatures([[x-pad,y-pad],[x+pad,y+pad]],{layers:[source]});
  let found,distance=Infinity;
  for(const f of hits){
   const post=active.get(f.properties.id);
   if(!post)continue;
   const p=map.project(post.center),d=(x-p.x)**2+(y-p.y)**2;
   if(d<distance){found=post;distance=d;}
  }
  return found;
 }
 function labels(onClick){
  const zoom=map.getZoom();
  if(zoom<3)return [];
  return [...active.values()].filter(r=>zoom>=5||r.id===selected).map(r=>({
   id:r.id,en:r.name,center:r.center,lines:[r.name],pointLabel:true,priority:1.1,
   className:'settlement-label post-label'+(zoom>=7&&/\bFort\b/.test(r.name)?' fort-label':''),
   selected:r.id===selected,onClick:()=>onClick(r.id)
  }));
 }
 return {sync,remove,select,hit,labels,get:id=>active.get(id),options:()=>[...active.values()],
  overview:r=>({id:r.id,en:r.name,kind:r.type+' ('+r.dates.toLowerCase()+')',dotSource:source,point:true})};
}
