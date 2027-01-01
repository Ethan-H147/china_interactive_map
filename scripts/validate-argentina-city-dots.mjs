import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createCityDots} from '../dist/argentina-city-dots.mjs';
import {cityDescription,argentinaMapLabel} from '../dist/south-america-regional.mjs';
import {labelLines} from '../dist/labels.mjs';
for(const record of [{id:'AR-02'},{cityRank:1}])for(const language of ['en','local','both']){const label=argentinaMapLabel(record);assert.deepEqual(labelLines(label.en,label.local,language),['Buenos Aires (CABA)'],'CABA has one consistent map label');}
assert.equal(cityDescription({en:'Banfield',boundaryName:'Lomas de Zamora',boundaryAvailable:true}),'City · Municipality: Lomas de Zamora');
assert.equal(cityDescription({en:'Rosario',boundaryName:'Rosario',boundaryAvailable:true}),'City · Municipal boundary');
assert.match(cityDescription({en:'La Banda',boundaryAvailable:false}),/pending/);
let active=false,enabled=true,selected=null,query=[];
const frames=[];globalThis.requestAnimationFrame=fn=>{frames.push(fn);return frames.length;};globalThis.cancelAnimationFrame=()=>{};
const sources=new Map(),layers=new Map(),handlers=new Map();
const canvas={style:{},title:'',addEventListener(){},removeEventListener(){}};
const map={addSource:(id,data)=>sources.set(id,data),getSource:id=>sources.get(id),removeSource:id=>sources.delete(id),addLayer:l=>layers.set(l.id,l),getLayer:id=>layers.get(id),removeLayer:id=>layers.delete(id),setLayoutProperty(id,k,v){(layers.get(id).layout||={})[k]=v;},setFilter(id,filter){layers.get(id).filter=filter;},on:(name,fn)=>handlers.set(name,fn),queryRenderedFeatures:box=>{assert.deepEqual(box,[[97,97],[113,113]]);return query;},project:p=>({x:p[0],y:p[1]}),getCanvas:()=>canvas};
const records=[{id:'a',en:'Banfield',level:3,point:[100,100]},{id:'b',en:'Temperley',level:3,point:[106,106]}];
const dots=createCityDots(map,{active:()=>active,enabled:()=>enabled,selected:()=>selected});assert.equal(sources.size,0);
active=true;dots.install(records);assert.equal(sources.size,1);assert.equal(layers.get('argentina-city-dots').type,'circle');
query=records.map(r=>({properties:{id:r.id}}));assert.equal(dots.hit({x:105,y:105}).id,'b','Nearest city wins in a cluster');
handlers.get('mousemove')({point:{x:105,y:105}});while(frames.length)frames.shift()();assert.equal(canvas.title,'Temperley');assert.equal(canvas.style.cursor,'pointer');
assert.equal(dots.hit([105,105]).id,'b','Shared hover coordinates also pick the nearest city');
for(const record of records){
 selected=record;dots.sync();
 assert.deepEqual(layers.get('argentina-city-dots').filter,['==',['get','id'],record.id]);
}
enabled=false;dots.sync();assert.equal(layers.get('argentina-city-dots').layout.visibility,'none');assert.equal(dots.hit({x:105,y:105}),undefined,'Hidden dots cannot steal a department click');assert.equal(canvas.title,'');assert.equal(canvas.style.cursor,'');assert.equal(selected.id,'b','Hiding dots retains the selected municipal boundary');
enabled=true;dots.sync();assert.equal(layers.get('argentina-city-dots').layout.visibility,'visible');assert.equal(dots.hit({x:105,y:105}).id,'b');
active=false;dots.sync();assert.equal(layers.get('argentina-city-dots').layout.visibility,'none');assert.equal(dots.hit({x:105,y:105}),undefined);
dots.clear();assert.equal(sources.size,0);assert.equal(layers.size,0);assert.equal(canvas.title,'');
const source=fs.readFileSync('dist/regional-country.mjs','utf8');
const picker=source.slice(source.indexOf('function picked(point)'));
assert.ok(picker.includes('referencePoints?.hit(point)')&&picker.indexOf('referencePoints?.hit(point)')<picker.indexOf('map.queryRenderedFeatures(point'),'City dots are picked before underlying departments');
console.log('Subtle GPU city points, nearest-dot picking, hover identification, selected-dot feedback, developer gating, cleanup and removed dropdowns passed.');
