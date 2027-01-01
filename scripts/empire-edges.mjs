import assert from 'node:assert/strict';
import {metres,polygons} from './geo-index.mjs';

import {topology} from 'topojson-server';
import {merge} from 'topojson-client';

export function contours(regions){
 const mesh=topology({regions});
 return merge(mesh,mesh.objects.regions.geometries).coordinates.sort((a,b)=>b[0].length-a[0].length);
}
export function cut(ring,start,end){
 const i=ring.findIndex(p=>same(p,start)),j=ring.findIndex(p=>same(p,end));
 assert(i>=0&&j>=0,'Missing shared junction '+start+' to '+end);
 return i<=j?ring.slice(i,j+1):ring.slice(i,-1).concat(ring.slice(0,j+1));
}
export const within=(ring,[x,y,X,Y])=>ring.every(([w,s])=>x<=w&&w<=X&&y<=s&&s<=Y);
export const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
export const segment=(a,b)=>a[0]<b[0]||a[0]===b[0]&&a[1]<b[1]?a+'/'+b:b+'/'+a;
export const polygon=coordinates=>({type:'Polygon',coordinates});
export const multi=coordinates=>({type:'MultiPolygon',coordinates});
export const line=(l,r,coordinates)=>({type:'Feature',properties:{l,r,coast:r<0},geometry:{type:'LineString',coordinates}});
export const visit=(ring,fn)=>{for(let i=1;i<ring.length;i++)fn(segment(ring[i-1],ring[i]),ring[i-1],ring[i]);};
export function bounds(ring){
 let w=Infinity,s=90,e=-Infinity,n=-90;
 for(const [x,y] of ring){w=Math.min(w,x);s=Math.min(s,y);e=Math.max(e,x);n=Math.max(n,y);}
 return [[w,s],[e,n]];
}

// A replaced stretch can straddle many dated ownership cells. Preserve the
// stable tile IDs of untouched arcs and match the two sides by exact segment,
// including the other side of an arc if only one of the cells was edited.
export function editHistoricalEdges(display,repairs,extra){
 const land=new Map(display.faces.features.filter(f=>f.properties.f>=0).map(f=>[f.properties.f,f]));
 const edited=new Map(),before=new Map();
 const parts=id=>{
  if(!edited.has(id)){
   const original=polygons(land.get(id).geometry);
   before.set(id,original);
   edited.set(id,original.slice());
  }
  return edited.get(id);
 };
 function replace(id,from,to){
  const set=parts(id),i=set.indexOf(from);assert(i>=0,'Missing polygon on '+id);
  set.splice(i,1,...to);
 }
 function move(id,from,to){
  if(to===id)return;
  replace(id,from,[]);
  if(to>=0)parts(to).push(from);
  repairs.push(bounds(from[0]));
 }
 function finish(reconcile=[],{retrace=false}={}){
  const sides=new Map(),rings=[],stops=new Set();
  function add(k,id){
   const pair=sides.get(k)||new Set();
   if(!pair.delete(id))pair.add(id);
   sides.set(k,pair);
  }
  for(const [id,after] of edited){
   const old=new Set(before.get(id).flat()),now=new Set(after.flat());
   // An arc can cross the first vertex of an opposite ring, or the
   // end of a dissolved seam. These remain clipping junctions at every
   // zoom even though the internal seam no longer needs its own stroke.
   for(const ring of now)stops.add(String(ring[0]));
   for(const ring of old)if(!now.has(ring))visit(ring,k=>add(k,id));
   for(const ring of now)if(!old.has(ring)){
    assert(ring.length>=4&&same(ring[0],ring.at(-1)),'Open ring on '+id);
    rings.push([id,ring]);visit(ring,k=>add(k,id));
   }
   Object.assign(land.get(id).geometry,multi(after));
  }
  // For a fragmented border, retrace the changed rings as continuous
  // runs. Otherwise retain all unchanged parts of the original strokes.
  if(!retrace)for(const [k,pair] of sides)if(!pair.size)sides.delete(k);
  // Clipping a background lake can leave old line segments split at
  // different positions from the polygons. Include only those mismatches.
  for(const id of reconcile){
   const gaps=new Set(),toggle=k=>{if(!gaps.delete(k))gaps.add(k);};
   for(const ring of before.get(id).flat())visit(ring,toggle);
   for(const edge of display.arcs.features){
    const {l,r}=edge.properties;
    if(edge.geometry&&(l===id)!==(r===id))visit(edge.geometry.coordinates,toggle);
   }
   for(const k of gaps)sides.set(k,new Set());
   const old=new Set(before.get(id).flat());
   for(const ring of edited.get(id).flat())if(old.has(ring))rings.push([id,ring]);
  }
  // Some old coasts had no matching inland arc at all. Take ownership
  // from the revised rings, including unchanged pieces in a moved cell.
  for(const pair of sides.values())pair.clear();
  for(const [id,after] of edited)for(const ring of after.flat()){
   visit(ring,k=>{if(sides.has(k))add(k,id);});
  }
  // Keep long, unmodified runs in the original geometry.
  const retained=[];
  for(const edge of [...display.arcs.features,...extra]){
   if(!edge.geometry)continue;
   const {l,r}=edge.properties;
   if(!edited.has(l)&&!edited.has(r))continue;
   const path=edge.geometry.coordinates;
   let changed=false,run;const runs=[];
   visit(path,(k,p,q)=>{
    if(sides.has(k)){
     if(l>=0&&!edited.has(l))add(k,l);
     if(r>=0&&!edited.has(r))add(k,r);
     repairs.push([p,q]);run=null;changed=true;
    }else{
     if(!run){run=[p];runs.push(run);}
     run.push(q);
    }
   });
   if(changed){
    edge.geometry=runs.length?{type:'LineString',coordinates:runs.shift()}:null;
    // The remaining pieces get new IDs, so include them in the tile scope.
    if(edge.geometry)repairs.push(edge.geometry.coordinates);
    for(const points of runs){retained.push({...edge,geometry:{type:'LineString',coordinates:points}});repairs.push(points);}
   }
  }
  extra.push(...retained);
  for(const [l,ring] of rings){
   let run;
   visit(ring,(k,p,q)=>{
    const pair=sides.get(k);
    if(!pair?.has(l)){run=null;return;}
    assert(pair.size<=2,'Overlapping boundaries at '+k);
    const r=[...pair].find(id=>id!==l)??-1;
    sides.delete(k);
    if(!run||run.properties.r!==r||stops.has(String(p))){run=line(l,r,[p]);extra.push(run);repairs.push(run.geometry.coordinates);}
    run.geometry.coordinates.push(q);
   });
  }
  // A removed cell can leave an exposed edge of an unchanged neighbor.
  for(const [k,pair] of sides)if(pair.size){
   const [l,r=-1]=pair,points=k.split('/').map(p=>p.split(',').map(Number));
   extra.push(line(l,r,points));repairs.push(points);
  }
 }
 // Substitute just the path between two fixed junctions. Adjacent
 // segments, holes, chronology and unrelated islands retain their IDs.
 function splice(id,path){
  const start=path[0],end=path.at(-1);
  const p=parts(id).find(([r])=>r.some(q=>same(q,start)));
  assert(p,'Missing shore on '+id+' at '+start);
  const old=cut(p[0],start,end);
  replace(id,p,[[path.concat(cut(p[0],end,start).slice(1)),...p.slice(1)]]);
  repairs.push(bounds(old),bounds(path));
 }
 return {parts,replace,move,splice,finish};
}

// Different clipping years can split a real river bend into several
// tiny pieces. Move only complete polygons within the inspected reach.
// The editor transfers the shared arcs to the new dated cell as well.
export function joinDatedPieces(edit,ids,to,box){
 let count=0;
 for(const id of ids)for(const p of [...edit.parts(id)]){
  if(within(p[0],box)){edit.move(id,p,to);count++;}
 }
 return count;
}

// A historical clip can split one bank into many separate polygons.
// After transferring the dated pieces, dissolve their internal cuts so
// that tile simplification cannot discard one side and expose the other.
// Only parts with an exact common edge on the specified reach participate.
export function dissolveJoinedPieces(edit,id,box){
 const seams=new Map(),group=new Set();
 for(const p of edit.parts(id))for(const ring of p)visit(ring,(k,a,b)=>{
  if(!within([a,b],box))return;
  const other=seams.get(k);
  if(other&&other!==p){group.add(other);group.add(p);}
  else seams.set(k,p);
 });
 if(!group.size)return;
 const joined=contours({type:'FeatureCollection',features:[...group].map(p=>({type:'Feature',properties:{},geometry:polygon(p)}))});
 const open=new Set(),toggle=k=>{if(!open.delete(k))open.add(k);};
 for(const p of group)for(const ring of p)visit(ring,toggle);
 for(const p of joined)for(const ring of p)visit(ring,toggle);
 assert.equal(open.size,0,'Dissolving a clip must preserve the perimeter on '+id);
 for(const p of group)edit.replace(id,p,[]);
 edit.parts(id).push(...joined);
}

// Match the actual shared boundary. A centroid can lie across an inlet or
// on the wrong side of a historical border for a narrow coastal polygon.
export function borderingCell(display,id){
 const adjacent=new Map();
 for(const e of display.arcs.features){
  const {l,r}=e.properties;
  if(!e.geometry||l<0||r<0||(l!==id&&r!==id))continue;
  visit(e.geometry.coordinates,k=>adjacent.set(k,l===id?r:l));
 }
 return ([ring])=>{
  const length=new Map();
  visit(ring,(k,a,b)=>{
   const other=adjacent.get(k);
   if(other!=null)length.set(other,(length.get(other)||0)+metres(a,b));
  });
  return [...length].sort((a,b)=>b[1]-a[1])[0]?.[0];
 };
}

// Reuse untouched island rings even if the source starts them at another
// vertex. Changed islands and both their old and new extents enter the
// repair list, while identical islands keep their original strokes.
export function matchIslands(edit,id,expected,repairs){
 const previous=edit.parts(id),unchanged=new Set();
 const index=new Map(previous.map(p=>[String(bounds(p[0])),p]));
 for(const p of expected){
  const box=bounds(p[0]),old=index.get(String(box));
  if(old&&old.length===p.length&&old.every((r,i)=>r.length===p[i].length)){
   const keys=new Set();
   for(const ring of old)visit(ring,k=>keys.add(k));
   for(const ring of p)visit(ring,k=>keys.delete(k));
   if(!keys.size){unchanged.add(old);continue;}
  }
  previous.push(p);unchanged.add(p);repairs.push(box);
 }
 for(const p of [...previous])if(!unchanged.has(p))edit.move(id,p,-1);
}

// Rounding the intersection of two copies of the same coast can send
// a path kilometres out and back. In the tiles the two legs can collapse
// to a stroke across open water. Resolve a run only when the two source
// lines coincide to 15 cm for at least 100 m and the adjacent rings and
// strokes agree about the edit. A real channel or junction stays intact.
function retraced(a,b,c){
 const x=a[0]-b[0],y=a[1]-b[1],u=c[0]-b[0],v=c[1]-b[1];
 if(Math.abs(x)+Math.abs(y)<.0008||Math.abs(u)+Math.abs(v)<.0008)return false;
 const cos=Math.cos(b[1]*Math.PI/180);
 if(x*u*cos*cos+y*v<=0)return false;
 const leg=Math.min(Math.hypot(x*cos,y),Math.hypot(u*cos,v));
 return leg*111195>=100&&Math.abs(x*v-u*y)*cos*111195<=leg*.15;
}

// A separate narrow triangle or hole has no single tip to remove. Both
// directions must follow one straight line over the whole component.
function collapsed(ring,minimum=100,width=.15){
 if(ring.length>32)return false;
 const farthest=p=>ring.reduce((a,b)=>metres(p,a)>metres(p,b)?a:b);
 const a=farthest(ring[0]),b=farthest(a),len=metres(a,b);
 if(!len||len<minimum)return false;
 const cos=Math.cos(a[1]*Math.PI/180),u=b[0]-a[0],v=b[1]-a[1];
 return ring.every(p=>Math.abs((p[0]-a[0])*v-(p[1]-a[1])*u)*cos*111195**2<=len*width);
}
function folds(ring,add){
 if(collapsed(ring)){
  add(ring.slice(0,-1).map(String).sort().join('|'),ring);
 }else if(ring.length>=5){
  for(let i=0;i<ring.length-1;i++){
   const a=ring[i?i-1:ring.length-2],b=ring[i],c=ring[i+1];
   if(!retraced(a,b,c))continue;
   // Two consecutive turns can form one needle which runs out in
   // both directions from the shore. Resolve both turns together.
   const n=ring.length-1,d=ring[(i+2)%n],prev=ring[(i+n-2)%n];
   if(n>=5&&retraced(b,c,d)&&metres(a,d)<.15){
    add('fold:'+segment(b,c)+'|'+segment(a,d),[a,b,c,d],i);
   }else if(n<5||!retraced(prev,a,b)||metres(prev,c)>=.15){
    add('tip:'+b+'|'+segment(a,c),[a,b,c],i);
   }
  }
 }
}

// A collapsed island can still share its very short base with a real
// neighbor. Do not remove the neighbor's shore. Only an exposed return
// trip is disposable. The edge editor recovers each shared base from
// the other polygon, including a previously dissolved same-owner seam.
function detachedTip(run,uses,id){
 const free=new Set();
 for(const {edge:{geometry:g,properties:p},i}of uses)if(p.l===id&&p.r<0){
  free.add(segment(g.coordinates[i-1],g.coordinates[i]));
 }
 let legs=0;
 for(let i=1;i<run.length;i++){
  const a=run[i-1],b=run[i];
  if(metres(a,b)<.3)continue;
  if(!free.has(segment(a,b)))return false;
  legs++;
 }
 return legs===2;
}
function detachTips(faces,edges,tips,repairs){
 if(!tips.size)return;
 const groups=new Map();
 for(const id of tips.values())groups.set(id,[]);
 for(const f of faces){
  const parts=groups.get(f.properties.id);
  if(parts)parts.push(...polygons(f.geometry));
 }
 const cells=[...groups].map(([f,parts])=>({properties:{f},geometry:multi(parts)}));
 const extra=[],edit=editHistoricalEdges({faces:{features:cells},arcs:{features:edges}},repairs,extra);
 for(const [id,parts] of groups)for(const p of parts)if(tips.has(p[0]))edit.move(id,p,-1);
 edit.finish();
 edges.push(...extra);
 for(const f of faces)if(groups.has(f.properties.id)){
  const parts=polygons(f.geometry),keep=parts.filter(p=>!tips.has(p[0]));
  if(keep.length<parts.length)f.geometry=multi(keep);
 }
}

// Clipping can split a return trip over several collinear segments.
// Recheck the exposed joins after the initial tips have been removed.
// Require both a sub-15 cm mouth and a sub-15 cm width, without
// discarding a complete ring or crossing an ownership junction.
function returnTrips(ring,add){
 const n=ring.length-1,limit=Math.min(12,n-3);
 if(limit<2)return;
 for(let i=0;i<n;i++){
  const a=ring[i],b=ring[i+1];
  if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])<.00045)continue;
  for(let j=2;j<=limit;j++){
   const q=ring[(i+j)%n];
   if(Math.abs(a[0]-q[0])>.00002||Math.abs(a[1]-q[1])>.000002||metres(a,q)>=.15)continue;
   const path=Array.from({length:j+1},(_,k)=>ring[(i+k)%n]);
   if(!collapsed(path))break;
   add('return:'+path.map(String).sort().join('|'),path,(i+1)%n);
   i+=j-1;
   break;
  }
 }
}

export function trimCoastalFolds(faces,edges,water,repairs){
 pruneFolds(faces,edges,water,repairs,folds);
 joinSurveyStrips(faces,edges,repairs);
 pruneFolds(faces,edges,water,repairs,returnTrips);
}
function pruneFolds(faces,edges,water,repairs,folds){
 const candidates=new Map(),lookup=new Map(),vertices=new Set();
 for(const f of faces)if(f.properties.id>=0)for(const p of polygons(f.geometry))for(const ring of p){
  folds(ring,(key,run,i)=>{
   if(i===undefined&&ring===p[0]&&p.length>1)return;
   const job=candidates.get(key)??{run,owners:[],uses:[],whole:i===undefined,outer:ring===p[0]};
   candidates.set(key,job);
   job.owners.push(f.properties.id);
   visit(run,(k,a,b)=>{
    vertices.add(a[0]);vertices.add(b[0]);
    const previous=lookup.get(k);
    if(previous&&previous!==job)previous.collision=job.collision=true;
    lookup.set(k,job);
   });
  });
 }
 // A clipping junction may split the outward and return paths between
 // two different arcs. Compare both before changing either endpoint.
 for(const edge of edges){
  if(!edge.geometry)continue;
  const {l,r}=edge.properties;
  if(l<0&&r<0)continue;
  const line=edge.geometry.coordinates;
  for(let i=1;i<line.length;i++){
   if(!vertices.has(line[i-1][0]))continue;
   const job=lookup.get(segment(line[i-1],line[i]));
   if(!job)continue;
   if(!job.owners.includes(l)||(r>=0&&!job.owners.includes(r)))job.skip=true;
   job.uses.push({edge,i});
  }
 }
 const approved=new Set(),drops=new Map(),joins=[],tips=new Map();
 for(const [key,{skip,uses,run,whole,owners,outer,collision}] of candidates){
  if(collision)continue;
  if(skip||uses.length!==run.length-1){
   if(whole&&outer&&owners.length===1&&detachedTip(run,uses,owners[0]))tips.set(run,owners[0]);
   continue;
  }
  const {properties:pair}=uses[0].edge;
  if(owners.length!==(pair.r>=0?2:1))continue;
  if(uses.some(({edge:{properties:p}})=>p.l!==pair.l||p.r!==pair.r||!!p.coast!==!!pair.coast||!!p.selectionOnly!==!!pair.selectionOnly))continue;
  approved.add(key);
  for(const {edge,i} of uses){
   if(!drops.has(edge))drops.set(edge,new Set());
   drops.get(edge).add(i);
  }
  if(!whole&&!same(run[0],run.at(-1)))joins.push({...uses[0].edge,geometry:{type:'LineString',coordinates:[run[0],run.at(-1)]}});
  repairs.push(run);
 }
 function clean(ring){
  let remove=false,skip;
  folds(ring,(key,run,i)=>{
   if(!approved.has(key))return;
   if(i===undefined)remove=true;
   else{
    const count=run.length-(same(run[0],run.at(-1))?1:2);
    for(let j=0;j<count;j++)(skip??=new Set()).add((i+j)%(ring.length-1));
   }
  });
  if(remove)return null;
  if(!skip)return ring;
  const path=ring.filter((q,i)=>i<ring.length-1&&!skip.has(i));
  if(path.length<3)return null;
  path.push(path[0]);return path;
 }
 for(const f of [...faces,...water]){
  const keep=[];let changed=false;
  for(const p of polygons(f.geometry)){
   const revised=p.map(clean);
   if(revised.every((r,i)=>r===p[i]))keep.push(p);
   else{
    changed=true;
    if(revised[0])keep.push(revised.filter(Boolean));
    else assert.equal(p.length,1);
   }
  }
  if(changed)f.geometry=multi(keep);
 }
 for(const [edge,drop] of drops){
  const path=edge.geometry.coordinates,runs=[];let run;
  for(let i=1;i<path.length;i++){
   if(drop.has(i)){run=null;continue;}
   if(!run){run=[path[i-1]];runs.push(run);}
   run.push(path[i]);
  }
  edge.geometry=runs.length?{type:'LineString',coordinates:runs.shift()}:null;
  for(const coordinates of runs)joins.push({...edge,geometry:{type:'LineString',coordinates}});
 }
 for(const e of joins){edges.push(e);repairs.push(e.geometry.coordinates);}
 detachTips(faces,edges,tips,repairs);
}


// These Canadian joins become exposed when one adjacent strip is too
// small to survive quantization. Identify each source arc by its two
// endpoints. Only whole arcs with identical ownership on both sides may
// disappear. The perimeter check below includes the holes of lake islands.
const exposedJoins=new Set([
 // Great Lakes, St Lawrence and the Maine boundary
 '-70.10408,46.544453/-70.0930903,46.5480694','-70.10408,46.544453/-70.103979,46.536914',
 '-70.1341851,46.5224506/-70.130394,46.527033','-70.1880701,46.5249505/-70.18793,46.5201599',
 '-70.1882402,46.5250515/-70.188116,46.519603','-73.137819,45.058326/-73.1364053,45.0594465',
 '-73.1604656,45.0593515/-73.1541607,45.0687127','-73.213755,45.089787/-73.2044777,45.097167',
 '-73.2478468,45.2459786/-73.247667,45.25','-73.52365,45.520707/-73.5197562,45.5052147',
 '-73.5562484,45.49077/-73.5559449,45.4909923','-73.5717896,45.4063155/-73.5646409,45.4068',
 '-73.6299516,45.4175921/-73.602464,45.419753','-73.644009,45.416487/-73.6307834,45.4175267',
 '-76.5,44.1754266/-76.49423,44.178779','-77.5711505,44.0546898/-77.5355376,44.079817',
 '-79.217595,43.244879/-79.2154082,43.2447696','-81.6919475,45.8142736/-81.659072,45.83623',
 '-81.781267,42.407259/-81.753262,42.4218049','-81.930179,45.995185/-81.9301226,45.9973666',
 '-82.3163112,45.6772469/-82.31625,45.681601','-82.454039,42.319096/-82.443112,42.3298436',
 '-82.5599806,42.5058848/-82.55704,42.508476','-83.8910656,46.0887891/-83.8907619,46.0956233',
 // Hudson Bay, northern Ontario and the Manitoba lakes
 '-69.982151,58.753821/-69.9527285,58.7677508','-69.998448,58.739192/-69.9527285,58.7677508',
 '-77.2485611,55.5823905/-77.233031,55.593337','-77.262054,55.57288/-77.2485611,55.5823905',
 '-78.250127,58.524878/-78.2401127,58.531011','-78.2634694,58.526182/-78.250127,58.524878',
 '-78.9799762,53.0260372/-78.9664966,53.0264267','-81.596191,52.398274/-81.5853019,52.3997244',
 '-83.7985063,55.2680545/-83.779946,55.2594','-83.818808,55.277521/-83.7985063,55.2680545',
 '-87.639789,56.112322/-87.635517,56.107616','-89.6252103,56.9497395/-89.525457,56.930705',
 '-91.5821779,57.1498654/-91.5489333,57.1565371','-92.542877,57.10578/-92.5268914,57.129534',
 '-93.447434,48.598214/-93.406607,48.611207','-97.2887767,51.5638888/-97.274682,51.545922',
 '-98.0798795,54.329632/-98.038852,54.356216','-98.3009,54.0239357/-98.279641,54.062735',
 // Pacific islands and inlets
 '-122.91847,49.293247/-122.889166,49.299054','-122.9344407,49.2919792/-122.9231236,49.2917943',
 '-123.6351697,48.3796797/-123.633154,48.3880935','-123.6421979,49.6457089/-123.621361,49.6535776',
 '-123.662704,49.088599/-123.6531441,49.0824038','-123.68273,49.087837/-123.657845,49.070821',
 '-123.847517,49.15409/-123.826048,49.146885','-123.890253,49.699653/-123.8900693,49.7036347',
 '-123.9084205,49.5051531/-123.908307,49.49151','-123.9517328,49.2100363/-123.946096,49.210974',
 '-123.9953155,50.2203942/-123.995253,50.224148','-123.995396,50.215559/-123.9953229,50.2199479',
 '-124.258848,49.609719/-124.248318,49.6028184','-124.273071,48.48062/-124.0962724,48.4352653',
 '-124.5892266,49.3879699/-124.579937,49.382489','-124.77599,49.568508/-124.765305,49.55338',
 '-125.1986801,48.8484902/-125.192687,48.848304','-126.14038,50.459432/-126.084124,50.444859',
 '-126.306251,50.587402/-126.304168,50.58235','-126.51083,50.866407/-126.466779,50.850519',
 '-126.974057,52.680754/-126.965366,52.686096','-127.175983,51.056639/-127.175386,51.056646',
 '-127.2773842,51.0554421/-127.175983,51.056639','-127.467381,51.09362/-127.197394,51.095101',
 '-127.5144409,51.0314021/-127.496347,51.061766','-127.555472,51.270099/-127.547916,51.270135',
 '-127.9986435,52.1745913/-127.990992,52.174804','-128.128543,52.922348/-128.120689,52.914235',
 '-128.231336,51.861974/-128.229402,51.877091','-128.495468,52.880891/-128.4779692,52.8630336',
 '-128.72933,52.32895/-128.728793,52.328043','-128.870105,53.258841/-128.694421,53.159109',
 '-129.084072,52.786095/-129.053349,52.78586','-129.131439,52.945911/-129.1313913,52.9559643',
 '-129.403465,53.403193/-129.373687,53.385962','-129.805999,53.379084/-129.803091,53.382737',
 '-130.089685,54.36485/-130.071056,54.342723','-130.237181,54.285189/-130.234895,54.27822',
 '-130.250571,54.197436/-130.24278,54.195423','-131.079904,52.214917/-131.066906,52.219888',
 '-132.649312,53.365122/-132.625101,53.365358',
]);

// In British Columbia an old survey and the detailed shore can differ
// by centimetres. Where both strips have the same owner on every date,
// dissolve their shared seam before clipping. Otherwise the outer strip
// can collapse in a tile, leaving the hidden inner seam as the coastline.
function joinSurveyStrips(faces,edges,repairs){
 const shared=new Map(),groups=new Map();
 for(const edge of edges){
  const {l,r}=edge.properties;
  if(!edge.geometry||l<0||l!==r)continue;
  const path=edge.geometry.coordinates;
  const west=within(path,[-140,48.2,-122.6,60]);
  if(!west&&!within(path,[-100,42,-69,60]))continue;
  const exposed=exposedJoins.has(segment(path[0],path.at(-1)));
  visit(path,k=>shared.set(k,{l,parts:[],edge,west,exposed}));
  groups.set(l,new Set());
 }
 for(const f of faces){
  const id=f.properties.id;
  if(!groups.has(id))continue;
  for(const p of polygons(f.geometry))for(const ring of p)visit(ring,k=>{
   const seam=shared.get(k);
   if(seam?.l===id&&(seam.exposed||ring===p[0]))seam.parts.push(p);
  });
 }
 for(const {l,parts,west,exposed} of shared.values()){
  if(parts.length!==2||parts[0]===parts[1])continue;
  if(!exposed&&!(west&&parts.some(p=>p.length===1&&collapsed(p[0],0,.5))))continue;
  for(const p of parts)groups.get(l).add(p);
 }
 for(const [id,parts] of groups){
  if(!parts.size)continue;
  const keep=new Set(),cuts=new Map();
  for(const p of parts)for(const r of p)visit(r,k=>{
   if(keep.delete(k)){
    const seam=shared.get(k);
    assert(seam&&seam.l===id,'Expected a shared coastal seam');
    cuts.set(seam.edge,(cuts.get(seam.edge)||0)+1);
   }else keep.add(k);
  });
  const merged=contours({type:'FeatureCollection',features:[...parts].map(p=>({type:'Feature',properties:{},geometry:polygon(p)}))});
  for(const p of merged)for(const r of p)visit(r,k=>assert(keep.delete(k),'Unexpected outer survey edge'));
  assert(!keep.size,'Survey outlines must agree before and after joining');
  for(const [e,n] of cuts){
   assert.equal(e.geometry.coordinates.length-1,n,'Partial coastal seam');
   repairs.push(e.geometry.coordinates);
   e.geometry=null;
  }
  let inserted=false;
  for(const f of faces)if(f.properties.id===id){
   const polygonsOfFace=polygons(f.geometry),subset=polygonsOfFace.filter(p=>!parts.has(p));
   if(subset.length===polygonsOfFace.length)continue;
   if(!inserted){subset.push(...merged);inserted=true;}
   f.geometry=multi(subset);
  }
 }
}