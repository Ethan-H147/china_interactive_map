// geojson-vt normally simplifies whole rings independently. Historical faces
// must instead inherit one importance value from their shared political arcs.
// This runs only in the compiler, against the pinned geojson-vt build.
export function alignHistoricalSimplification(faces,edges){
 const root=tree=>tree.tileIndex.tiles[0]?.source;
 const edgeFeatures=root(edges),faceFeatures=root(faces);
 if(!edgeFeatures||!faceFeatures)throw Error('Missing native historical root');
 const key=(x,y)=>Math.round((((x%1)+1)%1)*1e13)+','+Math.round(y*1e13),importance=new Map();
 for(const f of edgeFeatures){const lines=f.type==='LineString'?[f.geometry]:f.geometry;for(const line of lines){const p=line.points;for(let i=0;i<p.length;i+=3){const k=key(p[i],p[i+1]);importance.set(k,Math.max(importance.get(k)||0,p[i+2]));}}}
 let shared=0;
 for(const f of faceFeatures){if(f.tags?.water)continue;const polygons=f.type==='Polygon'?[f.geometry]:f.geometry;for(const polygon of polygons)for(const ring of polygon){ring.size=Infinity;const p=ring.points;for(let i=0;i<p.length;i+=3){const value=importance.get(key(p[i],p[i+1]));if(value!==undefined){p[i+2]=value;shared++;}else if(!f.tags?.neutral)p[i+2]=1;}}}
 // A junction can be an endpoint on one edge and an interior vertex
 // on another. Both outlines must inherit the same weight as the faces.
 let promoted=false;
 for(const f of edgeFeatures){
  const lines=f.type==='LineString'?[f.geometry]:f.geometry;
  for(const line of lines){
   const p=line.points;
   for(let i=0;i<p.length;i+=3){
    const value=importance.get(key(p[i],p[i+1]));
    if(value>p[i+2]){p[i+2]=value;promoted=true;}
   }
  }
 }
 function reset(tree,features){
  tree.tileIndex.tiles={};
  tree.tileIndex.tileCoords=[];
  tree.tileIndex.splitTile(features,0,0,0);
 }
 reset(faces,faceFeatures);
 if(promoted)reset(edges,edgeFeatures);
 return shared;
}

// The start of a face can fall in the middle of a shared arc. Simplification
// can then remove both copies of that point. vt-pbf expects a closing copy
// and skips the last coordinate, which would lose a real corner (sometimes
// the intersection with a tile edge). Close the simplified tile ring here,
// without pinning a different set of vertices on either side of the border.
export function closeHistoricalRing(ring){
 if(ring.length<3)return;
 const first=ring[0],last=ring.at(-1);
 if(first[0]!==last[0]||first[1]!==last[1])ring.push(first);
}

// A narrow island, channel or tip can collapse to a line at one zoom.
// Draw only segments that bound visible land in this tile. A trip out
// and back in one ring cancels, a shared edge of two faces survives.
// Leave the native source untouched so a closer zoom can recover it.
export function supportHistoricalEdges(faces,edges,extent=8192,buffer=64){
 if(!edges?.features.length)return;
 const width=extent+2*buffer+1,area=width*width;
 if(!Number.isSafeInteger(area*area))throw Error('Tile too large to key historical segments');
 const code=([x,y])=>x+buffer+(y+buffer)*width;
 const key=(a,b)=>a<b?a*area+b:b*area+a;
 const support=new Set();
 for(const feature of faces?.features||[]){
  if(feature.tags?.neutral||feature.tags?.water)continue;
  const outline=new Set();
  for(const ring of feature.geometry)for(let i=1,a=code(ring[0]);i<ring.length;i++){
   const b=code(ring[i]),k=key(a,b);
   if(a!==b&&!outline.delete(k))outline.add(k);
   a=b;
  }
  for(const k of outline)support.add(k);
 }
 edges.features=edges.features.flatMap(f=>{
  const {l,r}=f.tags;
  if(l===r||l<0&&r<0)return [f];
  const geometry=[];
  let changed=false;
  for(const line of f.geometry){
   let run;
   for(let i=1,a=code(line[0]);i<line.length;i++){
    const b=code(line[i]);
    if(a===b)continue;
    if(support.has(key(a,b))){
     if(!run){run=[line[i-1]];geometry.push(run);}
     run.push(line[i]);
    }else{
     changed=true;
     run=undefined;
    }
    a=b;
   }
  }
  if(!changed)return [f];
  return geometry.length?[{...f,geometry}]:[];
 });
}
