import assert from 'node:assert/strict';
import {polygons} from './geo-index.mjs';
import {bounds,contours,cut,editHistoricalEdges,same} from './empire-edges.mjs';

// Sarawak's 1884 Trusan grant followed the watershed. Lawas passed from
// Brunei to North Borneo in 1901 and to Sarawak in 1905. Both valleys are
// in one district today. Approximate their divide with a generalized ridge
// from SRTM (N04E115), ending at existing shore and Sabah junctions.
// https://www.sarawak.gov.my/ebook/Limbang/files/basic-html/page26.html
// https://durham.ac.uk/media/durham-university/research-/research-centres/ibru-centre-for-borders-research/maps-and-databases/publications-database/Maritime-Briefings-%28Vol.-1-no.-3%29.pdf#page=26
const divide=[
 [115.31895,4.89334],[115.319,4.8924],[115.3235,4.8835],[115.3304,4.886],[115.336,4.8824],
 [115.331,4.8671],[115.3232,4.8579],[115.3229,4.8496],[115.3101,4.841],[115.3101,4.8351],
 [115.3232,4.8207],[115.3196,4.8082],[115.3332,4.8063],[115.3335,4.7957],[115.3465,4.791],
 [115.3432,4.7304],[115.3565,4.7321],[115.3582,4.7296],[115.3704,4.739],[115.3787,4.7374],
 [115.3838,4.7249],[115.3762,4.7199],[115.3779,4.7079],[115.3971,4.6996],[115.3993,4.6896],
 [115.4218,4.6804],[115.4196,4.6729],[115.4368,4.6385],[115.4454,4.6343],[115.4524,4.6393],
 [115.454,4.6349],[115.4618,4.6354],[115.4651,4.6304],[115.4813,4.6226],[115.4896,4.6024],
 [115.5021,4.6024],[115.5068,4.611],[115.519,4.6118],[115.5243,4.6238],[115.5221,4.6293],
 [115.5301,4.6254],[115.5354,4.6174],[115.53879,4.61757]
];

// The old time slices treated only part of Lawas as Sarawak in 1888 and
// added spurious strips along Kalimantan in 1895 and 1905. Use the same
// physical cells in every frame, changing just the two transferred areas.
export function alignBrunei(display,brunei,malaysia,districts,data){
 const repairs=[],extra=[];
 const {parts,finish}=editHistoricalEdges(display,repairs,extra);
 const byId=(fc,id)=>polygons(fc.features.find(f=>f.properties.id===id).geometry);
 const [lawas]=byId(districts,'MY-13-27');
 const a=divide[0],b=divide.at(-1);
 const north=divide.concat(cut(lawas[0],b,a).slice(1));
 const south=divide.slice().reverse().concat(cut(lawas[0],a,b).slice(1));
 assert.equal(lawas.length,1);
 assert.equal(north.length+south.length,lawas[0].length+divide.length*2-1);
 const core=contours({...districts,features:districts.features.filter(f=>!['MY-13-26','MY-13-27'].includes(f.properties.id))});
 const country=polygons(brunei.features[0].geometry);
 // Malaysia's district files add intermediate points on the same line.
 // Keep the existing Brunei contour, landing the two district junctions
 // on survey vertices. The island along the Pandaruan already matches.
 const border=(a,b)=>cut(country.find(([r])=>r.some(p=>same(p,a)))[0],a,b).reverse();
 const west=border([114.075926,4.58803],[115.001563,4.885957]);
 const east=border([115.058025,4.817121],[115.149733,4.872418]);
 const w=[114.807141,4.161444],e=[115.323024,4.295227];
 const oldW=[114.807156,4.161432],oldE=[115.322636,4.295738];
 const [limbang]=byId(districts,'MY-13-26');
 const trusan=[...cut(east,east[0],e),...cut(south,oldE,east[0]).slice(1)];
 const middle=[w,...cut(limbang[0],oldW,oldE).slice(1,-1),...cut(east,e,east.at(-1)),
  ...cut(limbang[0],east.at(-1),west[0]).slice(1),...cut(west,west[0],w).slice(1)];
 const main=core[0];
 main[0]=[...cut(west,w,west.at(-1)),...cut(main[0],west.at(-1),oldW).slice(1,-1),w];
 const cells=new Map([
  [25195,[[trusan]]], [25196,[...byId(malaysia,'MY-12'),...byId(malaysia,'MY-15')]],
  [25197,core], [25198,country], [25202,[[middle]]], [25229,[[north]]]
 ]);
 // Retire the clipping fragments that used to straddle the Brunei and
 // Sabah lines. Their land is included in the complete cells above.
 const removed=[25846,25847,25848,25849,25850,25851,25852];
 for(const id of removed)parts(id).length=0;
 for(const [id,value] of cells)parts(id).splice(0,parts(id).length,...value);
 finish([...cells.keys(),...removed],{retrace:true});
 display.faces.features=display.faces.features.filter(f=>!removed.includes(f.properties.f));

 const label=data.configs[data.years[1905].config].units.find(u=>u.key==='sarawak').label;
 const extents=new Map([...cells].map(([id,set])=>[id,bounds(set.flatMap(([r])=>r))]));
 const years=new Map();
 for(const [year,{config}] of Object.entries(data.years)){
  const {face,units}=data.configs[config];
  const sarawak=face[25195],sabah=face[25196],sultanate=face[25198];
  const limbang=year<1890?sultanate:sarawak;
  const east=year<1901?sultanate:year<1905?sabah:sarawak;
  if(years.has(config)){
   assert.deepEqual(years.get(config),[limbang,east]);
   continue;
  }
  years.set(config,[limbang,east]);
  face[25197]=sarawak;face[25202]=limbang;face[25229]=east;
  for(const id of removed)face[id]=-1;
  if(sarawak>=0)units[sarawak].label=label;
  for(const i of [sarawak,sabah,sultanate]){
   if(i<0)continue;
   units[i].bounds=bounds([...extents].flatMap(([id,box])=>face[id]===i?box:[]));
  }
 }
 // The lower-resolution world backdrop reaches beyond the open coast.
 // Cover its overhang with water up to the same vertices as the land.
 const start=[114.907617,4.989164];
 const shore=border(start,west.at(-1)).reverse();
 const mask=[...shore,[114.075926,4.65],[114.907617,5.08],shore[0]];
 display.water.features.push({type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[mask]}});
 repairs.push(mask);
 return {extra,repairs};
}
