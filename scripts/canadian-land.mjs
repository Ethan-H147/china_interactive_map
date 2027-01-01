import {command,fc,geographicBounds} from './build-regional-dataset.mjs';
import {geographicAreaKm2} from './geographic-area.mjs';
import assert from 'node:assert/strict';
import {landIndex,polygons} from './geo-index.mjs';

// Use an interior scanline, not the centroid (which can land in a channel).
export function insidePoint(rings){
 let lo=90,hi=-90;
 for(const [,y] of rings[0]){lo=Math.min(lo,y);hi=Math.max(hi,y);}
 const y=(lo+hi)/2,xs=[];
 for(const ring of rings)for(let i=1;i<ring.length;i++){
  const [x0,y0]=ring[i-1],[x1,y1]=ring[i];
  if((y0>y)!==(y1>y))xs.push(x0+(x1-x0)*(y-y0)/(y1-y0));
 }
 xs.sort((a,b)=>a-b);
 let w=0,p;
 for(let i=1;i<xs.length;i+=2)if(xs[i]-xs[i-1]>w){
  w=xs[i]-xs[i-1];p=[(xs[i]+xs[i-1])/2,y];
 }
 return p;
}

// North America's physical mesh already follows the modern Canadian shore.
// Some pieces inherited only a pre-Confederation owner where the generalized
// dated outlines cut across modern land. Match those pieces individually:
// the same old face can also include islands on the US side of the border.
export async function alignCanadianLand(retained,display,regions,claims){
 const {years,configs}=retained;
 const frame=configs[years[1920].config];
 const provinces=regions.features.map(f=>[f.properties.id,landIndex(polygons(f.geometry).flat())]);
 const byYear=new Map();
 for(const [year,{config}]of Object.entries(years))if(!byYear.has(config))byYear.set(config,+year);
 const signatures=new Map();
 const active=display.faces.features.filter(f=>f.properties.f>=0&&f.geometry.coordinates.length);
 for(const {properties:{f}} of active)signatures.set(configs.map(c=>c.face[f]).join(),f);
 for(let i=0;i<frame.face.length;i++){
  const key=configs.map(c=>c.face[i]).join();
  if(!signatures.has(key))signatures.set(key,i);
 }
 const lookup=new Map();
 // Keep the pre-existing neutral and water IDs stable across local repairs.
 const firstNew=retained.faces.features.length+2;
 let next=firstNew;
 function provinceFallback(id,province){
  const key=id+'/'+province;
  if(lookup.has(key))return lookup.get(key);
  const signature=configs.map((config,i)=>{
   const y=byYear.get(i),original=config.face[id]??-1;
   if(original>=0||y<1866||y>=1931)return original;
   const unit=province==='CA-BC'&&y<1871?'british-columbia':
    ['CA-MB','CA-AB'].includes(province)&&y<1870?'ruperts-land':
    province==='CA-NU'&&y<1880?'arctic-territories':'canada';
   return config.units.findIndex(u=>u.key===unit);
  });
  const signatureKey=signature.join();
  if(!signatures.has(signatureKey)){
   const id=next++;
   configs.forEach((c,i)=>{
    while(c.face.length<id)c.face.push(-1);
    c.face.push(signature[i]);
   });
   signatures.set(signatureKey,id);
  }
  const target=signatures.get(signatureKey);
  lookup.set(key,target);
  return target;
 }
 function corrected(id,province,p){
  // Allocate the original signature first. Unrelated islands keep their
  // tile IDs when a recovered piece rejoins the neighboring dated shore.
  const fallback=provinceFallback(id,province);
  return p&&claims.rupert(p)?1197:fallback;
 }
 const repairs=[],sides=new Map(),pieces=[];
 const segment=(id,a,b)=>id+':'+(a[0]<b[0]||a[0]===b[0]&&a[1]<b[1]?a+'/'+b:b+'/'+a);
 for(const f of active){
  const id=f.properties.f;
  if(frame.face[id]>=0)continue;
  const keep=[],groups=new Map();
  for(const polygon of polygons(f.geometry)){
   const p=insidePoint(polygon);
   const province=p&&p[1]>41.65&&provinces.find(([,test])=>test(p))?.[0];
   if(!province||['CA-NL','CA-PE','CA-NS','CA-NB'].includes(province)){
    keep.push(polygon);continue;
   }
   const target=corrected(id,province,p);
   if(!groups.has(target))groups.set(target,[]);
   groups.get(target).push(polygon);
   repairs.push(polygon[0]);
   for(const r of polygon)for(let i=1;i<r.length;i++)sides.set(segment(id,r[i-1],r[i]),target);
  }
  if(!groups.size)continue;
  f.geometry={type:'MultiPolygon',coordinates:keep};
  for(const [target,coordinates]of groups)pieces.push({type:'Feature',properties:{f:target},geometry:{type:'MultiPolygon',coordinates}});
 }
 display.faces.features.push(...pieces);
 for(const {properties,geometry:{coordinates:r}} of display.arcs.features){
  for(const side of ['l','r']){
   const id=properties[side];if(id<0||frame.face[id]>=0)continue;
   const target=sides.get(segment(id,r[0],r[1]));
   if(target!==undefined){
    for(let i=2;i<r.length;i++)assert.equal(sides.get(segment(id,r[i-1],r[i])),target);
    properties[side]=target;
   }
  }
 }
 // A few islands are present only in the neutral modern land mesh. Recover
 // a missing polygon only when its entire perimeter already exists in the
 // physical edge set. This excludes near-coincident slivers at US borders.
 const affected=fc(regions.features.filter(f=>['CA-BC','CA-ON','CA-QB','CA-MB'].includes(f.properties.id)));
 const mask=fc(display.faces.features.filter(f=>f.properties.f>=0&&f.geometry.coordinates.length&&geographicBounds(f.geometry)[1][1]>41.6));
 const gaps=await command({'land.json':affected,'dated.json':mask},'-explode -erase dated.json -explode',{precision:1e-7});
 const boundary=new Map();
 for(const arc of display.arcs.features){
  if(arc.properties.r>=0)continue;
  const r=arc.geometry.coordinates;
  for(let i=1;i<r.length;i++)boundary.set(segment(0,r[i-1],r[i]),arc);
 }
 for(const f of gaps.features){
  if(!f.geometry||geographicAreaKm2(f.geometry)<.0001)continue;
  const arcs=new Map();
  for(const r of polygons(f.geometry).flat())for(let i=1;i<r.length;i++){
   const arc=boundary.get(segment(0,r[i-1],r[i]));
   arcs.set(arc,(arcs.get(arc)||0)+1);
  }
  if([...arcs].some(([arc,n])=>!arc||arc.properties.r>=0||arc.geometry.coordinates.length!==n+1))continue;
  const id=corrected(-1,f.properties.id,insidePoint(polygons(f.geometry)[0]));
  for(const {properties:p} of arcs.keys()){
   if(p.l<0)p.l=id;
   else{p.r=id;p.coast=false;}
  }
  display.faces.features.push({...f,properties:{f:id}});
  repairs.push(...polygons(f.geometry).flat());
 }
 return repairs;
}
