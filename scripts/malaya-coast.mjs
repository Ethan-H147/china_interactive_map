import assert from 'node:assert/strict';
import {insidePoint} from './canadian-land.mjs';
import {landIndex,polygons} from './geo-index.mjs';
import {bounds,contours,cut,editHistoricalEdges,matchIslands,same,visit,within} from './empire-edges.mjs';

// The historical coastal band was clipped twice, first to a coarse footprint
// then to the modern atlas. Its inland end left a notch along the Johor River
// and several partial islands. Keep the surrounding dated boundaries intact.
export function alignMalaya(display,malaysia,singapore,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const {parts,move,replace,finish}=edit;
 const modern=code=>polygons(malaysia.features.find(f=>f.properties.id===code).geometry);
 const tip=[104.012462,1.46426],end=[104.0808968,1.4961733];
 const at=(ring,p)=>ring.findIndex(q=>same(q,p));
 const a=parts(25127).find(([r])=>at(r,tip)>=0);
 const b=parts(25084).find(([r])=>at(r,tip)>=0);
 const i=at(a[0],tip),j=at(a[0],end),m=at(b[0],end),n=at(b[0],tip);
 assert(j-i===13&&n-m===5);
 const join=b[0].slice(m,n+1).reverse();
 repairs.push(bounds(a[0].slice(i,j+1)));
 replace(25127,a,[[[...a[0].slice(0,i),...join,...a[0].slice(j+1)],...a.slice(1)]]);
 const perak=parts(25110).find(p=>p.some(r=>at(r,[100.834646,4.018541])>=0));
 const hole=perak.find(r=>at(r,[100.834646,4.018541])>=0);
 assert(perak.indexOf(hole)>0);
 repairs.push(bounds(hole));
 replace(25110,perak,[perak.filter(r=>r!==hole)]);
 const point=[102.90075,5.792];
 const island=parts(25159).find(([r])=>at(r,point)>=0);
 const whole=modern('MY-11').find(([r])=>at(r,point)>=0);
 replace(25159,island,[whole]);repairs.push(bounds(whole[0]));

 // Penang and Malacca joined the Malayan Union in 1946. Their tiny fringe
 // polygons used to disappear at that date. Likewise keep the Johor shore
 // attached to the peninsula when Singapore is shown as a separate colony.
 for(const [from,to] of [[25076,25077],[25081,25082],[25122,25120],[25841,25084],[25842,25127]]){
  for(const p of [...parts(from)])move(from,p,to);
 }
 for(const p of [...parts(25092)]){
  const [[x,y]]=bounds(p[0]);
  move(25092,p,y<3?25120:x<100.34?25077:25082);
 }
 // Two rectangular clips joined the Malaysian mainland to Singapore
 // across the Strait of Johor. Preserve the original tip of the pier.
 const sg=25145;
 move(sg,parts(sg).find(([r])=>at(r,[103.5935788,1.3020055])>=0),25084);
 const mainland=parts(sg).find(([r])=>at(r,[103.6373557,1.3588778])>=0);
 const r=mainland[0].slice(),south=at(r,[103.6333271,1.3507732]);
 assert(south>0&&same(r[south+6],[103.633205,1.3505277]));
 const pier=r.splice(south+1,5);
 parts(25084).push([[...pier,r[south+1],r[south],pier[0]]]);
 repairs.push(bounds(pier));
 const inlet=singapore.features.flatMap(f=>polygons(f.geometry).flatMap(p=>p.slice(1))).find(r=>
  r.every(([x,y])=>x>=103.857&&x<=103.864&&y>=1.422&&y<=1.427));
 assert(inlet?.length===311);
 replace(sg,mainland,[[r,...mainland.slice(1),inlet]]);
 repairs.push(bounds(inlet));
 const peak=[100.28146,5.74389];
 const partial=parts(25845).find(([r])=>at(r,peak)>=0);
 const kedah=modern('MY-02').find(([r])=>at(r,peak)>=0);
 replace(25845,partial,[kedah]);repairs.push(bounds(kedah[0]));
 // The fringe generator followed Kedah and Perak past the Province
 // Wellesley limits. These stretches never belonged to Penang or Malacca.
 for(const [from,to] of [[25843,25084],[25844,25084],[25845,25089]]){
  for(const p of [...parts(from)])move(from,p,to);
 }
 const vertices=new Set(display.faces.features.filter(f=>f.properties.f>=0).flatMap(f=>polygons(f.geometry).flat(2).map(String)));
 for(const [code,id] of [['MY-01',25127],['MY-02',25089],['MY-04',25120],['MY-11',25159]]){
  for(const p of modern(code)){
   if(p[0].some(q=>vertices.has(String(q))))continue;
   assert(p[0].length<=30);
   parts(id).push(p);repairs.push(bounds(p[0]));
  }
 }
 // The edge of the ownership band ran through eight Sabah islands
 // off Semporna and Tawau. Keep the rest of the dated coastline,
 // including the surveyed boundary across Sebatik.
 const offshore=r=>within(r,[118.62,4.05,118.97,4.61]);
 const islands=modern('MY-12').filter(([r])=>offshore(r));
 assert.equal(islands.length,16);
 const north=25196;
 matchIslands(edit,north,[...parts(north).filter(([r])=>!offshore(r)),...islands],repairs);
 finish();
}

// The acquisition grid cut the Malayan interior into stair steps. It
// even detached pieces of the Johor shore before 1909. Reuse the state
// lines for the inland divides, keeping the exact historical seaboard,
// river mouths, international line and Straits Settlements perimeter.
// The districts of Seremban and Port Dickson approximate Sungei Ujong.
// https://img.sub.uni-hamburg.de/kitodo/PPN871033763_0051/PDF/00000506.pdf
export function alignMalayStates(display,malaysia,negeri,data,repairs,extra){
 const edit=editHistoricalEdges(display,repairs,extra);
 const early=25084,north=25089,johor=25127,pahang=25164,rest=25128;
 const frame=data.configs[data.years[1920].config];
 const ids=display.faces.features.map(f=>f.properties.f).filter(id=>frame.units[frame.face[id]]?.key==='malaya');
 const merge=features=>contours({type:'FeatureCollection',features});
 const [[coast,...holes]]=merge(display.faces.features.filter(f=>ids.includes(f.properties.f)&&f.geometry.coordinates.length));
 const mainland=landIndex([coast]);
 const layers=(file,codes)=>merge(file.features.filter(f=>codes.includes(+f.properties.id.split('-').at(-1))));
 const [[west]]=merge([...malaysia.features.filter(f=>['MY-08','MY-10','MY-14','MY-16'].includes(f.properties.id)),
  ...negeri.features.filter(f=>['MY-05-03','MY-05-05'].includes(f.properties.id))]);
 const [[jelebu]]=layers(negeri,[1]),[[central]]=layers(negeri,[2,4,6,7]);
 const [[south]]=layers(malaysia,[1]),[[east]]=layers(malaysia,[6]);
 const [[kedah],[kelantan]]=layers(malaysia,[2,3,9,11]);
 const border=[101.672439,5.787538],perak=[100.989382,5.784211],channel=[100.495001,5.133525];
 const port=[102.030311,2.438738],anchor=[102.02983,2.43921];
 const malacca=[102.59225,2.40541],mersing=[103.619543,2.653095],kuantan=[103.44507,4.18128];
 const join=(...paths)=>paths.flatMap((p,i)=>i?p.slice(1):p);
 // The physical coast retained the previous bend 75 m from this
 // district endpoint. Use that same bend on both sides of the cut.
 const divide=cut(central,malacca,port);
 divide[divide.length-1]=anchor;
 const regions=[
  [early,join(cut(coast,border,perak),cut(west,perak,channel),cut(coast,channel,anchor),cut(west,port,border))],
  [johor,jelebu],
  [rest,join(cut(coast,anchor,malacca),divide)],
  [johor,join(cut(coast,malacca,mersing),cut(south,mersing,malacca))],
  [pahang,join(cut(coast,mersing,kuantan),cut(east,kuantan,mersing))],
  [north,join(cut(coast,perak,channel),cut(kedah,channel,perak))],
  [north,join(cut(coast,kuantan,border),cut(kelantan,border,kuantan))]
 ];
 // The internal edges must cancel exactly, leaving the original outside.
 const open=new Set(),toggle=k=>{if(!open.delete(k))open.add(k);};
 visit(coast,toggle);
 for(const [,r] of regions)visit(r,toggle);
 assert.equal(open.size,0,'Malay state line endpoints');

 const match=malaysia.features.filter(f=>!['MY-12','MY-13','MY-15'].includes(f.properties.id))
  .map(f=>[f.properties.id,landIndex(polygons(f.geometry).flat())]);
 const target={'MY-01':johor,'MY-02':north,'MY-03':north,'MY-04':25120,'MY-06':pahang,'MY-08':early,'MY-10':early,'MY-11':north};
 for(const id of ids)for(const p of [...edit.parts(id)]){
  const pt=insidePoint(p);
  if(mainland(pt)){edit.move(id,p,-1);continue;}
  const code=match.find(([,test])=>test(pt))?.[0];
  // Two sub-centimetre folds are retired with their matching exterior
  // arcs after all regional edits. Keep them on the adjoining shore.
  if(!code){
   if(within(p[0],[102.13,6.2,102.16,6.22]))edit.move(id,p,north);
   else assert(within(p[0],[103.71,1.45,103.73,1.46]));
   continue;
  }
  const to=code==='MY-07'?pt[0]<100.36?25077:25082:target[code];
  assert(to,'Missing island owner '+code);
  edit.move(id,p,to);
 }
 let allocated=0;
 for(const [id,r] of regions){
  const test=landIndex([r]),inner=holes.filter(h=>test(insidePoint([h])));
  allocated+=inner.length;
  edit.parts(id).push([r,...inner]);repairs.push(bounds(r));
 }
 assert.equal(allocated,holes.length);
 edit.finish();

 for(const [year,{config}] of Object.entries(data.years)){
  const {face,units}=data.configs[config];
  face[pahang]=year>=1888?face[early]:-1;
  face[rest]=year>=1889?face[early]:-1;
  const unit=units[face[early]];
  if(!unit||year>=1909)continue;
  unit.bounds=bounds(ids.filter(id=>face[id]===face[early]).flatMap(id=>edit.parts(id).flatMap(([r])=>r)));
  if(year<1888)unit.label=[101.038,4.418];
 }
}
