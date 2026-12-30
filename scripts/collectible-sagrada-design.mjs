import {makeInlays,sandstone} from './sagrada-patterns.mjs';
import {mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {MeshoptSimplifier} from 'meshoptimizer';
import * as T from 'three';

// The long axis runs from the apse (-X) to the Glory entrance (+X).
// Local facade coordinates are horizontal, vertical and distance out of the wall.
export function buildBasilica(){
 // Neutral multipliers keep the inlaid stone from getting tinted twice.
 const colors={
  portal:'#fff8e8',bells:'#ffffff',piers:'#ffffff',ceramic:'#ffffff',lantern:'#ffffff',vitral:'#ffffff',blocks:'#ffffff',
  sand:sandstone.face,ochre:sandstone.weathered,trim:sandstone.edge,carving:'#f7e6ca',marble:'#f9ebd2',
  honey:'#eddbbc',chalk:'#fff4df',gray:'#ad9c88',shade:'#805e48',pave:'#e0cdb1',
  court:'#f0e6d5',sky:'#70bed6',base:'#122e31',brass:'#d5a351',dark:'#362221',glass:'#13425a',
  amber:'#ffac16',ruby:'#df3829',jade:'#10937e',blue:'#137bc0',white:'#fff9e4',leaf:'#20553e',juniper:'#447238'
 };
 const pieces=new Map(),cache=new Map(),tau=Math.PI*2;
 const group=new T.Group(),matrix=new T.Matrix4(),normalMatrix=new T.Matrix3(),point=new T.Vector3(),normal=new T.Vector3(),up=new T.Vector3(0,1,0);
 const v=p=>new T.Vector3(...p),qEuler=r=>new T.Quaternion().setFromEuler(new T.Euler(...r));
 let frame=new T.Matrix4();
 function cached(key,make){if(!cache.has(key))cache.set(key,make());return cache.get(key);}
 function put(geo,p,scale,mat,q=new T.Quaternion()){
  if(!pieces.has(mat))pieces.set(mat,{pos:[],norm:[],idx:[]});
  const dst=pieces.get(mat),start=dst.pos.length/3;
  matrix.compose(v(p),q,v(scale)).premultiply(frame);normalMatrix.getNormalMatrix(matrix);
  const {position,normal:n,uv}=geo.attributes;
  if(['portal','bells','piers','ceramic','lantern','vitral','blocks','court'].includes(mat)){
   dst.uv??=[];dst.uv.push(...uv.array);
  }
  for(let i=0;i<position.count;i++){point.fromBufferAttribute(position,i).applyMatrix4(matrix);normal.fromBufferAttribute(n,i).applyNormalMatrix(normalMatrix);dst.pos.push(point.x,point.y,point.z);dst.norm.push(normal.x,normal.y,normal.z);}
  const ix=geo.index;for(let i=0;i<(ix?.count??position.count);i++)dst.idx.push(start+(ix?ix.getX(i):i));
 }
 const box=(x,y,z,w,h,d,m)=>put(cached('box',()=>new T.BoxGeometry(1,1,1)),[x,y,z],[w,h,d],m);
 const orb=(x,y,z,rx,ry,rz,m,r=[0,0,0])=>put(cached('orb',()=>new T.SphereGeometry(1,8,5)),[x,y,z],[rx,ry,rz],m,qEuler(r));
 function rod(a,b,r,s,m,n=8){
  const dir=v(b).sub(v(a)),h=dir.length();if(h<.001)return;
  const ratio=Math.round(s/r*100)/100;
  const g=cached('rod'+n+'/'+ratio,()=>new T.CylinderGeometry(ratio,1,1,n));
  put(g,v(a).lerp(v(b),.5).toArray(),[r,h,r],m,new T.Quaternion().setFromUnitVectors(up,dir.normalize()));
 }
 function profile(x,z,rows,m,n=32){
  const geo=new T.LatheGeometry(rows.map(([y,r])=>new T.Vector2(r,y)),n);
  put(geo,[x,0,z],[1,1,1],m);geo.dispose();
 }
 function ring(x,y,z,r,t,m){put(cached('ring',()=>new T.TorusGeometry(1,.065,6,40)),[x,y,z],[r,r,t/.065],m,qEuler([Math.PI/2,0,0]));}
 function panel(points,z,d,m){
  const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));shape.closePath();
  const geo=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});put(geo,[0,0,z],[1,1,1],m);geo.dispose();
 }
 const local=(x,z,angle,fn)=>{const old=frame;frame=old.clone().multiply(new T.Matrix4().makeTranslation(x,0,z)).multiply(new T.Matrix4().makeRotationY(angle));fn();frame=old;};
 // Nested pointed openings. The jambs have depth and a continuous pointed archivolt.
 function arch(x,y,z,w,h,depth,face,back){
  const spring=h*.49,pts=[[-w/2,0],[-w/2,spring]];
  for(let i=1;i<=7;i++){const a=i/7;pts.push([-w/2*(1-a*a),spring+(h-spring)*a]);}
  for(let i=6;i>=0;i--){const a=i/7;pts.push([w/2*(1-a*a),spring+(h-spring)*a]);}pts.push([w/2,0]);
  const path=pts.map(([u,v])=>[x+u,y+v]);
  panel(path,z,.13,back);
  for(let i=1;i<path.length;i++)rod([...path[i-1],z+depth],[...path[i],z+depth],Math.min(w*.065,.46),Math.min(w*.065,.46),face,7);
 }
 // A patch follows a shaped surface. Column and row counts refer to cells.
 // Duplicate seam corners here, then weld after normals and UVs are final.
 function patch(material,cols,rows,pointAt,uvAt){
  const geo=new T.BufferGeometry(),p=[],uv=[],idx=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
   p.push(...pointAt(i,j));uv.push(...uvAt(i,j));
   if(i<cols&&j<rows){
    const a=j*(cols+1)+i,b=a+cols+1;
    idx.push(a,a+1,b,b,a+1,b+1);
   }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeVertexNormals();
  put(geo,[0,0,0],[1,1,1],material);
 }
 function barrel(x,z,rows,material,sides,repeats=1,flute=0){
  for(let k=0;k<repeats;k++)patch(material,sides,rows.length-1,(i,j)=>{
   const [y,r,twist=0]=rows[j],a=tau*(k+i/sides)/repeats+twist;
   const rr=r*(1+flute*Math.cos(i*Math.PI/2));
   return [x+rr*Math.sin(a),y,z+rr*Math.cos(a)];
  },(i,j)=>[i/sides,1-(rows[j][3]??j/(rows.length-1))]);
 }
 function face(x,y,z,w,h,material){
  patch(material,2,2,(i,j)=>[x+w*(i/2-.5),y+h*j/2,z],(i,j)=>[i/2,1-j/2]);
 }
 // Turned green stone with a brass fillet and a radial inlaid pavement.
 profile(0,0,[[-9,0],[-9,59],[-8,63],[-7,64],[-3,64],[-2.3,63],[-2,61],[-1,61],[-1,0]],'base',120);
 profile(0,0,[[-7.4,63.7],[-7,64.1],[-6.75,64.1],[-6.6,64],[-6.5,63.8]],'brass',120);
 profile(0,0,[[-3.7,64],[-3.4,64.15],[-3.1,64.15],[-3,64]],'brass',120);
 profile(0,0,[[-1.3,59],[-.5,59],[-.15,57.9],[.06,57.9],[.06,57],[0,56.8]],'brass',120);
 put(new T.CylinderGeometry(64.15,64.15,2.6,24,1,true,-.16,.32),[0,-5.1,0],[1,1,1],'brass');
 for(let i=0;i<24;i++){
  const a=tau*i/24;
  const xy=(u,v)=>{const t=a+u*tau/24,r=v*57.05;return [Math.sin(t)*r,Math.cos(t)*r]};
  patch('court',3,8,(u,v)=>{const [x,z]=xy(u/3,(v+.01)/8.01);return [x,0,z]},
   (u,v)=>xy(u/3,(v+.01)/8.01).map(t=>.5+t/114.2));
 }
 // The slender parabolic belfries have a different stone colour at each
 // entrance. Sloped sound deflectors project out from the curved envelope.
 function apostle(x,z,top,variant,stone){
  const shoulder=top*.565,neck=top-17.8;
  const R=t=>4.08*Math.sqrt(1-.59*Math.pow(t,1.67));
  const Y=t=>shoulder+(neck-shoulder)*t;
  barrel(x,z,[[0,5],[16,4.96],[shoulder*.48,4.82],[shoulder*.739,4.63]],'blocks',8,4,.022);
  for(let j=0;j<10;j++){
   // Set the lancet into the curved masonry between adjacent ribs.
   patch('vitral',2,3,(i,k)=>{
    const a=(j+.5+.34*(i-1))*tau/10,rr=5.14-.057*k;
    return [x+rr*Math.sin(a),6+3.47*k,z+rr*Math.cos(a)];
   },(i,k)=>[i/2,1-k/3]);
  }
  barrel(x,z,[[shoulder*.725,4.68],[shoulder*.81,4.54],[shoulder-.8,4.29]],'piers',8,5,.04);
  profile(x,z,[[0,5.22],[2,5.15],[3.7,4.93]],stone,16);
  profile(x,z,[[shoulder-1.89,4.37],[shoulder-1,4.62],[shoulder-.2,4.45],[shoulder+.25,4.14]],'honey',20);
  for(let j=0;j<10;j++){
   const a=j*tau/10,at=(r,y)=>[x+r*Math.sin(a),y,z+r*Math.cos(a)];
   rod(at(4.95,1),at(4.61,shoulder*.66),.54,.38,stone,6);
   rod(at(4.61,shoulder*.66),at(4.24,shoulder-1),.39,.28,'honey',6);
   rod(at(4.79,shoulder*.62),at(4.72,shoulder*.71),.75,.15,'trim',5);
   rod(at(4.55,shoulder-1.22),at(4.21,shoulder+1.65),.45,.14,'sand',5);
  }
  const rows=Array.from({length:7},(_,i)=>[Y(i/6),R(i/6),.07*i/6]);
  barrel(x,z,rows,'bells',16,3,.089);
  // The buttresses continue unbroken above the paired stone louvres.
  for(let j=0;j<12;j++){
   const at=t=>[x+R(t)*1.074*Math.sin(j*tau/12+.07*t),Y(t),z+R(t)*1.074*Math.cos(j*tau/12+.07*t)];
   for(let k=0;k<3;k++)rod(at(k/3),at((k+1)/3),.314-.045*k,.269-.045*k,stone,5);
  }
  // A long tapering mosaic frustum supports a gilded crozier and a
  // branching, faceted enamel cross. Alternate the orientation of the arms.
  barrel(x,z,[[neck-.46,2.85],[neck+1,2.72],[neck+5.94,1.77],[neck+8.81,1.21]],'ceramic',8,4,.068);
  profile(x,z,[[neck+7.65,1.36],[neck+8.7,1.61],[neck+9.58,1.76],[neck+10.2,1.11],[neck+10.9,1.02]],'amber',10);
  barrel(x,z,[[neck+10,1.19],[neck+12.47,1],[neck+14.9,1.54],[neck+16.13,1.48]],'ceramic',8,2,.065);
  for(let i=0;i<4;i++){
   const a=i*tau/4+variant*.42,dx=Math.sin(a),dz=Math.cos(a);
   const axis=(r,y)=>[x+dx*r,neck+y,z+dz*r];
   rod(axis(2.71,-.72),axis(1.28,7.9),.34,.16,'white',5);
   rod(axis(.88,12.54),axis(2.08,15.23),.64,.95,'white',6);
   rod(axis(2.08,15.23),axis(.65,17.27),.98,.23,'chalk',5);
   put(cached('crystal',()=>new T.OctahedronGeometry(1)),axis(2.69,15.33),[.64,1.07,.64],['ruby','jade','amber','blue'][(variant+i)%4]);
   orb(...axis(1.42,9.32),.57,.84,.57,['jade','ruby','amber','amber'][(variant+i)%4]);
  }
  profile(x,z,[[top-2.76,1.26],[top-1.3,1.38],[top-.12,.32]],'amber',8);
 }
 // A hollow gallery links each pair of bell towers.
 function bridge(x,y,z,span){
  box(x,y,z,span,.73,2.6,'sand');
  box(x,y+2.65,z,span,.54,2.45,'honey');
  for(let i=-3;i<=3;i++)box(x+i*span/7,y+1.4,z,.29,2.5,2.12,'sand');
  for(const s of [-1,1])rod([x+s*span*.49,y-3,z],[x+s*span*.18,y,z],.70,.31,'sand',5);
 }
 function cross(x,y,z,k){
  rod([x,y-1.4*k,z],[x,y+1.55*k,z],.46*k,.34*k,'white',8);
  for(let i=0;i<4;i++){const a=tau*i/4;rod([x,y,z],[x+Math.cos(a)*1.18*k,y,z+Math.sin(a)*1.18*k],.31*k,.37*k,'white',8);}
 }
 // Faceted four-armed summit. The ends flare round blue glass apertures.
 function summit(x,y,z){
  const c=[x,y,z];
  for(const d of [[0,1,0],[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]){
   const l=d[1]<0?10.6:d[1]>0?6.55:6.65;
   const at=t=>c.map((v,i)=>v+t*l*d[i]);
   rod(c,at(.42),2.36,1.54,'white',8);
   rod(at(.42),at(.92),1.54,1.95,'white',8);
   rod(at(.92),at(1),1.95,1.7,'chalk',8);
   rod(at(1),at(1.01),1.17,1.13,'sky',8);
   rod(at(1.01),at(1.02),.64,.62,'white',8);
  }
 }
 function star(x,y,z){
  const phi=(1+Math.sqrt(5))/2;
  for(const a of [-1,1])for(const b of [-1,1])for(const d of [[0,a,b*phi],[a,b*phi,0],[a*phi,0,b]]){
   const vec=v(d).normalize().multiplyScalar(6.6);
   rod([x,y,z],[x+vec.x,y+vec.y,z+vec.z],2.28,.035,'white',5);
  }
  put(new T.DodecahedronGeometry(2.84),[x,y,z],[1,1,1],'sky');
 }

 function crown(x,y,z,type){
  const bird=type==='eagle',ox=type==='ox';
  orb(x,y+.75,z,1.23,1.64,1.21,'chalk');
  for(const s of [-1,1])for(let j=0;j<3;j++)
   rod([x+s*.58,y+1.2,z],[x+s*(2.61+.49*j),y+2.72+j*.97,z-.64],.71,.07,'white',6);
  orb(x,y+2.55,z+.63,ox?1:.75,bird?.72:.88,.83,'white');
  if(type==='lion')orb(x,y+2.43,z+.28,1.10,1.14,.9,'chalk');
  if(ox)for(const s of [-1,1])rod([x+s*.6,y+2.8,z+.6],[x+s*1.45,y+3.7,z+.55],.33,.045,'chalk');
  if(bird)rod([x,y+2.6,z+1.2],[x,y+2.25,z+1.99],.36,.03,'chalk');
  if(type==='angel')ring(x,y+3.65,z+.6,.72,.13,'brass');
 }
 // Twelve ribs on the crossing, a blue skirt under Mary's star and four
 // smaller sandstone lanterns around the central tower.
 function lantern(x,z,top,r,type){
  const main=type==='cross',mary=type==='star',n=main?16:mary?12:10;
  const bottom=main?65:mary?62:64,end=top-(main?21:mary?20:11);
  const R=t=>r*(1-.704*Math.pow(t,1.72));
  const Y=t=>bottom+(end-bottom)*t;
  barrel(x,z,[[21,r*1.16],[37,r*1.13],[bottom-15,r*1.07]],'blocks',8,n/2,.03);
  barrel(x,z,[[bottom-15,r*1.07],[bottom-8,r*1.05],[bottom,r]],'vitral',8,n/2,.045);
  profile(x,z,[[bottom-4,r*1.03],[bottom-2,r*1.13],[bottom-1,r*1.12],[bottom,r]],'chalk',n*2);
  // A pleated envelope with raised seams. Its bays widen and flatten near
  // the base and finish in a filigree collar below the crown.
  const rows=Array.from({length:13},(_,i)=>[Y(i/12),R(i/12),0]);
  barrel(x,z,rows,'lantern',8,n/2,.053);
  for(let i=0;i<n;i++){
   const a=i*tau/n;
   const at=(t,angle=a,rho=1.052)=>[x+rho*R(t)*Math.sin(angle),Y(t),z+rho*R(t)*Math.cos(angle)];
   for(let j=0;j<4;j++){
    const u=j/4,w=(j+1)/4;
    rod(at(u),at(w),r*(.036-.016*u),r*(.036-.016*w),mary?'white':'chalk',5);
   }
   // An ornamental gable springs from each pair of ribs.
   const apex=at(.145,a+Math.PI/n,1);
   for(const s of [a,a+tau/n])rod(at(0,s),apex,.37,.16,'white',5);
  }
  const tip=R(1);
  profile(x,z,[[end-.9,tip],[end,tip*1.24],[end+1.3,tip*1.34],[end+2.4,tip*.92]],'white',16);
  if(main){
   barrel(x,z,[[end+1.4,3.52],[end+2.8,4.02],[end+4.25,3.44],[end+6.2,2.26]],'ceramic',8,4);
   summit(x,top-6.6,z);
  }else if(mary){
   profile(x,z,[[end+1,tip*1.28],[end+2.33,tip*1.29],[end+4.5,1.37],[end+13,.56]],'sky',16);
   for(let j=0;j<12;j++){const a=j*tau/12;rod([x+2.93*Math.sin(a),end+2.1,z+2.93*Math.cos(a)],[x,end+13,z],.35,.06,'white',5);}
   star(x,top-4,z);
  }else{
   put(new T.IcosahedronGeometry(1,0),[x,end+3.4,z],[2.05,1.92,2.05],'white');
   crown(x,end+5.19,z,type);
  }
 }
 function windowBay(x,y,z,w,h){
  face(x,y,z,w,h,'vitral');
  // Deep reveals, a projecting sill, split mullions and a hood moulding.
  box(x,y,z+.12,w+.28,.53,.77,'trim');
  for(const s of [-1,1]){
   const edge=x+s*w*.47;
   rod([edge,y,z+.06],[edge,y+h*.62,z+.06],.37,.25,'honey',6);
   rod([edge,y+h*.62,z+.06],[x+s*w*.32,y+h*.87,z+.14],.27,.21,'chalk',6);
   rod([x+s*w*.32,y+h*.87,z+.14],[x,y+h,z+.24],.21,.27,'chalk',6);
   rod([x+s*w*.14,y,z+.16],[x+s*w*.14,y+h*.55,z+.16],.12,.09,'trim',5);
  }
 }
 function fruit(x,y,z,k){
  rod([x,y,z],[x,y+2.6,z],.88,.42,'chalk',7);
  for(let i=0;i<5;i++){const a=i*2.4;orb(x+.49*Math.cos(a),y+2.46+.32*i,z+.49*Math.sin(a),.61,.75,.61,['amber','ruby','jade'][k%3]);}
 }
 function spire(x,y,z,h,k){
  profile(x,z,[[y,1.14],[y+h*.24,1.41],[y+h*.41,.93],[y+h*.92,.41],[y+h,.68]],'honey',7);
  fruit(x,y+h,z,k);
 }
 // The repeated nave sections carry a high ridge, clerestory, lower aisle
 // and projecting side chapels. Openings line up across all three levels.
 box(2,18,0,72,36,21,'sand');
 for(const s of [-1,1]){
  box(1,10,s*14,70,20,8.5,'ochre');
  for(let j=0;j<4;j++){
   const x=12.1+j*6.52;
   local(x,s*18.28,s>0?0:Math.PI,()=>{
    face(0,.25,0,6.6,20,'blocks');
    windowBay(0,2.1,.14,5.18,16.37);
    for(const d of [-1,1]){
     rod([d*3.23,.12,.83],[d*3.23,20.1,.09],.67,.46,'sand',6);
     rod([d*3.22,20,0],[0,18,.2],.44,.24,'trim',6);
    }
    rod([3.23,20,0],[3.23,35,-7.8],.55,.41,'chalk',6);
    panel([[-3.25,19.6],[0,24.8],[3.25,19.6]],-.63,.93,'honey');
    spire(3.21,19.4,.04,6,j);
    spire(0,23.6,-.15,3.4,3-j);
    face(0,19.5,-7.73,6.65,17,'blocks');
    windowBay(0,21.23,-7.6,5.93,14.69);
    spire(3.25,35,-7.81,9.1,j+1);
    for(const d of [-1,1]){
     rod([3.25,44.2,-7.86],[3.25+d*3.15,36.2,-7.71],.21,.39,'white',5);
     rod([3.25,27.16,.18],[3.25+d*3.19,20.3,.17],.15,.34,'trim',5);
    }
    rod([3.25,21,-7.59],[3.25,37,-7.81],.44,.36,'honey',6);
    for(const d of [-1,1])rod([d*3.25,36,-7.81],[0,41.7,-8.16],.34,.19,'chalk',5);
    fruit(0,41,-8.16,j);
   });
   local(x,0,Math.PI/2,()=>{
    panel([[s*18.32,20],[s*10.37,28.2],[s*10.37,20]],-3.26,6.52,'gray');
   });
  }
 }
 for(let i=0;i<11;i++){
  const x=-32.9+i*6.46;
  local(x,0,Math.PI/2,()=>panel([[-10.55,35.95],[0,44.3],[10.55,35.95]],-3.23,6.46,'gray'));
  if(i<7)continue;
  for(const s of [-1,1])rod([x,44.5,0],[x,36.3,s*10.55],.52,.39,'trim');
  spire(x,43.5,0,5,i%3);
 }
 // Seven radial chapels around the apse and their upper arcade.
 profile(-29,0,[[0,16.5],[21,16.5],[27,13.6],[38,12.5],[45,7.8]],'sand',32);
 for(let i=0;i<7;i++){
  const a=-Math.PI/2+(i-3)*Math.PI/7;
  local(-29,0,a,()=>{
   profile(0,15,[[0,4.05],[18,4.05],[20,3.87],[23,2.7],[31,.48]],'honey',10);
   windowBay(0,2,19.1,4.53,15.1);
   for(const d of [-1,1]){
    rod([d*2.41,.1,18.5],[d*2.29,19.4,18.4],.57,.38,'trim',6);
    rod([d*2.29,19.4,18.4],[0,30.2,15],.45,.22,'chalk',6);
   }
   spire(0,30,15,3.5,i);
   windowBay(0,24.5,13.76,5.6,13.48);
   spire(2.92,37.1,12.52,6.46,i+1);
  });
 }

 // An arcaded cloister follows the footprint around the nave and sacristies.
 function cloister(x,z,angle,bays,width){
  local(x,z,angle,()=>{
   const span=width/bays;
   box(0,3.2,-1.57,width,6.4,3.1,'sand');
   box(0,.67,.04,width,1.34,.34,'honey');
   box(0,6.33,0,width,.47,.62,'trim');
   for(let j=0;j<bays;j++){
    const u=span*(j+.5-bays/2),w=span/2;
    panel([[u-w,6.4],[u,11.42],[u+w,6.4]],-3.14,3.38,'sand');
    face(u,1.31,.07,span-.51,4.76,'blocks');
    for(const s of [-1,1]){
     rod([u+s*w,6.43,.36],[u,11.48,.36],.26,.19,'trim',5);
     box(u+s*w*.38,4.25,.23,w*.6,2.65,.2,'glass');
     for(let k=0;k<3;k++)box(u+s*w*.38+(k-1)*.44,4.25,.35,.069,2.67,.09,'honey');
    }
    for(let row=0;row<3;row++)for(let m=0;m<=row;m++){
     const xx=u+(m-row/2)*1.04,yy=9.42-row*1.02;
     panel([[xx-.44,yy-.42],[xx,yy+.46],[xx+.44,yy-.42]],.25,.09,'shade');
    }
    rod([u-w,.3,.17],[u-w,6.76,.22],.31,.22,'chalk',6);
    rod([u,11.2,.33],[u,12.54,.33],.345,.08,'honey',6);
   }
  });
 }
 for(const d of [-1,1]){
  cloister(20.3,d*25.4,d>0?0:Math.PI,4,24.8);
  cloister(-36.3,d*25.4,d>0?0:Math.PI,2,11.9);
  cloister(-43.8,d*14.9,-Math.PI/2,3,18.4);
  // Rounded, faceted sacristy domes, punctured by triangular glass cells.
  const x=-35.32,z=d*18.63;
  barrel(x,z,[[0,7.91],[10,7.91],[14,7.38]],'blocks',8,4);
  barrel(x,z,[[13,7.62],[21,6.96],[28,5.62],[34,3.55],[38,.84]],'lantern',8,6,.054);
  for(let j=0;j<12;j++){
   const a=j*tau/12,at=(r,y)=>[x+Math.sin(a)*r,y,z+Math.cos(a)*r];
   rod(at(8.08,12.88),at(6.02,28),.36,.25,'chalk',5);
   rod(at(6.02,28),at(.85,38),.25,.12,'chalk',5);
  }
  fruit(x,37.76,z,0);
 }

 // A sculpted group uses a deep niche, separate drapery and a head in silhouette.
 function figure(x,y,z,s,angular=false){
  rod([x,y,z],[x+.08*s,y+1.4*s,z],.44*s,.26*s,angular?'gray':'carving',angular?5:9);
  orb(x+.08*s,y+1.64*s,z,.28*s,.35*s,.28*s,'marble');
  for(const d of [-1,1]){
   const elbow=[x+d*.42*s,y+(.95+d*.12)*s,z+.20*s];
   rod([x+d*.18*s,y+1.3*s,z],elbow,.19*s,.14*s,'marble',5);
   rod(elbow,[x+d*.08*s,y+(1.04+.27*Math.sin(x*d))*s,z+.35*s],.14*s,.085*s,'marble',5);
  }
  if(!angular)for(let j=-1;j<=1;j++)rod([x+j*.27*s,y+.08*s,z+.23*s],[x+.05*s+j*.15*s,y+1.1*s,z+.24*s],.09*s,.056*s,'honey',6);
 }
 function flower(x,y,z,r){
  for(let j=0;j<5;j++){const a=j*tau/5;orb(x+Math.sin(a)*r*.51,y+Math.cos(a)*r*.51,z,r*.29,r*.48,r*.27,'honey',[0,0,-a]);}
  orb(x,y,z+.12*r,r*.27,r*.27,r*.27,'ochre');
 }
 function nativity(){
  box(0,14,-2,39,28,6,'ochre');
  for(const side of [-1,0,1]){
   const x=side*12.2,h=side?39:53,w=side?11.5:14.3;
   panel([[x-w*.64,0],[x-w*.63,h*.53],[x-w*.43,h*.69],[x,h],[x+w*.43,h*.69],[x+w*.63,h*.53],[x+w*.64,0]],.8,2,'ochre');
   arch(x,0,3.39,w*.82,h*.414,.75,'honey','dark');
   // Follow the entire arch with an embossed, curved stone backing.
   patch('blocks',10,14,(i,j)=>{
    const u=i/5-1,t=j/14,reach=w*.585*(1-t*t*.94);
    return [x+u*reach,h*t,2.92+.68*t*(1-u*u)+.16*Math.sin(i*2.81+j*.9)];
   },(i,j)=>[i/10,1-j/14]);
   // Lobed masses of stone, cascading voussoirs and suspended finials
   // frame the grottoes. Keep the innermost recesses in shadow.
   for(const sign of [-1,1]){
    for(let layer=0;layer<3;layer++){
     const edge=t=>[x+sign*w*(.47+layer*.062)*(1-Math.pow(t,2.02)),
      h*(.13+t*(.85-layer*.042)),3.57+.56*layer+1.28*Math.sin(t*Math.PI)];
     for(let i=0;i<18;i++){
      const a=edge(i/18),b=edge((i+1)/18);
      const size=.54+.19*Math.cos(i*5.78+layer*4);
      rod(a,b,size,size*.88,layer===0?'ochre':'sand',5);
      if(i<3)continue;
      const [xx,yy,zz]=b;
      const skew=Math.sin(i*2.64+layer);
      const drop=1.68+skew*.69+layer*.41;
      rod([xx,yy+.37,zz],[xx-.39*sign,yy-drop,zz+.46],size+.15,.041,'carving',5);
      rod([xx,yy,zz],[xx+sign*(.74+.56*skew),yy+1.2,zz+.33],size,.09,'honey',5);
     }
    }
    // Twisting supports split into smaller branches under the canopy.
    const foot=x+sign*w*.505;
    for(let i=0;i<3;i++){
     const sx=foot+sign*(i-1)*.62;
     rod([sx,1.2,5.36],[sx-sign*.32,h*.315,5.42],.53,.38,'sand',7);
     rod([sx-sign*.32,h*.315,5.42],[x+sign*w*(.21+i*.086),h*.491,5.97],.46,.22,'honey',6);
    }
    for(let i=0;i<7;i++){
     const yy=h*(.286+i*.065),xx=x+sign*w*(.434-.038*i);
     rod([xx,yy-.27,4.21],[xx,yy+.72,6.42],.95,.69,'honey',5);
     figure(xx,yy+.53,6.1,.9+.25*Math.sin(i));
    }
   }
   for(let j=-5;j<=5;j++){
    const u=j/5,xx=x+w*.35*u,yy=h*(.386-.064*u*u);
    rod([xx,yy,4.16],[xx,yy-.46,6.61],.64,.46,'carving',5);
    rod([xx,yy-.4,6.59],[xx,yy-1.84-.76*Math.cos(j*3.7),6.66],.51,.034,'honey',5);
   }

   // Map the bronze tracery to a vault with a curved, receding crown.
   const doorH=h*.208;
   patch('portal',8,10,(i,j)=>{
    const u=i/4-1,t=j/10,reach=w*.382*(1-.88*Math.pow(Math.max(0,t-.54)/.46,2));
    return [x+u*reach,h*.406*t,3.83+.28*u*u];
   },(i,j)=>[i/8,1-j/10]);
   rod([x,0,4.28],[x,doorH+.93,4.28],.44,.31,'honey');
   for(const s of [-1,1]){
    // Paired spiral colonnettes at each jamb, under figural capitals.
    const bx=x+s*w*.46;
    for(let j=0;j<3;j++)for(let k=0;k<12;k++){
     const p=t=>[bx+.35*Math.cos(j*tau/3+t*4.8),.35+t*h*.30,4.13+.35*Math.sin(j*tau/3+t*4.8)];
     rod(p(k/12),p((k+1)/12),.25,.24,'sand',7);
    }
    for(let k=0;k<4;k++){const yy=h*(.24+k*.062);flower(bx+s*.24,yy,4.35,.51);figure(bx+s*.54,yy+.40,4.13,.64);}
   }
   for(const sign of [-1,1]){
    for(let k=0;k<3;k++){
     let prev;
     for(let j=0;j<=20;j++){const t=j/20,xx=x+sign*(w*.55+k*.46)*(1-Math.pow(t,1.55)),yy=.5+(h-1-k*1.23)*t,zz=3.45+k*.38+Math.sin(t*Math.PI)*1.2;
      if(prev)rod(prev,[xx,yy,zz],.55-.19*t,.56-.22*t,k===1?'honey':'sand',7);
      if(j>3&&j%2===k%2){
       const reach=.6+.46*Math.sin(j*2+k);rod([xx,yy,zz],[xx+sign*reach,yy+1.32,zz+.78],.62,.05,'carving',6);
      }
      if(j>3&&k===1){flower(xx+sign*.34,yy,zz+.5,.72+(j%3)*.20);}
      prev=[xx,yy,zz];
     }
    }
   }
   // Deep corbels, figures and a star in relief over each entrance.
   for(let j=-2;j<=2;j++){
    const xx=x+j*w*.131,yy=doorH+.65-.055*j*j;
    rod([xx,yy-1.38,3.76],[xx,yy,5.41],.43,.88,'carving',7);
    figure(xx,yy,5.02,(side?1.21:1.5)*(j===0?1.14:.88));
   }
   for(let k=0;k<8;k++){
    const a=tau*k/8,r=k%2?1.36:2.03;
    rod([x,h*.344,5.24],[x+Math.cos(a)*r,h*.344+Math.sin(a)*r,5.24],.49,.05,'amber',5);
   }
   for(let j=0;j<3;j++){
    const yy=h*(.448+j*.132),sc=1.59-j*.18;
    box(x,yy-.31,4.77,w*(.55-j*.083),.73,3.3,'honey');
    arch(x,yy-.1,3.74,w*(.59-j*.089),5.1-j*.6,.45,'honey','shade');
    for(let f=-1;f<=1;f++)figure(x+f*sc*.77,yy,5.66,sc*(f===0?1.26:1.06));
   }
   // Small baldachins shade the three groups; each has a ribbed stone hood.
   for(let j=0;j<3;j++){
    const yy=h*(.448+j*.132)+2.95-j*.22,ww=w*(.24-j*.029);
    for(let k=-2;k<=2;k++){
     const u=k/2;rod([x+ww*u,yy,3.84+.56*(1-u*u)],[x,yy+1.6-j*.22,3.28],.26,.13,'honey',6);
    }
   }
  }
  for(const s of [-1,1])for(let k=0;k<4;k++){const yy=2+k*3.15;figure(s*(7.4+.32*Math.sin(k)),yy,4.15,1.3);}
  profile(0,3.6,[[50,1.45],[52.3,1.85],[54.4,1.48],[55,.55]],'honey',16);
  for(let k=0;k<12;k++){
   const t=k/12,yy=52+15*t,rr=2.08*(1-.55*t)+.68*Math.sin(Math.PI*t);
   for(let j=0;j<8;j++){
    const a=j*tau/8+k*.52,dx=Math.cos(a),dz=Math.sin(a);
    rod([rr*.72*dx,yy,4.9+rr*.72*dz],[rr*1.1*dx,yy+2.91+.71*Math.sin(a*3),4.9+rr*1.1*dz],.59,.052,k%2?'leaf':'juniper',5);
   }
   rod([0,yy,4.9],[0,yy+4.4,4.9],rr,.24,'leaf',10);
   for(let j=0;j<3;j++){
    const a=k*2.4+j*tau/3;
    const dove=[rr*1.14*Math.cos(a),yy+.77,4.9+rr*1.14*Math.sin(a)];
    for(const s of [-1,1])rod(dove,[dove[0]+s*.65,dove[1]+.65,dove[2]-.24],.27,.06,'white',5);
   }
  }
  cross(0,69.1,4.9,1.2);
 }
 function passion(){
  box(0,16,-2.4,40,32,5.5,'sand');
  for(const x of [-12,0,12]){arch(x,0,.45,8.2,14.6,.35,'gray','dark');for(let j=-1;j<=1;j++)figure(x+j*1.50,15.25,.95,1.39,true);}
  face(0,0,.39,40,32,'blocks');
  for(const d of [-1,1]){
   windowBay(d*12.44,16.5,.71,7.3,12.36);
   for(let j=0;j<3;j++)figure(d*(5.8+2.62*j),15.7,2.12,1.72,true);
   rod([0,36,2.23],[d*20,20.3,2.23],1.21,.71,'white',7);
   rod([0,43,2.39],[d*20,27.3,2.39],.71,.59,'white',7);
   for(let j=0;j<11;j++){
    const xx=d*(j+.48)*1.8,yy=36-Math.abs(xx)*.785;
    rod([xx,yy,2.2],[xx,yy+7,2.42],.72,.39,'chalk',6);
   }
  }
  profile(0,2.58,[[41.4,.79],[44.5,.98],[45,.37]],'white',8);
  cross(0,46.65,2.58,1.63);
  const peak=36;
  for(let k=0;k<6;k++){const x=(k-2.5)*6.8,xt=x*.65,h=peak-Math.abs(xt)*.785;
   rod([x,.3,7.9],[xt,h,2.0],1.39,.57,'chalk',9);}
  rod([0,16,2],[0,24,2],.28,.25,'dark');rod([-2.2,22,2],[2.2,22,2],.24,.24,'dark');figure(0,19.3,2.32,1.34,true);
 }
 function glory(){
  box(0,16,-2,43,32,5,'sand');
  for(let i=-3;i<=3;i++){
   const x=i*5.91,h=17.6-Math.abs(i)*1.76;
   face(x,0,.6,5.94,33,'blocks');
   arch(x,0,.73,5.3,h,.46,'chalk','dark');
   windowBay(x,h+1.2,.81,5.35,13.1);
   rod([x-2.82,1,5.35],[x-2.86,h+1,1.33],.89,.46,'honey');
   for(const s of [-1,1])rod([x-2.82,h*.66,2.9],[x-2.82+s*2.82,h,1.14],.37,.21,'chalk',6);
   spire(x,31.25,0,9.5-Math.abs(i)*1.5,i+3);
  }
  for(let j=0;j<7;j++)box(0,.22+j*.41,6.8-j*.67,39-j*.48,.47,4.5,'pave');
 }
 // Facades are set forward of their belfries. The centre pair stands a
 // little further back, with arcaded bridges above the sculpted portals.
 for(let j=0;j<5;j++)box(-9,.22+j*.37,36.2-j*.94,44-j,.42,4.83,'pave');
 for(const [cx,cz,rotation,style] of [[-9,27.5,0,'nativity'],[-9,-27.5,Math.PI,'passion'],[40,0,Math.PI/2,'glory']]){
  local(cx,cz,rotation,()=>{
   const glorySide=style==='glory',nat=style==='nativity',top=glorySide?108:nat?99:103;
   const stone=nat?'ochre':'sand';
   const stretch=glorySide?1.06:1;
   [-16.05,-5.39,5.39,16.05].forEach((x,i)=>{
    const inner=i===1||i===2;
    apostle(x*stretch,inner?-4.54:-3.74,top+(inner?8:0),i+(nat?0:1),stone);
   });
   for(const d of [-1,1]){
    bridge(d*10.7*stretch,top*.668,-4.1,6.32);
    bridge(d*10.7*stretch,top*.786,-4.1,6.9);
   }
   bridge(0,top*.581,-4.54,6.25);
   if(nat)nativity();else if(style==='passion')passion();else glory();
  });
 }
 // The apse lantern and four evangelists surround the taller crossing.
 profile(-9,0,[[28,15],[43,15],[49,13.6],[63,10.9]],'honey',24);
 lantern(-9,0,172.5,11.8,'cross');
 lantern(-31,0,137,8.49,'star');
 for(const [i,[dx,dz]] of [[-11,10.85],[11,10.85],[11,-10.85],[-11,-10.85]].entries())
  lantern(-9+dx,dz,131.5,5.82,['angel','lion','ox','eagle'][i]);

 for(const [name,data] of pieces){
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(data.pos,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(data.norm,3));geometry.setIndex(data.idx);
  if(data.uv)geometry.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2));
  if(!['base','brass','court'].includes(name))geometry.scale(1.14,1,1.14);
  const metal=name==='brass',glaze=['ceramic','sky','vitral','jade','white','ruby','amber','blue','glass'].includes(name);
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({name,color:colors[name],roughness:metal?.37:glaze?.43:.87,metalness:metal?.55:glaze?.10:0}));
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
 }
 return group;
}

// Simplify joined positions so the sides and caps of small carvings can share an
// edge. Recover their original corner normals to keep the stonework's hard edges.
function atlasGeometry(mesh){
 const source=mesh.geometry;
 if(source.attributes.uv||mesh.name==='base'||mesh.name==='brass')return source.toNonIndexed();
 const surface=source.clone();
 surface.deleteAttribute('normal');
 const joined=mergeVertices(surface,1e-5);
 const indices=Uint32Array.from(joined.index.array),positions=joined.attributes.position;
 const tolerance=(mesh.name==='marble'?.09:['trim','carving'].includes(mesh.name)?.127:.235)/MeshoptSimplifier.getScale(positions.array,3);
 const [reduced]=MeshoptSimplifier.simplify(indices,positions.array,3,3*Math.floor(indices.length*(mesh.name==='marble'?.22:.144)/3),tolerance);
 const originalFaces=new Float32Array(indices.length);
 const corners=Array.from({length:positions.count},()=>[]);
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 function faceNormal(triangles,i){
  a.fromBufferAttribute(positions,triangles[i]);
  b.fromBufferAttribute(positions,triangles[i+1]).sub(a);
  c.fromBufferAttribute(positions,triangles[i+2]).sub(a);
  return b.cross(c).normalize();
 }
 for(let i=0;i<indices.length;i+=3){
  const n=faceNormal(indices,i);
  if(!n.lengthSq())continue;
  n.toArray(originalFaces,i);
  for(let k=i;k<i+3;k++)corners[indices[k]].push(k);
 }
 const points=[],normals=[],originalNormal=new T.Vector3(),incident=new T.Vector3();
 for(let i=0;i<reduced.length;i+=3){
  const n=faceNormal(reduced,i);
  if(!n.lengthSq())continue;
  for(let k=i;k<i+3;k++){
   const vertex=reduced[k];let best=-Infinity;
   originalNormal.copy(n);
   for(const corner of corners[vertex]){
    const score=incident.fromArray(originalFaces,corner-corner%3).dot(n);
    if(score<=best)continue;
    best=score;originalNormal.fromBufferAttribute(source.attributes.normal,source.index.getX(corner));
   }
   const p=a.fromBufferAttribute(positions,vertex);
   points.push(p.x,p.y,p.z);normals.push(originalNormal.x,originalNormal.y,originalNormal.z);
  }
 }
 const out=new T.BufferGeometry();
 out.setAttribute('position',new T.Float32BufferAttribute(points,3));
 out.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 return out;
}

export async function createSagradaCollectible({palette,getParts,masks}){
 await MeshoptSimplifier.ready;
 const patterns=await makeInlays();
 for(const [name,png] of patterns)masks.set('sagrada-'+name,png);
 return {spain:{bake:true,view:{yaw:-.44,pitch:.25},title:'Sagrada Família',build(){
  for(const mesh of buildBasilica().children){
   const key='sagrada-'+mesh.name, material=mesh.material;
   palette[key]={color:'#'+material.color.getHexString(),metal:material.metalness,rough:material.roughness,pattern:mesh.name==='vitral'?4:material.roughness<.5?5:3};
   const geometry=atlasGeometry(mesh);
   getParts()[key]={p:Array.from(geometry.attributes.position.array),n:Array.from(geometry.attributes.normal.array),...(geometry.attributes.uv?{uv:Array.from(geometry.attributes.uv.array)}:{})};
  }
 }}};
}
