import '../dist/countries.js';
import {firstLevelPool} from '../dist/first-level-quiz.mjs';
import assert from 'node:assert/strict';import fs from 'node:fs';
import {quizTrophies,trophyProgress,sortQuizTrophies} from '../dist/quiz-trophies-core.mjs';import {parseTrophyGlb} from '../dist/trophy-viewer.mjs';
import {gunzipSync} from 'node:zlib';
import {reservedCollectibles} from '../dist/dev-collectibles-core.mjs';
for(const trophy of quizTrophies.filter(t=>t.addedOrder>7)){
 const file=['argentina','brazil'].includes(trophy.country)?'quiz/'+trophy.country+'.bin':'europe/'+trophy.country+'/catalogue.bin',data=JSON.parse(gunzipSync(fs.readFileSync('dist/data/'+file))),q=globalThis.AtlasCountries.countries[trophy.country].quiz,pool=firstLevelPool(data.records.filter(r=>!q.excludeSpecial||!r.special),!!q.includeOverseas,q.exclude||[],q.level||1);
 assert.equal(trophy.minimum,pool.length,trophy.country+' reward must match its actual default first-level quiz pool');
}
const records=(t,mode='name',changes={})=>(t.scopeMinimums?Object.entries(t.scopeMinimums):[['',t.minimum]]).map(([scope,total])=>({country:t.country,level:1,scope,mode,total,bestCorrect:total,fullRound:true,fastestMs:50000,...changes}));
const spain=quizTrophies.find(t=>t.country==='spain');
for(const total of [19,20])assert(trophyProgress(spain,{bests:['name','identify','find'].map(mode=>({country:'spain',level:1,scope:'',mode,total,bestCorrect:total,fullRound:true,fastestMs:45000}))}).earned,'Saved perfect Spain rounds remain eligible');
assert(!trophyProgress(spain,{bests:['name','identify','find'].map(mode=>({country:'spain',level:1,scope:'',mode,total:18,bestCorrect:18,fullRound:true,fastestMs:45000}))}).earned,'A smaller Spain pool cannot unlock the reward');
assert.equal(quizTrophies.length,13);assert.equal(new Set(quizTrophies.map(t=>t.country)).size,13);assert.deepEqual([...quizTrophies].sort((a,b)=>a.addedOrder-b.addedOrder).map(t=>t.addedOrder),Array.from({length:13},(_,i)=>i+1));for(const t of quizTrophies)assert(Number.isFinite(Date.parse(t.addedAt)));
assert.deepEqual(sortQuizTrophies(quizTrophies).map(t=>t.country),["italy","spain","united-kingdom","brazil","chile","argentina","germany","russia","korea","france","united-states","japan","china"]);assert.deepEqual(sortQuizTrophies(quizTrophies,'country').map(t=>t.country),["argentina","brazil","chile","china","france","germany","italy","japan","korea","russia","spain","united-kingdom","united-states"]);
for(const trophy of quizTrophies){
 const three=['name','identify','find'].flatMap(mode=>records(trophy,mode));assert(!trophyProgress(trophy,{bests:[]}).earned);assert(trophyProgress(trophy,{bests:three}).earned);for(const missing of ['name','identify','find']){const progress=trophyProgress(trophy,{bests:three.filter(a=>a.mode!==missing)});assert(!progress.earned);assert.equal(progress.completedModes,2);assert.equal(progress.percent,67);}assert.equal(trophyProgress(trophy,{bests:[...records(trophy),...records(trophy),...records(trophy)]}).completedModes,1);
 for(const change of [{level:2},{fullRound:false},{scope:'US-DE'},{total:5,bestCorrect:5},{fastestMs:null},{fastestMs:0},{bestCorrect:0},{country:'other'}])assert(!trophyProgress(trophy,{bests:[...records(trophy,'name',change),...records(trophy,'find'),...records(trophy,'identify')]}).earned,JSON.stringify(change));
 const partial=records(trophy).map(r=>({...r,bestCorrect:Math.floor(r.total/2),fastestMs:null})),progress=trophyProgress(trophy,{bests:partial});assert.equal(progress.completedModes,0);assert.equal(progress.modes[0].correct,partial.reduce((n,r)=>n+r.bestCorrect,0));
 const raw=fs.readFileSync('dist/'+trophy.file),data=parseTrophyGlb(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));let triangles=0;for(const part of data){assert.equal(part.positions.length,part.normals.length);assert(part.positions.every(Number.isFinite));assert(part.normals.every(Number.isFinite));for(let i=0;i<part.normals.length;i+=3)assert(Math.abs(Math.hypot(...part.normals.subarray(i,i+3))-1)<.0001);if(part.mask){assert(part.uv);assert.equal(part.uv.length,part.positions.length/3*2);assert(part.uv.every(Number.isFinite));assert.equal(Buffer.from(part.mask).toString('hex',0,8),'89504e470d0a1a0a');}
  if(['spain','china'].includes(trophy.country)){
   assert(part.indices&&part.colors);
   assert.equal(part.colors.length,part.positions.length/3*4);
   assert(part.colors.some(c=>c<200));
   assert.equal(part.indices.length%3,0);
   assert(part.indices.every(i=>i<part.positions.length/3));
   assert(Number.isFinite(part.view?.pitch)&&Number.isFinite(part.view?.yaw));
  }
  triangles+=part.indices?part.indices.length/3:part.positions.length/9;}assert(triangles>1000&&triangles<((trophy.addedOrder>7||['china','united-states','korea','russia'].includes(trophy.country))?110000:trophy.country==='france'?100000:['korea','russia','germany'].includes(trophy.country)?60000:15000));assert(raw.length<((trophy.addedOrder>7||['china','united-states','korea','russia'].includes(trophy.country))?8000000:trophy.country==='france'?8000000:['korea','russia','germany'].includes(trophy.country)?4500000:1000000));assert(fs.existsSync('dist/'+trophy.poster));if(trophy.country==='france')assert(data.filter(part=>part.mask).length>=20);if(['argentina','united-kingdom'].includes(trophy.country))assert(data.some(p=>p.mask),'Painted decoration must be embedded in the glTF');

}
assert.equal(reservedCollectibles.length,4);
const liberty=quizTrophies.find(t=>t.country==='united-states'),libertyBytes=fs.readFileSync('dist/'+liberty.file),libertyJson=JSON.parse(libertyBytes.toString('utf8',20,20+libertyBytes.readUInt32LE(12)));
assert(libertyJson.asset.copyright.includes('Metron3D')&&libertyJson.asset.copyright.includes('CC BY 4.0'),'Downloaded scan adaptation must retain creator and license credit');
assert.equal(libertyJson.extras.source.license,'CC-BY-4.0');assert(liberty.source.label.includes('Metron3D'));
const christ=quizTrophies.find(t=>t.country==='brazil'),christBytes=fs.readFileSync('dist/'+christ.file),christJson=JSON.parse(christBytes.toString('utf8',20,20+christBytes.readUInt32LE(12)));
assert(christJson.asset.copyright.includes('JuanG3D')&&christJson.extras.source.license==='CC-BY-4.0'&&christ.source.label.includes('JuanG3D'),'Christ adaptation must retain its own author and license credit');
const libertyParts=parseTrophyGlb(libertyBytes.buffer.slice(libertyBytes.byteOffset,libertyBytes.byteOffset+libertyBytes.byteLength)),stoneIndex=libertyJson.meshes[0].primitives.findIndex(p=>libertyJson.materials[p.material].name==='libertyScanStone'),stone=libertyParts[stoneIndex].positions,baseNormal=[0,0,0];let lowestStone=Infinity,baseArea=0;
for(let i=1;i<stone.length;i+=3)lowestStone=Math.min(lowestStone,stone[i]);
for(let i=0;i<stone.length;i+=9){if((stone[i+1]+stone[i+4]+stone[i+7])/3>lowestStone+.09)continue;const u=[0,1,2].map(k=>stone[i+3+k]-stone[i+k]),v=[0,1,2].map(k=>stone[i+6+k]-stone[i+k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],length=Math.hypot(...n);if(!length||Math.abs(n[1])/length<.95)continue;for(let k=0;k<3;k++)baseNormal[k]+=n[k]*Math.sign(n[1]);baseArea+=length;}
assert(baseArea>.1&&baseNormal[1]/Math.hypot(...baseNormal)>Math.cos(Math.PI/180),'Liberty’s scanned pedestal must be level to within one degree');
assert.equal(quizTrophies.find(t=>t.country==='russia').minimum,83,'Existing full first-level Russian scores must remain eligible');
for(const trophy of reservedCollectibles){
 assert(!('minimum' in trophy)&&!('goal' in trophy),'Reserved objects must not be bound to any quiz');
 assert(!quizTrophies.some(t=>t.file===trophy.file),'Reserved objects must not appear in normal collection');
 const original=trophy.country,raw=fs.readFileSync('dist/'+trophy.file),data=parseTrophyGlb(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
 assert(raw.equals(fs.readFileSync('dist/data/trophies/'+original+'.glb')),'Preserved object mesh must remain byte-identical');
 assert(fs.readFileSync('dist/'+trophy.poster).equals(fs.readFileSync('dist/data/trophies/'+original+'.webp')),'Preserved object poster must remain byte-identical');
 for(const part of data){assert(part.positions.every(Number.isFinite));assert(part.normals.every(Number.isFinite));}
 if(['korea','russia'].includes(trophy.country))assert(data.some(p=>p.mask));
 if(trophy.id==='china-jade-disc'){
  const json=JSON.parse(raw.toString('utf8',20,20+raw.readUInt32LE(12))),find=name=>data[json.meshes[0].primitives.findIndex(p=>json.materials[p.material].name===name)].positions,jade=find('jade'),holder=find('cradle'),lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];for(let i=0;i<jade.length;i+=3)for(let k=0;k<2;k++){lo[k]=Math.min(lo[k],jade[i+k]);hi[k]=Math.max(hi[k],jade[i+k]);}const center=lo.map((v,i)=>(v+hi[i])/2);let radius=0;for(let i=0;i<jade.length;i+=3)radius=Math.max(radius,Math.hypot(jade[i]-center[0],jade[i+1]-center[1]));for(let i=0;i<holder.length;i+=9){const p=[0,3,6].map(k=>[holder[i+k]-center[0],holder[i+k+1]-center[1]]);for(let j=0;j<3;j++){const a=p[j],b=p[(j+1)%3],dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/d)):0;assert(Math.hypot(a[0]+dx*t,a[1]+dy*t)>radius+.001,'Jade cradle must clear the whole disc rim, including between vertices');}}}
}
const korea=quizTrophies.find(t=>t.country==='korea'),south=['name','identify','find'].map(mode=>records(korea,mode)[0]);assert(!trophyProgress(korea,{bests:south}).earned);assert.equal(trophyProgress(korea,{bests:south}).modes[0].nextScope,'KP');assert(trophyProgress(korea,{bests:['name','identify','find'].flatMap(mode=>records(korea,mode))}).earned);
const t=quizTrophies[0],three=['name','identify','find'].flatMap(mode=>records(t,mode));assert(trophyProgress(t,{bests:three}).earned);assert(!trophyProgress(t,{bests:[]}).earned);assert.equal(trophyProgress(t,{bests:[...three,...records(t,'name',{fastestMs:9000})]}).modes[0].fastestMs,9000);
console.log('Thirteen collectibles: unlock requirements, both Korea scopes, stable hidden addition history, country/date sorting, embedded textures, mesh budgets, dev-only reserved objects and preserved jade-holder clearance passed.');
