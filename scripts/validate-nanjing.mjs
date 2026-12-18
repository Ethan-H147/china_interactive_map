import assert from 'node:assert/strict';
import {topology} from 'topojson-server';
import {mesh} from 'topojson-client';
import {load,polygons,lineIndex} from './geo-index.mjs';
import {readData} from './read-data.mjs';
import {geographicAreaKm2 as area} from './geographic-area.mjs';

const display=readData('display-boundaries.json');
const rings=f=>polygons(f.geometry).flat();
const region=(layer,id)=>layer.features.find(f=>f.properties.adcode===id);
const city=region(display.subdivisions,320100);
const neighborLines=[320400,321000,321100,340500,341100,341800].flatMap(id=>rings(region(display.subdivisions,id)));
const outline=Object.values(display.boundaries).flatMap(g=>g.coordinates);
function follows(paths,reference,label){
 const distance=lineIndex(reference);
 for(const path of paths)for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i];
  for(const t of [0,.25,.5,.75,1]){
   const q=a.map((x,k)=>x+t*(b[k]-x));
   assert(distance(q)<.001,label+' deviates at '+q);
  }
 }
}
follows(rings(city),neighborLines,'Neighboring cities');
follows(rings(city),outline,'Map outline');
const west=[[118.387684,32.064503],[118.387802,32.064568],[118.389278,32.077454],[118.396574,32.077598]];
const north=[[118.684374,32.590647],[118.691335,32.590634]];
for(const code of [320000,340000])follows([west,north],rings(region(display.provinces,code)),'Province '+code);
for(const path of display.boundaries.province.coordinates)
 assert(!path.some(([x,y])=>x===118.387796&&y===32.064528||x===118.68385&&y===32.606838),'Duplicate provincial stroke');
for(const file of ['city-districts','china-counties']){
 const data=load('dist/data/'+file+'.bin'),inCity=f=>f.properties.parentCity===320100;
 const districts={type:'FeatureCollection',features:data.regions.features.filter(inCity)};
 assert.equal(districts.features.length,11);
 const top=topology({districts});
 const perimeter=mesh(top,top.objects.districts,(a,b)=>a===b).coordinates;
 follows(perimeter,rings(city),file+' exterior');
 follows(rings(city),perimeter,file+' coverage');
 const internal=mesh(top,top.objects.districts,(a,b)=>a!==b).coordinates;
 const drawn=data.boundaries.features.find(inCity).geometry.coordinates;
 follows(internal,drawn,file+' district stroke');
 follows(drawn,internal,file+' district fills');
 assert(Math.abs(districts.features.reduce((s,f)=>s+area(f.geometry),0)-area(city.geometry))<.001);
 if(file==='china-counties'){
  follows([west],rings(region(data.regions,341124)),'Quanjiao');
  follows([north],rings(region(data.regions,341122)),'Lai’an');
 }
}
console.log('Nanjing: 11 districts tile the city in both datasets. All six neighboring city edges, province seams and district lines match.');
