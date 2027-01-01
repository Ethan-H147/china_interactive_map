import assert from 'node:assert/strict';

// Match only inland arcs with identical endpoints in opposite order. The
// adjacent unpaired coastal arcs are real water, including Boundary Bay.
export function alignOregonSeam(faces,edges){
 const north=faces.find(f=>f.properties.id===1957).geometry.coordinates[0];
 const south=faces.find(f=>f.properties.id===1956).geometry.coordinates.flat();
 const remove=new Set(),repairs=[];
 function locate(rings,path){
  for(const ring of rings){
   const start=ring.findIndex(p=>p[0]===path[0][0]&&p[1]===path[0][1]);
   if(start<0)continue;
   assert.deepEqual(ring.slice(start,start+path.length),path);
   return start;
  }
  assert.fail('Missing Oregon boundary segment');
 }
 for(let i=0;i<12;i++){
  const top=edges[227+i*2],bottom=edges[18721-i];
  assert.deepEqual([top.properties.l,top.properties.r,bottom.properties.l,bottom.properties.r],[1957,-1,1956,-1]);
  const old=top.geometry.coordinates,shared=bottom.geometry.coordinates;
  const replacement=[...shared].reverse();
  assert.deepEqual([old[0],old.at(-1)],[replacement[0],replacement.at(-1)]);
  locate(south,shared);
  north.splice(locate([north],old),old.length,...replacement);
  locate([north],replacement);
  bottom.properties.r=1957;
  remove.add(top.properties.id);
  repairs.push(...old,...shared);
 }
 return {edges:edges.filter(f=>!remove.has(f.properties.id)),repairs};
}
