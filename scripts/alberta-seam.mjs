import assert from 'node:assert/strict';

// Two old district lines turn along a generalized 49th parallel before
// reaching the survey. End them at the survey line instead.
// Keep the immutable year assignments, including the later provincial line.
export function alignAlberta(data){
 const faces=data.faces.features,arcs=data.arcs.features;
 const ring=i=>faces[i].geometry.coordinates[0],line=i=>arcs[i].geometry.coordinates;
 const replace=(i,points)=>{arcs[i].geometry.coordinates=points;};
 const match=(i,start,points)=>assert.deepEqual(ring(i).slice(start,start+points.length),points);
 const west=line(16560),bc=line(16562),east=line(16484),assiniboia=line(16558);
 match(6993,0,east);match(6993,990,assiniboia);match(55973,0,assiniboia.slice().reverse());
 match(6994,0,west);match(6994,21,bc);match(6997,0,bc.slice().reverse());
 const w=west.findIndex(p=>p[0]===-114.200797),e=east.findIndex(p=>p[0]===-111.305656);
 assert(w>0&&e>0);
 // Continue each last leg to its intersection with the surveyed border.
 function meet([x,y],[u,v],[a,b],[c,d]){
  const t=((x-a)*(v-y)-(y-b)*(u-x))/((c-a)*(v-y)-(d-b)*(u-x));
  assert(t>0&&t<1);return [a+t*(c-a),b+t*(d-b)];
 }
 const W=meet(bc[2],bc[1],west[w-1],west[w]);
 const E=meet(assiniboia.at(-4),assiniboia.at(-3),east[e],east[e+1]);
 const left=[W,...bc.slice(2)],right=[...assiniboia.slice(0,-2),E];
 // On the west the two minute triangles at the end of the spur also
 // disappear into British Columbia. Preserve every outer survey segment.
 const coast=[W,...west.slice(w),...line(16563).slice(1),...line(16565).slice(1)];
 ring(6994).splice(w,23-w,W);
 ring(6997).splice(3,3,...coast);
 for(const id of [6995,6996])faces[id].geometry={type:'MultiPolygon',coordinates:[]};
 replace(16560,[...west.slice(0,w),W]);replace(16562,left);
 replace(16567,[...coast,...line(16567).slice(1)]);
 for(const id of [16561,16563,16564,16565,16566])arcs[id].geometry=null;
 // The eastern strip belongs to Assiniboia until 1905. Both sides
 // already have the same owner before 1882 and after 1904.
 const end=line(16559);
 ring(6993).splice(-3,3,E);
 ring(6993).splice(0,e+1,E);
 ring(55973).splice(0,2,end[0],...east.slice(0,e+1),E);
 replace(16484,[E,...east.slice(e+1)]);replace(16558,right);
 arcs[16559].properties.l=55973;
 arcs.push({type:'Feature',properties:{l:55973,r:-1},geometry:{type:'LineString',coordinates:[...east.slice(0,e+1),E]}});
 match(6994,w,left);match(6997,0,left.slice().reverse());
 match(6993,990-e,right);match(55973,e+2,right.slice().reverse());
 match(55973,1,arcs.at(-1).geometry.coordinates);match(6993,0,line(16484));
 match(6994,0,line(16560));match(6997,3,line(16567));
 return [coast.concat(left),[...right.slice(-2),...east.slice(0,e+1).reverse()]];
}
