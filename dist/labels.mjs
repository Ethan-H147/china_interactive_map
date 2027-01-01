import {LABEL_CANDIDATE_LIMIT} from './interaction-policy.mjs';
import {labelFitsBoundary} from './label-boundary-fit.mjs';
import {getSettings} from './settings.mjs';
export {createHoverOverview} from './hover-overview.mjs';
export function labelLines(english,local,language='both',district=false){
 if(district&&!/\b(?:District|Dist\.)$/i.test(english))english+=' District';
 english=english.replace(/\bAutonomous Prefecture\b/gi,'A.P.').replace(/\bDistrict\b(?!\s+of Columbia\b)/gi,'Dist.');
 const compact=value=>String(value||'').replace(/,\s*(?:Kreisfreie Stadt|Landkreis|Stadtkreis)$/i,'').replace(/^Bangsamoro(?: Autonomous Region in Muslim Mindanao)?(?:\s*·\s*BARMM)?$/i,'BARMM').replace(/\bKabupaten\b/gi,'Kab.');
 english=compact(english);local=compact(local);
 return language==='en'?[english]:language==='local'?[local||english]:[english,local].filter((s,i,a)=>s&&a.indexOf(s)===i);
}
const pointLabelGap=4;
export function placeLabels(candidates,width,height){
 const occupied=[],accepted=[];
 const dots=new Map(),cell=40;
 for(const item of candidates)if(Number.isFinite(item.pointX)){
  const {pointX,pointY:y}=item;
  const key=Math.floor(pointX/cell)+','+Math.floor(y/cell);
  if(!dots.has(key))dots.set(key,[]);dots.get(key).push(item);
 }
 function coversDot(item){
  const {x,y,w,h}=item;
  if(!dots.size)return false;
  const left=x-w/2-4,right=x+w/2+4,top=y-h/2-4,bottom=y+h/2+4;
  for(let col=Math.floor(left/cell);col<=Math.floor(right/cell);col++)for(let row=Math.floor(top/cell);row<=Math.floor(bottom/cell);row++){
   if(dots.get(col+','+row)?.some(dot=>dot!==item&&dot.pointX>=left&&dot.pointX<=right&&dot.pointY>=top&&dot.pointY<=bottom))return true;
  }
  return false;
 }
 for(const item of [...candidates].sort((a,b)=>Number(!!b.selected)-Number(!!a.selected)||(b.priority||0)-(a.priority||0)||String(a.id).localeCompare(String(b.id)))){
  const {y,w,h}=item;if(y-h/2<72||y+h/2>height-44)continue;
  const x=item.x;
   if(x-w/2<12||x+w/2>width-12||coversDot(item))continue;
   const r={left:x-w/2-7,right:x+w/2+7,top:y-h/2-5,bottom:y+h/2+5};
   if(occupied.some(o=>r.left<o.right&&r.right>o.left&&r.top<o.bottom&&r.bottom>o.top))continue;
   occupied.push(r);accepted.push(item);
 }return accepted;
}
// Text widths per font and line; labels are placed again after every map movement.
let language='both',measure;const widths=new Map();
function textWidth(font,text){const key=font+'|'+text;let width=widths.get(key);if(width===undefined){measure.font=font;width=measure.measureText(text).width;widths.set(key,width);}return width;}
export function getLanguage(){return language;}
export function setLanguage(value){language=['en','local','both'].includes(value)?value:'both';document.querySelectorAll('[data-label-language]').forEach(el=>el.value=language);}
// Country anchors and detail labels arrive in separate batches. Reuse their
// projected boxes so phone labels can yield to local names without DOM reads.
const contextLabels=new WeakMap();
// The canvas stays full height while the phone sheet moves. Recheck projected
// labels after each snap, without measuring every text node or redrawing the map.
const screenLabels=new Map();
let labelFrame=0;
function checkScreenLabels(){
 if(!screenLabels.size||labelFrame)return;
 labelFrame=requestAnimationFrame(()=>{
  labelFrame=0;
  const mobile=document.documentElement.hasAttribute('data-sheet');
  const edge=mobile?document.querySelector('.map-shell')?.getBoundingClientRect().bottom:Infinity;
  const boxes=mobile?[...document.querySelectorAll('.map-top>*,.map-side button,.atlas-sources')]
   .filter(node=>node.getClientRects().length).map(node=>node.getBoundingClientRect()):[];
  for(const [el,{x,y,w,h}] of screenLabels){
   const covered=mobile&&(y+h/2>edge-4||boxes.some(rect=>
    x+w/2>rect.left-3&&x-w/2<rect.right+3&&y+h/2>rect.top-3&&y-h/2<rect.bottom+3));
   el.toggleAttribute('data-under-control',covered);
  }
 });
}
if(globalThis.document?.addEventListener){
 document.addEventListener('transitionend',event=>{
  if(event.propertyName==='bottom'&&event.target.matches('.map-shell'))checkScreenLabels();
 });
 document.addEventListener('atlas-sheet-snap',checkScreenLabels);
}
function reserveLocalName(map,item){
 const labels=contextLabels.get(map);
 if(!labels?.length)return;
 for(const label of labels){
  const other=label.item;
  if(!label.hidden&&Math.abs(item.x-other.x)<(item.w+other.w)/2+8&&Math.abs(item.y-other.y)<(item.h+other.h)/2+6){
   label.hidden=true;
   label.element.style.visibility='hidden';
  }
 }
}
export function render(map,candidates,className){
 if(globalThis.AtlasPerformanceController?.labelsSuppressed||globalThis.AtlasRenderPipeline&&!globalThis.AtlasRenderPipeline.labelsReady)return [];
 const settings=getSettings(),large=settings.labelSize==='large';candidates=candidates.filter(item=>item.countryLabel?settings.countryNames:settings.placeNames);
 measure??=document.createElement('canvas').getContext('2d');
 // On the globe, places on the far side, or near its edge where they project poorly, are left out.
 if(map.getProjection?.()?.type==='globe'){const c=map.getCenter(),r=Math.PI/180;candidates=candidates.filter(({center:[x,y]})=>Math.sin(y*r)*Math.sin(c.lat*r)+Math.cos(y*r)*Math.cos(c.lat*r)*Math.cos((x-c.lng)*r)>Math.cos(65*r));}
 const items=candidates.sort((a,b)=>Number(!!b.selected)-Number(!!a.selected)||(b.priority||0)-(a.priority||0)||String(a.id).localeCompare(String(b.id))).map(item=>{
  const point=map.project(item.center),font=i=>(item.selected&&!i?'600 ':'')+(large?(i?'16px Arial':'18px Arial'):(i?'14px Arial':'16px Arial'));
  let lines=item.lines||labelLines(item.en,item.local,item.countryLabel?settings.countryLanguage:language,item.district);
  let w=Math.max(...lines.map((line,i)=>textWidth(font(i),line)));
  if(item.className?.includes('fort-label'))w+=15;
  if(item.shortMapLabel&&item.shortMapLabel!==item.en){
   const container=map.getContainer(),height=lines.length*(large?24:21);
   const onScreen=point.x-w/2>=12&&point.x+w/2<=container.clientWidth-12&&point.y-height/2>=72&&point.y+height/2<=container.clientHeight-44;
   if(!onScreen||!labelFitsBoundary(map,item,point,w,height)){
    lines=[item.shortMapLabel];w=textWidth(font(0),item.shortMapLabel);
   }
  }
  const h=lines.length*(large?24:21);
  return {...item,lines,x:point.x,...(item.pointLabel?{pointX:point.x,pointY:point.y}:{}),y:item.pointLabel?point.y+pointLabelGap+h/2:point.y,w:w+4,h};
 }).filter(({x,y,w,h,pointX})=>{const {clientWidth:width,clientHeight:height}=map.getContainer();return (Number.isFinite(pointX)?pointX>=0&&pointX<=width:x-w/2>=12&&x+w/2<=width-12)&&y-h/2>=72&&y+h/2<=height-44;}).slice(0,LABEL_CANDIDATE_LIMIT);
 // Only separate the two Korean names when the projected text boxes would
 // collide. At world scale let normal collision handling take over.
 if(items[0]?.countryLabel){
  const north=items.find(i=>i.id==='KP'),south=items.find(i=>i.id==='KR');
  if(north&&south&&Math.abs(north.x-south.x)<(north.w+south.w)/2+14){
   const shift=Math.ceil(((north.h+south.h)/2+10-(south.y-north.y))/2);
   if(shift>0&&shift<=11){
    north.offsetY=-shift;south.offsetY=shift;
    north.y-=shift;south.y+=shift;
   }
  }
 }
 return placeLabels(items,map.getContainer().clientWidth,map.getContainer().clientHeight).map(item=>{
  const el=document.createElement('div');el.dataset.atlasPlace=String(item.id);el.className=item.className||className;if(item.onClick){el.setAttribute('role','button');el.tabIndex=0;el.onclick=e=>{e.stopPropagation();item.onClick();};el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();item.onClick();}};}el.classList.toggle('selected-label',!!item.selected);el.textContent=item.lines[0];
  if(item.countryLabel)contextLabels.get(map)?.push({item,element:el});
  else reserveLocalName(map,item);
  if(item.lang)el.lang=item.lang;
  for(const line of item.lines.slice(1)){const small=document.createElement('small');small.textContent=line;el.append(small);}
  const marker=new window.maplibregl.Marker({element:el,...(item.pointLabel?{anchor:'top',offset:[0,pointLabelGap]}:{anchor:'center',offset:[0,item.offsetY||0]})}).setLngLat(item.center),pipeline=globalThis.AtlasRenderPipeline;
  const add=()=>{
   marker.addTo(map); // MapLibre detaches the marker first, even on its initial add.
   if(globalThis.document?.documentElement?.hasAttribute('data-sheet')){
    screenLabels.set(el,item);
    checkScreenLabels();
   }
  };
  const remove=marker.remove?.bind(marker);
  let cancel;
  marker.remove=()=>{screenLabels.delete(el);cancel?.();return remove?.();};
  if(pipeline)cancel=pipeline.enqueueLabel(add);
  else add();
  return marker;
 });
}


// Country names use their own land anchors, independent of camera framing and loaded adapters.
export function countryLabelCandidates(active,allows=()=>true,centerLongitude){
 if(globalThis.AtlasCountries.countries[active]?.snapshot)return [];
 return globalThis.AtlasCountries.ids.filter(id=>id!==active&&allows(id)).flatMap(id=>globalThis.AtlasCountries.countries[id].labelPoints.map(label=>({...label,country:id,countryLabel:true,center:Number.isFinite(centerLongitude)?[label.center[0]+360*Math.round((centerLongitude-label.center[0])/360),label.center[1]]:label.center})));
}
export function createCountryLabels(map,{allows=()=>true}={}){
 let markers=[];
 const clear=()=>{markers.forEach(marker=>marker.remove());markers=[];contextLabels.delete(map);};
 return {clear,sync(active,include){
  clear();
  if(map.getContainer().clientWidth<=760)contextLabels.set(map,[]);
  const candidates=countryLabelCandidates(active,allows,map.getRenderWorldCopies?.()?map.getCenter().lng:undefined);markers=render(map,include?candidates.filter(include):candidates,'province-label');for(const marker of markers)marker.getElement().dataset.atlasCountryLabel='true';}};
}
