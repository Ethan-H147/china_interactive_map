import clip from 'polygon-clipping';
import {outlineSegmentKey} from '../dist/outline-edits.mjs';
import {bounds,fc,load,polygons,write} from './us-geography.mjs';

// US Census TIGER/Line 2024 AREAWATER, in the six counties on the two banks:
// 34003, 34017, 36005, 36047, 36061, 36081. Dissolve the Hudson, East, and
// connecting Harlem River pieces by name, retaining island holes.
export const nycRivers=load('scripts/additional-sources/water/nyc-tidal-rivers.geojson');
export const nycWaterSource={provider:'U.S. Census Bureau, TIGER/Line 2024 Area Hydrography',url:'https://www2.census.gov/geo/tiger/TIGER2024/AREAWATER/',counties:['34003','34017','36005','36047','36061','36081'],license:'Public domain'};
const boroughs={'36005':'The Bronx','36047':'Brooklyn','36061':'Manhattan','36081':'Queens','36085':'Staten Island'};
const water=clip.union(...nycRivers.features.map(f=>f.geometry.coordinates));
function carve(g){
 let changed=false;
 const parts=polygons(g).flatMap(p=>{
  const [[w,s],[e,n]]=bounds({type:'Polygon',coordinates:p});
  if(e< -74.08||w> -73.73||n<40.66||s>40.916||!clip.intersection(p,water).length)return [p];
  changed=true;return clip.difference(p,water);
 });
 return changed?{type:'MultiPolygon',coordinates:parts}:g;
}
// Keep the original selection outlines except for the surveyed waterfront at
// the Brooklyn Bridge. The county boundary also crosses this water in the
// unselected view. Its pre-cut fragments keep the dry ends of those segments.
function bridgeOutlines(data, originals){
 const {outlines,boundarySegments}=nycRivers.brooklynBridge;
 const ids=originals.features.map(f=>f.properties.id).filter(id=>outlines[id]);
 if(!ids.length)return;
 data.selectionOutlineEdits={
  ids, remove:[...new Set(ids.flatMap(id=>outlines[id].remove))],
  add:fc(ids.map(id=>({type:'Feature',properties:{id},geometry:{type:'MultiLineString',coordinates:outlines[id].add}})))
 };
 for(const f of data.boundaries.features){
  if(!f.properties.owners?.includes('US-COUNTY-36061')||!f.properties.owners.includes('US-COUNTY-36047'))continue;
  const paths=f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.coordinates;
  const result=[];
  for(const path of paths){
   let run=[path[0]];
   for(let i=1;i<path.length;i++){
    const pieces=boundarySegments[outlineSegmentKey(path[i-1],path[i])];
    if(!pieces){run.push(path[i]);continue;}
    if(run.length>1)result.push(run);
    result.push(...pieces);
    run=[path[i]];
   }
   if(run.length>1)result.push(run);
  }
  f.geometry={type:'MultiLineString',coordinates:result};
 }
}
function carveFile(file,eligible){
 const data=load(file),originals=data.selectionOutlineOverrides||fc([]);
 let changed=false;
 for(const f of data.regions.features){
  if(!eligible(f.properties.id))continue;
  const source=originals.features.find(other=>other.properties.id===f.properties.id)||f;
  const geometry=carve(source.geometry);if(geometry===source.geometry)continue;
  if(!data.selectionOutlines&&!originals.features.some(other=>other.properties.id===f.properties.id))originals.features.push({...f});
  f.geometry=geometry;changed=true;
 }
 if(!changed)return null;
 bridgeOutlines(data,originals);
 if(originals.features.length)data.selectionOutlineOverrides=originals;
 return write(file,data);
}
export function carveNYCRivers(root='dist/data/europe/united-states/'){
 const states=['US-NY','US-NJ'];
 carveFile(root+'first.bin',id=>states.includes(id));
 const catalogue=load(root+'catalogue.bin');
 for(const state of states){
  const chunk=catalogue.chunks[state],sizes=carveFile(root+chunk.file,()=>true);
  if(sizes)Object.assign(chunk,sizes);
 }
 for(const r of catalogue.records)if(r.level===2&&boroughs[r.code]){
  r.local=boroughs[r.code];r.aliases=[...new Set([...r.aliases,r.local])];
 }
 write(root+'catalogue.bin',catalogue);
}
