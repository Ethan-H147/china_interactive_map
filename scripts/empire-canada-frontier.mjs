import assert from 'node:assert/strict';
import clip from 'polygon-clipping';
import {command,fc} from './build-regional-dataset.mjs';
import {polygons,lineIndex,landIndex,metres} from './geo-index.mjs';
import {geographicAreaKm2} from './geographic-area.mjs';
import {insidePoint} from './canadian-land.mjs';
import {bounds,cut,contours,editHistoricalEdges,multi,polygon,same,segment,visit,within} from './empire-edges.mjs';

// Only land sections of the same frontier used by the map. In particular,
// retain the international water lines in the Great Lakes and the surveyed
// Chiputneticook chain. Those lines do not indicate a physical shore.
const surveys=borders=>borders.features.filter(f=>f.properties.pair==='CAN-USA'&&
 !f.properties.resolvedFrontier.endsWith('WATER')).map(f=>f.geometry.coordinates);
const feature=(id,coordinates)=>({type:'Feature',properties:{id},geometry:polygon(coordinates)});
const empty=p=>({type:'Feature',properties:{f:-1},geometry:multi(p)});
const windows=[[-141.35,55.7,-129.6,69.8],[-123.22,48.87,-95.1,49.14],[-74.75,44.85,-67.61,47.6]];
const inland=([x,y])=>x< -68||y>=45.94325;

// The source clipped the two sides of the same surveyed line separately.
// Slivers in between were treated as holes in every period, including
// years when a single unit spanned the line. Identify the exact hole in
// the surrounding ring and check its entire perimeter before closing it.
export function closeSurveyHoles(display,borders,repairs,extra){
 const distance=lineIndex(surveys(borders));
 const guard=[[-141.05,55.9,-129.9,69.6],[-122.8,48.94,-95.34,49.06],[-74.648,44.956,-67.728,47.62]];
 const open=new Map(),hits=new Map();
 for(const f of display.faces.features){
  if(f.properties.f<0)continue;
  for(const p of polygons(f.geometry))for(const ring of p.slice(1)){
   if(ring.length>15||!guard.some(b=>within(ring,b))||!ring.every(inland))continue;
   const distances=ring.slice(0,-1).map(distance);
   if(Math.max(...distances)>230||distances.filter(x=>x<2).length<1)continue;
   const row={id:f.properties.f,p,ring,seen:0};
   visit(ring,k=>open.set(k,row));
   hits.set(ring,row);
  }
 }
 for(const e of display.arcs.features)if(e.geometry){
  const {l,r}=e.properties;
  visit(e.geometry.coordinates,k=>{
   const row=open.get(k);
   if(row&&row.id===l&&r<0)row.seen++;
  });
 }
 const remove=new Map(),patches=[];
 for(const {id,p,ring,seen} of hits.values()){
  if(seen!==ring.length-1)continue;
  if(!remove.has(p))remove.set(p,{id,holes:new Set()});
  remove.get(p).holes.add(ring);
  patches.push([ring]);repairs.push(bounds(ring));
 }
 const edit=editHistoricalEdges(display,repairs,extra);
 for(const [p,{id,holes}]of remove)edit.replace(id,p,[p.filter(r=>!holes.has(r))]);
 edit.finish();

 // Along the Quebec highlands some of the same gaps span two dated
 // cells. They are complete rings only in the neutral land. Stop before
 // the St John and leave the larger lakes and connected channels open.
 const seen=new Set(patches.map(([r])=>String(bounds(r))));
 for(const f of display.faces.features)if(f.properties.f<0)for(const p of polygons(f.geometry)){
  for(const ring of p.slice(1)){
   if(!within(ring,[-74.65,44.93,-69.07,47.49])||ring.length>40)continue;
   const key=String(bounds(ring));
   if(seen.has(key))continue;
   // On the Maine boundary the Canadian outline leaves a triangular
   // piece separated from its own bank. Both sides meet the same two
   // surveyed turns. The long thin gap in Vermont runs into a real lake.
   // Close only its two tails, stopping on the original shore.
   if(key==='-71.6821126,45.011573,-71.499915,45.024912'){
    const left=[-71.639774,45.012361],right=[-71.613623,45.012704];
    const bank=cut(ring,right,left);
    patches.push([[...bank,right]]);repairs.push(bounds(bank));
    continue;
   }
   const maine=key==='-70.060035,46.416334,-70.054699,46.425268';
   const distances=ring.slice(0,-1).map(distance);
   if((!maine&&Math.max(...distances)>275)||distances.filter(x=>x<.15).length<2)continue;
   seen.add(key);patches.push([ring]);repairs.push(bounds(ring));
  }
 }
 display.faces.features.push(empty(patches));
 // On the eastern land section the atlas border follows the US bank
 // of these cuts. Out west the provincial outlines use the survey itself.
 return patches.filter(([ring])=>ring[0][0]>-75);
}

// Work only with complete differences near the surveyed border. Reject
// anything that reaches a crop boundary (e.g. the surrounding ocean).
function crop(land,[w,s,e,n]){
 const box=[w,s,e,n],limit=[[[w,s],[w,n],[e,n],[e,s],[w,s]]];
 const cells=[];
 for(const f of land)for(const p of polygons(f.geometry)){
  const [[a,b],[c,d]]=bounds(p[0]);
  if(a>=e||b>=n||c<=w||d<=s)continue;
  if(within(p[0],box))cells.push(p);
  else cells.push(...clip.intersection(p,limit));
 }
 return clip.union(...cells);
}

function surveyStrips(display,data,regions,borders,patches){
 const frame=data.configs[data.years[1924].config];
 const active=display.faces.features.filter(f=>frame.units[frame.face[f.properties.f]]?.key==='canada');
 const distance=lineIndex(surveys(borders)),strips=[];
 const provinces=regions.features.map(f=>{
  const rings=polygons(f.geometry).flat();
  return {code:f.properties.id,hit:landIndex(rings),rings};
 });
 function earlier(p){
  const q=insidePoint(p);
  // A scanline may be between the two separately rounded surveys.
  const near=c=>(c.distance??=lineIndex(c.rings))(q);
  const home=provinces.find(c=>c.hit(q))??provinces.filter(c=>near(c)<275).sort((a,b)=>near(a)-near(b))[0];
  assert(home,'Missing province at '+q);
  const id={'CA-AB':1197,'CA-SK':1197,'CA-MB':1197,'CA-BC':1336,'CA-YT':1302,'CA-QB':673,'CA-NB':846}[home.code];
  assert(id,'Unexpected survey in '+home.code);
  return id;
 }
 for(const box of windows){
  const old=crop(active,box),now=crop([...regions.features,empty(patches)],box);
  const [x,y,u,v]=box;
  for(const gain of [true,false]){
   const delta=gain?clip.difference(now,old):clip.difference(old,now);
   for(const p of delta){
    const ring=p[0];
    if(!within(ring,[x+1e-6,y+1e-6,u-1e-6,v-1e-6])||!ring.every(inland))continue;
    if(!ring.some(q=>distance(q)<100)||ring.some(q=>distance(q)>2500))continue;
    if(geographicAreaKm2(polygon(p))<.0000001)continue;
    strips.push({p,box:bounds(ring).flat(),target:gain?earlier(p):-1});
   }
  }
 }
 return strips;
}

// Preserve the original chronology on the far side of every transfer.
// A strip with the same owners throughout history reuses its existing ID.
function ownerIndex(data){
 const {configs}=data,ids=new Map();
 for(let id=0;id<configs[0].face.length;id++){
  const sig=configs.map(c=>c.face[id]??-1).join();
  if(!ids.has(sig))ids.set(sig,id);
 }
 return (old,next)=>{
  const owners=configs.map(({face})=>(face[673]>=0?face[next]:face[old])??-1);
  if(owners.every(i=>i<0))return -1;
  const sig=owners.join();
  if(!ids.has(sig)){
   ids.set(sig,configs[0].face.length);
   configs.forEach(({face},i)=>face.push(owners[i]));
  }
  return ids.get(sig);
 };
}

// A strip can cut across a much older boundary. Follow it from the
// exact point on one bank to its continuation on the other. Where a
// straight line would leave the strip, use the nearest interior bend.
function crossing(ring,a,b){
 const perimeter=new Set(),inside=landIndex([ring]);
 visit(ring,k=>perimeter.add(k));
 function visible(a,b){
  if(perimeter.has(segment(a,b)))return true;
  if(!inside([(a[0]+b[0])/2,(a[1]+b[1])/2]))return false;
  const side=(u,v,p)=>(u[0]-p[0])*(v[1]-p[1])-(v[0]-p[0])*(u[1]-p[1]);
  for(let i=1;i<ring.length;i++){
   const p=ring[i-1],q=ring[i];
   if(side(a,b,p)*side(a,b,q)<0&&side(p,q,a)*side(p,q,b)<0)return false;
  }
  return true;
 }
 if(visible(a,b))return [a,b];
 const via=ring.filter(p=>!same(p,a)&&!same(p,b)&&visible(a,p)&&visible(p,b));
 const length=q=>metres(a,q)+metres(q,b);
 via.sort((p,q)=>length(p)-length(q));
 return via.length?[a,via[0],b]:null;
}

// The earlier and later divides may cross several times within the
// same strip. Pair adjacent ends along the shortest interior paths.
// The second mosaic only includes the strips, leaving both banks intact.
async function splitHighlandStrips(cells,holes,sides,frame){
 const masks=[];
 for(const [ring] of contours(fc(holes))){
  const sidesAt=[];
  visit(ring,k=>sidesAt.push(frame.face[sides.get(k)]));
  if(sidesAt.includes(undefined))continue;
  const points=ring.slice(0,-1).filter((p,i)=>sidesAt[i]!==sidesAt.at(i-1));
  if(!points.length)continue;
  assert([2,4].includes(points.length));
  function connect(start){
   let length=0,paths=[];
   for(let i=start;i<points.length;i+=2){
    const a=points[i],b=points[(i+1)%points.length],path=crossing(ring,a,b);
    if(!path)return {length:Infinity};
    const run=cut(ring,a,b);
    visit(path,(k,p,q)=>length+=metres(p,q));
    paths.push(run.concat(path.slice(0,-1).reverse()));
   }
   return {length,paths};
  }
  let best=connect(0);
  if(points.length===4){
   const other=connect(1);
   if(other.length<best.length)best=other;
  }
  assert(best.paths,'No interior crossing at '+points[0]);
  for(const path of best.paths)masks.push(feature('earlier',[path]));
 }
 const parts=await command(fc([...holes.map((f,id)=>({...f,properties:{id}})),...masks]),
  '-mosaic calc="ids=collect(id)"',{precision:null});
 const next=new Map(),rim=new Set();
 const toggle=k=>{if(!rim.delete(k))rim.add(k);};
 for(const f of holes)visit(polygons(f.geometry)[0][0],toggle);
 for(const part of parts.features){
  const ids=(part.properties.ids||[]).filter(Number.isInteger);
  assert.equal(ids.length,1,'Unexpected overlap in highland strip');
  const source=holes[ids[0]],length=new Map();
  for(const p of polygons(part.geometry))for(const ring of p)visit(ring,(k,a,b)=>{
   toggle(k);
   const id=sides.get(k);
   if(id!==undefined)length.set(id,(length.get(id)||0)+metres(a,b));
  });
  const prior=[...length].sort((a,b)=>b[1]-a[1])[0]?.[0];
  assert(prior!==undefined,'Missing earlier survey bank');
  part.properties=source.properties;
  next.set(part,prior);
 }
 assert.equal(rim.size,0,'Exact bank on both sides of the colonial crossing');
 cells.features.push(...next.keys());
 return next;
}

// Two surveys of the Quebec highlands left empty strips between the
// colonial cells. The dated Canadian outline only covers them from 1866.
// Mark complete dry strips and the small tips on the other side of the
// line. Keep lakes and channels outside the repair.
function highlandDates(cells,strips,data){
 const frame=data.configs[data.years[1773].config];
 const sides=new Map(),gaps=new Set(),ends=[],cuts=new Set();
 for(const cell of cells.features){
  const ids=cell.properties.ids||[],ring=polygons(cell.geometry)[0][0];
  const key=ids.find(id=>typeof id==='string');
  const target=key?strips[+key.slice(5)].target:null;
  const id=ids.find(Number.isInteger);
  if(id!==undefined&&frame.face[id]>=0){
   visit(ring,k=>sides.set(k,id));
   continue;
  }
  if(!within(ring,[-74.75,44.85,-69.07,47.6]))continue;
  if((id===undefined&&target===673)||(id===673&&target===null&&geographicAreaKm2(cell.geometry)<.1)){
   gaps.add(cell);
   visit(ring,k=>cuts.add(k));
  }else if(!ids.length&&ring.length<=6&&geographicAreaKm2(cell.geometry)<.00001)ends.push(cell);
 }
 for(const cell of ends)visit(polygons(cell.geometry)[0][0],k=>{
  if(cuts.has(k))gaps.add(cell);
 });
 assert.equal(gaps.size,258,'Expected highland strips and survey junctions');
 cells.features=cells.features.filter(cell=>!gaps.has(cell));
 // The two lake shores intersect the border at three points. A rounded
 // extra vertex produced a triangle less than 3 cm wide at each point.
 const coast=new Set();
 for(const cell of gaps)visit(polygons(cell.geometry)[0][0],k=>{
  if(!sides.has(k)&&!coast.delete(k))coast.add(k);
 });
 const holes=[...gaps].filter(cell=>{
  const ring=polygons(cell.geometry)[0][0];
  if(ring.length!==4||geographicAreaKm2(cell.geometry)>.000025)return true;
  const adjacent=new Set();
  visit(ring,k=>{if(coast.has(k)||sides.has(k))adjacent.add(frame.face[sides.get(k)]);});
  return !(adjacent.has(undefined)&&adjacent.size===3);
 });
 assert.equal(gaps.size-holes.length,3,'Lake shore intersections');
 return splitHighlandStrips(cells,holes,sides,frame);
}

// The atlas uses its dated Canadian map from 1866 to 1930. The separate
// imperial clip had reduced the same border to a few straight sections.
// Insert only the strips between those two paths into the shared mesh.
export async function alignCanadianSurvey(data,display,regions,borders,patches,repairs,extra){
 const strips=surveyStrips(display,data,regions,borders,patches);
 const assign=ownerIndex(data),inputs=[],byId=new Map(),touch=[];
 for(const f of display.faces.features){
  const id=f.properties.f;
  if(id<0)continue;
  if(!byId.has(id))byId.set(id,[]);
  for(const p of polygons(f.geometry)){
   byId.get(id).push(p);
   const [[x,y],[u,v]]=bounds(p[0]);
   if(!strips.some(({box:[w,s,e,n]})=>x<=e&&u>=w&&y<=n&&v>=s))continue;
   touch.push({id,p});
   inputs.push(feature(id,p));
  }
 }
 for(const [i,{p}]of strips.entries())inputs.push(feature('strip'+i,p));
 const cells=await command(fc(inputs),'-mosaic calc="ids=collect(id)"',{precision:null});
 const earlier=await highlandDates(cells,strips,data);
 const revised=new Map();
 for(const cell of cells.features){
  const ids=cell.properties.ids||[],source=ids.filter(Number.isInteger);
  const changes=ids.filter(id=>typeof id==='string');
  assert(changes.length<=1);
  if(!source.length&&!changes.length&&!earlier.has(cell))continue;
  // The source contains a pair of sub-square-metre overlaps on the
  // Washington shore. Keep the occupied Canadian side of each.
  if(source.length>1)assert(geographicAreaKm2(cell.geometry)<.000001);
  const old=source.find(id=>data.configs[data.years[1924].config].face[id]>=0)??source[0]??-1;
  const prior=earlier.get(cell)??old;
  const id=changes.length?assign(prior,strips[+changes[0].slice(5)].target):
   earlier.has(cell)?assign(prior,old):old;
  if(id<0)continue;
  if(!revised.has(id))revised.set(id,[]);
  revised.get(id).push(cell);
 }
 // The coastal input has several records per ID. Give the edge editor
 // a single view of the affected IDs. Leave all other records in place.
 const changed=new Set([...touch.map(t=>t.id),...revised.keys()]);
 const group=[...changed].map(f=>({type:'Feature',properties:{f},geometry:multi(byId.get(f)||[])}));
 const edit=editHistoricalEdges({faces:fc(group),arcs:display.arcs},repairs,extra);
 for(const {id,p} of touch)edit.replace(id,p,[]);
 for(const [id,rows] of revised)edit.parts(id).push(...contours(fc(rows)));
 const offset=extra.length;
 edit.finish();
 // Two adjacent polygons can have the same dated ID. Their old seam
 // cancels from the perimeter comparison. Retire it only if neither
 // revised polygon uses it anymore, before assigning zoom weights.
 const internal=[...display.arcs.features,...extra].filter(e=>e.geometry&&e.properties.l===e.properties.r&&changed.has(e.properties.l));
 const obsolete=new Set();
 for(const e of internal)visit(e.geometry.coordinates,k=>obsolete.add(e.properties.l+':'+k));
 for(const f of group)for(const p of polygons(f.geometry))for(const ring of p){
  visit(ring,k=>obsolete.delete(f.properties.f+':'+k));
 }
 for(const e of internal){
  let count=0;
  visit(e.geometry.coordinates,k=>{if(obsolete.has(e.properties.l+':'+k))count++;});
  if(!count)continue;
  assert.equal(count,e.geometry.coordinates.length-1,'Partially retained survey seam');
  repairs.push(e.geometry.coordinates);
  e.geometry=null;
 }
 display.faces.features=display.faces.features.filter(f=>!changed.has(f.properties.f));
 display.faces.features.push(...group);
 for(const {p} of strips)repairs.push(bounds(p[0]));
 for(const e of extra.slice(offset)){
  const {l,r}=e.properties;
  if(r>=0&&!data.configs.some(({face})=>face[l]>=0&&face[r]>=0&&face[l]!==face[r]))e.properties.selectionOnly=true;
 }
}

// Look only at exposed edges in the retained Canadian lake and Arctic
// cells. Two independent copies of the Canadian survey must supply the
// same replacement chain, including both junctions. Preserve internal
// seams, international river boundaries and the regional water mask.
export function alignLakeBanks(display,canada,water,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const ids=new Set([1197,1302,21608,12745]);
 const anchor=new Map(),reference=new Set(),exposed=new Set();
 for(const id of ids)for(const p of edit.parts(id))for(const r of p)for(const q of r)anchor.set(String(q),null);
 for(const f of display.faces.features)if(f.properties.f<0){
  for(const p of polygons(f.geometry))for(const r of p)for(let i=0;i<r.length-1;i++){
   const k=String(r[i]);
   if(anchor.has(k))anchor.set(k,anchor.get(k)===null?{r,i}:false);
  }
 }
 for(const f of canada.features)for(const p of polygons(f.geometry))for(const r of p)visit(r,k=>{
  if(reference.has(k))reference.delete(k);else reference.add(k);
 });
 for(const f of [...display.arcs.features,...extra]){
  const {l,r}=f.properties;
  if(!f.geometry||!ids.has(l)&&!ids.has(r))continue;
  if(l>=0&&r<0)visit(f.geometry.coordinates,k=>exposed.add(k));
 }
 const check=features=>{
  const rows=new Map();
  for(const f of features)for(const p of polygons(f.geometry)){
   const [[x,y],[u,v]]=bounds(p[0]);
   if(y>84||v<48||x> -61||u< -141)continue;
   const entry={x,y,u,v,p};
   for(let i=Math.floor(y);i<=v;i++){
    if(!rows.has(i))rows.set(i,[]);
    rows.get(i).push(entry);
   }
  }
  return pt=>(rows.get(Math.floor(pt[1]))||[]).some(h=>pt[0]>=h.x&&pt[0]<=h.u&&pt[1]>=h.y&&pt[1]<=h.v&&
   (h.inside??=landIndex(h.p))(pt));
 };
 const occupied=check([...display.faces.features.filter(f=>f.properties.f>=0),...water]);
 const dry=check(canada.features);
 // Some of the original clips left tiny detached pieces. If an entire
 // piece is within the restored strip, join it to its own dated cell.
 // Allow one centimetre at intersections rounded to seven decimals.
 const joined=new Set();
 function joinPieces(band,id){
  const [[x,y],[u,v]]=bounds(band);
  const contains=landIndex([band]),distance=lineIndex([band]);
  for(const p of edit.parts(id)){
   if(p.length!==1)continue;
   const [[a,b]]=p[0];
   if(a<x-.000001||a>u+.000001||b<y-.000001||b>v+.000001)continue;
   const pt=insidePoint(p);
   if(pt&&contains(pt)&&p[0].every(q=>contains(q)||distance(q)<.01))joined.add(p);
  }
 }
 // A small island straddles two chronologies at 70°N. Retain both
 // intersections with the 70th parallel when restoring its east bank.
 function splitIsland(path){
  if(!same(path[0],[-80.889476,69.99555])||!same(path.at(-1),[-80.877158,70.006797]))return path;
  const [[top,left,right]]=edit.parts(25626).find(([r])=>same(r[0],path.at(-1)));
  assert(left[1]===70&&right[1]===70);
  return [path[0],path[1],right,left,top];
 }
 // The middle scanline sometimes lands on a shared edge. Require
 // unoccupied dry land well inside one of the spans between bends.
 function openLand(ring){
  const levels=[...new Set(ring.map(p=>p[1]))].sort((a,b)=>a-b);
  const distance=lineIndex([ring]);
  for(let j=1;j<levels.length;j++){
   const y=(levels[j]+levels[j-1])/2,xs=[];
   for(let i=1;i<ring.length;i++){
    const a=ring[i-1],b=ring[i];
    if((a[1]>y)!==(b[1]>y))xs.push(a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]));
   }
   xs.sort((a,b)=>a-b);
   for(let i=1;i<xs.length;i+=2){
    const pt=[(xs[i-1]+xs[i])/2,y];
    if(distance(pt)>.25&&dry(pt)&&!occupied(pt))return true;
   }
  }
  return false;
 }
 const match=(ring,id)=>{
  const steps=[];
  let last;
  for(let i=0;i<ring.length;i++){
   const next=anchor.get(String(ring[i]));
   if(!next)continue;
   if(last&&next.r===last.r){
    const {r}=next,n=r.length-1,a=last.i,b=next.i,first=last.j;
    const dist=(b-a+n)%n,forward=dist<=n-dist,len=forward?dist:n-dist;
    if(len>=2&&len<=60&&i-first<=16){
     const path=Array.from({length:len+1},(_,j)=>r[(a+(forward?j:-j)+n)%n]);
     const old=ring.slice(first,i+1);
     if(old.length!==path.length||old.some((p,j)=>!same(p,path[j]))){
      let ok=true;
      visit(old,k=>{if(!exposed.has(k))ok=false;});
      visit(path,k=>{if(!reference.has(k))ok=false;});
      const distance=ok&&lineIndex([old]);
      // Disregard differences below one metre from quantization.
      if(ok&&path.some(q=>distance(q)>1)){
       const band=[...old,...path.slice(0,-1).reverse()];
       if(openLand(band)){
        joinPieces(band,id);
        steps.push({first,i,old,path:splitIsland(path)});
       }
      }
     }
    }
   }
   last={...next,j:i};
  }
  return steps;
 };

 let count=0;
 function patch(ring,steps){
  if(!steps.length)return ring;
  const out=[];let cursor=0;
  for(const {first,i,old,path} of steps){
   for(let j=cursor;j<first;j++)out.push(ring[j]);
   out.push(...path.slice(0,-1));
   repairs.push(old,path);
   cursor=i;
   count++;
  }
  return out.concat(ring.slice(cursor));
 }
 const changes=new Map();
 for(const id of ids)for(const p of edit.parts(id)){
  const steps=p.map(r=>match(r,id));
  if(steps.some(s=>s.length))changes.set(p,steps);
 }
 for(const id of ids)for(const p of [...edit.parts(id)]){
  if(joined.has(p))edit.replace(id,p,[]);
  else if(changes.has(p))edit.replace(id,p,[p.map((r,i)=>patch(r,changes.get(p)[i]))]);
 }
 assert.equal(count,1858,'Canadian lake and island shore survey');
 assert.equal(joined.size,102,'Canadian shore fragments');
 edit.finish();
}
