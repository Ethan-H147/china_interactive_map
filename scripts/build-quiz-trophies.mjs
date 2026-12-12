import fs from 'node:fs';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {indexSurface,shadeMiniature} from './collectible-shading.mjs';
import {quizTrophies} from '../dist/quiz-trophies-core.mjs';
import {reservedCollectibles} from '../dist/dev-collectibles-core.mjs';
import {createLibertyCollectible} from './collectible-liberty-design.mjs';
import {createChristCollectible} from './collectible-christ-design.mjs';
import {createMoaiCollectible} from './collectible-moai-design.mjs';
import {createSagradaCollectible} from './collectible-sagrada-design.mjs';
import {createGreatWallCollectible} from './collectible-great-wall-design.mjs';
import {createPalaceCollectible} from './collectible-palace-design.mjs';
import {createSaintBasilCollectible} from './collectible-saint-basil-design.mjs';
import {createAdditionalCollectibles} from './collectible-designs.mjs';
import {createArgentinaCollectible} from './collectible-argentina-design.mjs';
import {createUkSpainCollectibles} from './collectible-uk-spain-designs.mjs';
import {createItalyCollectible} from './collectible-italy-design.mjs';
const out=new URL('../dist/data/trophies/',import.meta.url);fs.mkdirSync(out,{recursive:true});fs.mkdirSync(new URL('reserved/',out),{recursive:true});
const palette={stone:{color:'#263c3a',metal:.15,rough:.5},gold:{color:'#bd9251',metal:.86,rough:.25},darkGold:{color:'#755333',metal:.8,rough:.4},jade:{color:'#398b76',metal:.14,rough:.22,pattern:1},red:{color:'#ba3929',metal:.05,rough:.35},black:{color:'#242323',metal:.35,rough:.35},wood:{color:'#613d2e',metal:0,rough:.7,pattern:2},ivory:{color:'#f0d9a7',metal:0,rough:.45}};
palette.cradle=palette.gold;palette.bellShell=palette.gold;palette.bellBand=palette.darkGold;
let parts;
const source=fs.readFileSync(new URL('trophy-sources/eiffel.glb',import.meta.url)),sourceJson=JSON.parse(source.toString('utf8',20,20+source.readUInt32LE(12))),sourceOffset=20+source.readUInt32LE(12)+8;
const provenance=JSON.parse(fs.readFileSync(new URL('trophy-sources/eiffel.json',import.meta.url),'utf8'));if(createHash('sha256').update(source).digest('hex')!==provenance.sha256)throw Error('Source model checksum differs from its recorded provenance');
const masks=new Map();
for(const [i,material]of sourceJson.materials.entries()){
 if(!material.pbrMetallicRoughness?.baseColorTexture)continue;
 const imageIndex=sourceJson.textures[material.pbrMetallicRoughness.baseColorTexture.index].source,image=sourceJson.images[imageIndex],view=sourceJson.bufferViews[image.bufferView],bytes=source.subarray(sourceOffset+(view.byteOffset||0),sourceOffset+(view.byteOffset||0)+view.byteLength);
 if(!(await sharp(bytes).metadata()).hasAlpha)continue;
 const {data:mask,info}=await sharp(bytes).ensureAlpha().extractChannel('alpha').resize({width:1024,height:1024,fit:'inside',withoutEnlargement:true}).raw().toBuffer({resolveWithObject:true});const alpha=await sharp({create:{width:info.width,height:info.height,channels:3,background:'#ffffff'}}).joinChannel(mask,{raw:{width:info.width,height:info.height,channels:1}}).png().toBuffer();
 // Retain cutout transparency while assigning the collection brass material.
 masks.set('eiffel-'+i,alpha);palette['eiffel-'+i]=palette.gold;
}
function sourceAttribute(index){const a=sourceJson.accessors[index],view=sourceJson.bufferViews[a.bufferView],offset=sourceOffset+(view.byteOffset||0)+(a.byteOffset||0);return a.componentType===5126?new Float32Array(source.buffer,source.byteOffset+offset,a.count*(a.type==='VEC3'?3:2)):a.componentType===5123?new Uint16Array(source.buffer,source.byteOffset+offset,a.count):new Uint32Array(source.buffer,source.byteOffset+offset,a.count);}
function importedTower(){const factor=2.9/299.9997103417973;for(const mesh of sourceJson.meshes)for(const primitive of mesh.primitives){const positions=sourceAttribute(primitive.attributes.POSITION),uv=sourceAttribute(primitive.attributes.TEXCOORD_0),indices=sourceAttribute(primitive.indices),material=masks.has('eiffel-'+primitive.material)?'eiffel-'+primitive.material:'gold';for(let i=0;i<indices.length;i+=3){const ids=[indices[i],indices[i+1],indices[i+2]],vertices=ids.map(id=>[positions[id*3]*factor,(positions[id*3+1]+1)*factor-.9925,positions[id*3+2]*factor]),before=parts[material]?.p.length||0;tri(...vertices,material);if(masks.has(material)&&parts[material]?.p.length>before){parts[material].uv??=[];for(const id of ids)parts[material].uv.push(uv[id*2],uv[id*2+1]);}}}}

const vadd=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const d=Math.hypot(...a)||1;return a.map(x=>x/d);},scale=(a,s)=>a.map(x=>x*s);
function tri(a,b,c,mat){const face=cross(sub(b,a),sub(c,a));if(Math.hypot(...face)<1e-10)return;const p=parts[mat]??={p:[],n:[]},n=norm(face);p.p.push(...a,...b,...c);p.n.push(...n,...n,...n);}
function quad(a,b,c,d,mat){tri(a,b,c,mat);tri(a,c,d,mat);}
function beam(a,b,w,d=w,mat='gold'){
 const y=norm(sub(b,a)),x=norm(cross(y,Math.abs(y[2])<.9?[0,0,1]:[0,1,0])),z=norm(cross(x,y));const corner=(p,s,t)=>vadd(p,vadd(scale(x,s*w/2),scale(z,t*d/2))),q=[corner(a,-1,-1),corner(a,1,-1),corner(a,1,1),corner(a,-1,1),corner(b,-1,-1),corner(b,1,-1),corner(b,1,1),corner(b,-1,1)];for(const [i,j,k,l]of [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])quad(q[i],q[j],q[k],q[l],mat);
}
function box(x,y,z,w,h,d,mat){beam([x,y-h/2,z],[x,y+h/2,z],w,d,mat);}
function lathe(profile,mat='gold',segments=64,transform=p=>p){for(let i=0;i<segments;i++){const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;for(let j=0;j<profile.length-1;j++){const [r,y]=profile[j],[s,t]=profile[j+1];quad(transform([r*Math.cos(a),y,r*Math.sin(a)]),transform([r*Math.cos(b),y,r*Math.sin(b)]),transform([s*Math.cos(b),t,s*Math.sin(b)]),transform([s*Math.cos(a),t,s*Math.sin(a)]),typeof mat==='function'?mat(profile[j],profile[j+1]):mat);}}}
function cylinder(x,y,z,r,h,mat='gold',r2=r,segments=48){lathe([[0,-h/2],[r,-h/2],[r2,h/2],[0,h/2]],mat,segments,p=>[p[0]+x,p[1]+y,p[2]+z]);}
function torus(center,r,t,mat='gold',vertical=false,segments=72){const profile=[];for(let j=0;j<=12;j++){const a=j/12*Math.PI*2;profile.push([r+t*Math.cos(a),t*Math.sin(a)]);}lathe(profile,mat,segments,p=>[p[0]+center[0],(vertical?p[2]:p[1])+center[1],(vertical?p[1]:p[2])+center[2]]);}
// Wrap the plaque around the pedestal wall so its center and corners have the same clearance.
function basePlaque(radius){
 const halfAngle=.52/(2*radius),front=radius+.008,back=radius-.006,bottom=-1.195,top=-1.105,steps=20;
 const point=(r,y,angle)=>[r*Math.sin(angle),y,r*Math.cos(angle)];
 for(let i=0;i<steps;i++){
  const a=-halfAngle+2*halfAngle*i/steps,b=-halfAngle+2*halfAngle*(i+1)/steps;
  const p=point(front,bottom,a),q=point(front,bottom,b),r=point(front,top,b),t=point(front,top,a),u=point(back,bottom,a),v=point(back,bottom,b),w=point(back,top,b),x=point(back,top,a);
  quad(p,q,r,t,'gold');quad(v,u,x,w,'gold');quad(t,r,w,x,'gold');quad(u,v,q,p,'gold');if(i===0)quad(u,p,t,x,'gold');if(i===steps-1)quad(q,v,w,r,'gold');
 }
}
const plinthSegments=512;
function plinth(radius=1.03,{segments=plinthSegments,trim=.97}={}){lathe([[0,-1.25],[radius*.88,-1.25],[radius,-1.2],[radius,-1.07],[radius*.94,-1.02],[0,-1.02]],'stone',segments);torus([0,-1.08,0],radius*trim,.018,'gold',false,segments);cylinder(0,-1.005,0,radius*.91,.025,'stone',radius*.91,segments);basePlaque(radius);}
function ribbon(points,height,depth,mat){for(let i=0;i<points.length-1;i++){const [x,y]=points[i],[u,v]=points[i+1],a=[x,y,-depth/2],b=[u,v,-depth/2],c=[u,v+height,-depth/2],d=[x,y+height,-depth/2],e=[x,y,depth/2],f=[u,v,depth/2],g=[u,v+height,depth/2],h=[x,y+height,depth/2];quad(a,b,c,d,mat);quad(f,e,h,g,mat);quad(d,c,g,h,mat);quad(e,f,b,a,mat);if(i===0)quad(e,a,d,h,mat);if(i===points.length-2)quad(b,f,g,c,mat);}}
function cradle(){
 for(const sign of [-1,1]){const angle=sign*.52,half=.10,inner=.984,outer=1.015,depth=.10;for(let i=0;i<20;i++){const a=angle-half+i/20*half*2,b=angle-half+(i+1)/20*half*2,point=(r,t,z)=>[r*Math.sin(t),.22-r*Math.cos(t),z];const p=point(inner,a,-depth),q=point(inner,b,-depth),r=point(inner,b,depth),t=point(inner,a,depth),u=point(outer,a,-depth),v=point(outer,b,-depth),w=point(outer,b,depth),x=point(outer,a,depth);quad(p,q,r,t,'cradle');quad(v,u,x,w,'cradle');quad(t,r,w,x,'cradle');quad(u,v,q,p,'cradle');if(i===0)quad(u,p,t,x,'cradle');if(i===19)quad(q,v,w,r,'cradle');}beam([sign*.50,-.9925,0],[sign*.50,-.664,0],.045,.10,'cradle');}
}
const api={tri,quad,plinth,box,beam,cylinder,torus,lathe,palette,masks,getParts:()=>parts};
const extra={...await createAdditionalCollectibles(api),...await createArgentinaCollectible(api),...await createUkSpainCollectibles(api),...await createItalyCollectible(api)};
const originalDefinitions={
 china:{title:'Jade disc',build(){plinth();lathe([[.3,-.075],[.9,-.075],[.98,-.04],[.98,.04],[.9,.075],[.3,.075],[.275,.04],[.275,-.04],[.3,-.075]],'jade',112,p=>[p[0],p[2]+.22,p[1]]);for(const z of [-.086,.086]){torus([0,.22,z],.84,.009,'gold',true);torus([0,.22,z],.345,.008,'gold',true);}for(let i=0;i<12;i++){const a=i/12*Math.PI*2;beam([.865*Math.cos(a),.22+.865*Math.sin(a),.080],[.89*Math.cos(a),.22+.89*Math.sin(a),.080],.012,.004,'gold');}cradle();}},
 japan:{title:'Vermilion torii',build(){plinth(1.1);for(const sign of [-1,1]){beam([sign*.7,-.9925,0],[sign*.62,.82,0],.15,.16,'red');cylinder(sign*.7,-.9025,0,.13,.18,'black');const x=sign*(.7-.08*(.3125/1.8125));for(const side of [-1,1]){box(x+side*.0875,-.68,0,.019,.04,.204,'gold');box(x,-.68,side*.0925,.156,.04,.019,'gold');}}box(0,.42,0,1.85,.13,.19,'red');box(0,.65,0,.1,.4,.16,'red');const points=Array.from({length:25},(_,i)=>{const x=-1.16+i/24*2.32;return[x,.89+.13*Math.pow(Math.abs(x)/1.16,3)];});ribbon(points,.12,.27,'black');ribbon(points.map(([x,y])=>[x*.96,y-.1]),.105,.23,'red');box(0,.48,.11,.2,.24,.028,'gold');box(0,.48,.130,.12,.16,.012,'black');const ropeY=x=>.33-.08*Math.sin(Math.PI*(x+.68)/1.36);for(let i=0;i<40;i++){const x=-.68+i/40*1.36,u=-.68+(i+1)/40*1.36;beam([x,ropeY(x),.14],[u,ropeY(u),.14],.012,.012,'ivory');}for(const x of [-.42,0,.42]){const y=ropeY(x)-.01;beam([x,y,.14],[x,y-.13,.14],.014,.012,'ivory');beam([x,y-.13,.14],[x+.05,y-.18,.14],.036,.009,'ivory');beam([x+.05,y-.18,.14],[x-.025,y-.23,.14],.036,.009,'ivory');}}},
 'united-states':{title:'Liberty bell',build(){plinth(1.1);for(const x of [-.87,.87]){beam([x,-.9925,0],[x,.77,0],.055,.09,'black');box(x,-.9625,0,.22,.06,.24,'darkGold');}const outer=[[.69,-.66],[.735,-.61],[.735,-.55],[.66,-.48],[.57,-.24],[.45,.06],[.345,.38],[.29,.48],[.29,.59],[.24,.64],[0,.64]],profile=[...outer,[0,.56],[.20,.56],[.23,.51],[.25,.43],[.30,.34],[.40,.03],[.52,-.26],[.61,-.50],[.665,-.58],[.665,-.62],[.69,-.66]];lathe(profile,(a,b)=>a[1]>=-.62&&b[1]<=-.55?'bellBand':'bellShell',96);cylinder(0,.705,0,.065,.13,'black');box(0,.88,0,1.85,.22,.3,'wood');for(const x of [-.7,-.5,.5,.7])cylinder(x,1.02,0,.032,.06,'gold');for(const side of [-1,1])beam([side*.10,.99,0],[side*.10,1.04,0],.025,.025,'black');for(let i=0;i<24;i++){const a=i/24*Math.PI,b=(i+1)/24*Math.PI;beam([.1*Math.cos(a),1.04+.1*Math.sin(a),0],[.1*Math.cos(b),1.04+.1*Math.sin(b),0],.025,.025,'black');}cylinder(0,.14,0,.022,.84,'black');lathe([[0,-.50],[.07,-.49],[.09,-.43],[.07,-.36],[0,-.35]],'darkGold',48);const radius=y=>{for(let i=0;i<outer.length-1;i++){const [r,a]=outer[i],[s,b]=outer[i+1];if(y>=a&&y<=b&&b>a)return r+(s-r)*(y-a)/(b-a);}return .35;};const surface=(x,y)=>[x,y,Math.sqrt(Math.max(0,radius(y)**2-x*x))+.005],points=[[-.08,-.61],[-.13,-.44],[-.03,-.22],[-.10,-.06],[.02,.15],[.03,.35]];for(let i=0;i<points.length-1;i++)for(let j=0;j<16;j++){const a=j/16,b=(j+1)/16,p=points[i],q=points[i+1];beam(surface(p[0]+(q[0]-p[0])*a,p[1]+(q[1]-p[1])*a),surface(p[0]+(q[0]-p[0])*b,p[1]+(q[1]-p[1])*b),.014,.003,'black');}for(const y of [-.43,-.32])for(let i=0;i<8;i++)beam(surface(-.14+i/8*.1,y),surface(-.14+(i+1)/8*.1,y),.016,.006,'darkGold');}},
 france:{title:'Eiffel Tower',build(){plinth(.75);importedTower();}},...extra

};
const landmarks={...await createLibertyCollectible(api),...await createGreatWallCollectible(api),...await createPalaceCollectible(api),...await createSaintBasilCollectible(api),...await createChristCollectible(api),...await createMoaiCollectible(api),...await createSagradaCollectible(api)};
const reservedDefinitions={'russia-matryoshka':originalDefinitions.russia,'china-jade-disc':originalDefinitions.china,'korea-celadon':originalDefinitions.korea,'us-liberty-bell':originalDefinitions['united-states']};
const definitions={...originalDefinitions,...landmarks,...reservedDefinitions};
function bounds(data){const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(let i=0;i<data.length;i++){const k=i%3;lo[k]=Math.min(lo[k],data[i]);hi[k]=Math.max(hi[k],data[i]);}return[lo,hi];}
function exportGlb(id,definition){const metadata=quizTrophies.find(t=>t.country===id)||reservedCollectibles.find(t=>t.id===id);parts={};definition.build();const all=Object.values(parts).flatMap(p=>p.p),[lo,hi]=bounds(all),center=lo.map((v,i)=>(v+hi[i])/2),factor=2.8/Math.max(...hi.map((v,i)=>v-lo[i]));const buffers=[],views=[],accessors=[],primitives=[],materials=[],images=[],textures=[];let offset=0;
 const add=(data,type)=>{const raw=Buffer.from(new Float32Array(data).buffer);buffers.push(raw);const view=views.push({buffer:0,byteOffset:offset,byteLength:raw.length,target:34962})-1;offset+=raw.length;const a={bufferView:view,componentType:5126,count:data.length/(type==='TEXCOORD_0'?2:3),type:type==='TEXCOORD_0'?'VEC2':'VEC3'};if(type==='POSITION'){[a.min,a.max]=bounds(data);}return accessors.push(a)-1;};
 const packed=(array,type,normalized=false)=>{
  const raw=Buffer.from(array.buffer),padding=Buffer.alloc((4-raw.length%4)%4);
  buffers.push(raw,padding);
  const bufferView=views.push({buffer:0,byteOffset:offset,byteLength:raw.length,target:normalized?34962:34963})-1;
  offset+=raw.length+padding.length;
  return accessors.push({bufferView,componentType:normalized?5121:5123,count:normalized?array.length/4:array.length,type,normalized})-1;
 };
 for(const name of Object.keys(parts)){
  if(definition.bake)parts[name]=indexSurface(parts[name]);
  parts[name].p=parts[name].p.map((v,i)=>(v-center[i%3])*factor);
 }
 if(definition.bake)shadeMiniature(parts);
 for(const [name,part]of Object.entries(parts)){const position=add(part.p,'POSITION'),normal=add(part.n,'NORMAL'),material=palette[name],color=material.color.slice(1).match(/../g).map(h=>(()=>{const v=parseInt(h,16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;})());materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...color,1],metallicFactor:material.metal,roughnessFactor:material.rough},doubleSided:true,extras:{pattern:material.pattern||0}});const attributes={POSITION:position,NORMAL:normal};if(part.uv){attributes.TEXCOORD_0=add(part.uv,'TEXCOORD_0');const png=masks.get(name),padding=Buffer.alloc((4-png.length%4)%4),imageView=views.push({buffer:0,byteOffset:offset,byteLength:png.length})-1;buffers.push(png,padding);offset+=png.length+padding.length;const image=images.push({bufferView:imageView,mimeType:'image/png'})-1,texture=textures.push({source:image,sampler:0})-1;materials.at(-1).pbrMetallicRoughness.baseColorTexture={index:texture};materials.at(-1).alphaMode='MASK';materials.at(-1).alphaCutoff=.4;}const primitive={attributes,material:materials.length-1,mode:4};
 if(part.indices){
  attributes.COLOR_0=packed(part.colors,'VEC4',true);
  primitive.indices=packed(Uint16Array.from(part.indices),'SCALAR');
 }
 primitives.push(primitive);}
 const json={asset:{version:'2.0',...(definition.source?{copyright:definition.title+' by '+definition.source.author+', '+definition.source.license.replace('CC-BY-','CC BY ')+'. Adapted by Boundary Atlas. '+definition.source.url+' · '+definition.source.licenseUrl}:{}),generator:definition.source?'Boundary Atlas adapted CC BY collectible':id==='france'?'Boundary Atlas adapted CC0 collectible':'Boundary Atlas original collectible modeller'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:definition.title}],meshes:[{name:definition.title,primitives}],materials,accessors,bufferViews:views,buffers:[{byteLength:offset}],extras:{country:metadata.country,title:definition.title,...(definition.view?{view:definition.view}:{}),...(definition.source?{source:definition.source}:{} )},...(images.length?{images,textures,samplers:[{magFilter:9729,minFilter:9729,wrapS:33071,wrapT:33071}]}:{})};let text=Buffer.from(JSON.stringify(json));text=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);const bin=Buffer.concat(buffers),header=Buffer.alloc(12),jhead=Buffer.alloc(8),bhead=Buffer.alloc(8);header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(12+8+text.length+8+bin.length,8);jhead.writeUInt32LE(text.length);jhead.writeUInt32LE(0x4e4f534a,4);bhead.writeUInt32LE(bin.length);bhead.writeUInt32LE(0x004e4942,4);const result=Buffer.concat([header,jhead,text,bhead,bin]);fs.writeFileSync(new URL(metadata.file.replace('data/trophies/',''),out),result);return {country:metadata.country,...(definition.source?{source:definition.source}:{}),...(metadata.id?{id:metadata.id,release:'developer'}:{addedAt:metadata.addedAt,addedOrder:metadata.addedOrder}),title:definition.title,file:metadata.file,triangles:all.length/9,bytes:result.length};}
const selected=process.argv.find(a=>a.startsWith('--countries='))?.split('=')[1].split(','),previous=fs.existsSync(new URL('manifest.json',out))?Object.values(JSON.parse(fs.readFileSync(new URL('manifest.json',out),'utf8'))).filter(Array.isArray).flat():[];
if(selected?.some(id=>!definitions[id]))throw Error('Unknown collectible selection');
const manifest=Object.entries(definitions).map(([id,d])=>selected&&!selected.includes(id)?previous.find(m=>(m.id||m.country)===id)||exportGlb(id,d):exportGlb(id,d));fs.writeFileSync(new URL('manifest.json',out),JSON.stringify({format:'glTF 2.0 binary',originalModels:false,models:manifest.filter(model=>!model.id).map(model=>({...model,source:model.source|| (model.country==='france'?{author:'ingoenius',license:'CC0-1.0',url:'https://3dmr.eu/model/4/3'}:'Boundary Atlas original')})),reservedModels:manifest.filter(model=>model.id).map(model=>({...model,source:'Boundary Atlas original'}))},null,2)+'\n');console.log(manifest);
