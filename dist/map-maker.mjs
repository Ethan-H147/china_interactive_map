import {colorLayerProfile,countryColorData,subdivisionColorLabels} from './region-color-data.mjs';
import {sceneLayers} from './map-scene.mjs';

// Prefer familiar local units over broad regions, entities or island groups.
// Parents without children (notably Brčko) remain individually paintable.
const detailed=new Set([
 'united-kingdom','bosnia-herzegovina','ireland','belgium','congo','palestine',
 'brunei','burundi','comoros','eswatini','malawi','rwanda','sierra-leone','togo','uganda'
]);
const palette=[
 ['Blue','#5384bd'],['Teal','#36978b'],['Green','#8bad65'],
 ['Gold','#efb94b'],['Orange','#e6864b'],['Red','#cd595b'],['Purple','#926ab6']
];
export function makerLevel(country){return detailed.has(country)?2:1;}
export function makerPaint(profile,colors,base){
 if(!colors.size)return base;
 const id=['to-string',['coalesce',['get','regionId'],['get',profile.id],'']];
 // Theme processing retints hex basemap colors. Preserve the chosen swatch.
 const entries=Array.from(colors,([key,hex])=>[key,'rgb('+hex.slice(1).match(/../g).map(v=>parseInt(v,16)).join(',')+')']);
 return ['match',id,...entries.flat(),base];
}
function element(tag,text){
 const node=document.createElement(tag);
 if(text)node.textContent=text;
 return node;
}
export function startMaker(map,host,country,select,sync,close){
 const level=makerLevel(country),atlas=host.makerAtlas(),canvas=map.getCanvas();
 const storageKey='atlas.map-maker.v1.'+country+'.'+level;
 const history=[],panel=element('div'),tools=element('div'),actions=element('div');
 let colors=new Map(),brush=palette[0][1],ready=false,closed=false,down,leafParents,restore;
 try{
  const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');
  colors=new Map(saved.filter(([id,hex])=>typeof id==='string'&&/^#[\da-f]{6}$/i.test(hex)));
 }catch{}
 panel.className='map-maker';tools.className='maker-palette';actions.className='maker-actions';
 const label=subdivisionColorLabels[country]?.[level-1]||countryColorData[country].levels||'Regions';
 const status=element('span',label);
 status.setAttribute('role','status');
 const button=(parent,name,action)=>{
  const b=element('button',name);b.type='button';b.onclick=action;parent.append(b);return b;
 };
 const swatches=palette.map(([name,hex])=>{
  const b=button(tools,'',()=>choose(hex));b.style.backgroundColor=hex;
  b.title=name;b.setAttribute('aria-label',name);return b;
 });
 const picker=element('input');picker.type='color';picker.value='#36475b';
 picker.title='Custom color';picker.setAttribute('aria-label',picker.title);
 picker.oninput=()=>pick(picker.value);picker.onchange=()=>choose(picker.value);
 tools.append(picker);
 const erase=button(actions,'Eraser',()=>choose(null));
 const undo=button(actions,'Undo',()=>{colors=history.pop();save();});
 const clear=button(actions,'Clear',()=>change(new Map()));
 function choose(hex){pick(hex);window.AtlasSheet?.collapse();}
 function pick(hex){
  brush=hex;
  swatches.forEach((b,i)=>b.setAttribute('aria-pressed',String(hex===palette[i][1])));
  picker.classList.toggle('chosen',!!hex&&!palette.some(([,color])=>color===hex));
  erase.setAttribute('aria-pressed',String(!hex));
 }
 function update(){undo.disabled=!history.length;clear.disabled=!colors.size;}
 function save(){
  try{localStorage.setItem(storageKey,JSON.stringify([...colors]));}
  catch{status.textContent=label+' (unsaved)';}
  update();sync();
 }
 function change(next){
  history.push(colors);if(history.length>100)history.shift();
  colors=next;save();
 }
 panel.append(status,tools,actions);select.after(panel);pick(brush);update();
 const container=map.getContainer();
 function press(event){down=[event.clientX,event.clientY];}
 function paint(event){
  if(event.target!==canvas||panel.getClientRects().length===0)return;
  event.stopPropagation();
  if(!ready||!down||Math.hypot(event.clientX-down[0],event.clientY-down[1])>5)return;
  const box=canvas.getBoundingClientRect();
  const point=[(event.clientX-box.left)*canvas.clientWidth/box.width,(event.clientY-box.top)*canvas.clientHeight/box.height];
  const layers=sceneLayers(map).filter(layer=>layer.layout?.visibility!=='none'&&colorLayerProfile(layer,country)?.level<=level).map(l=>l.id);
  const hits=map.queryRenderedFeatures(point,{layers});
  const hit=hits.find(f=>colorLayerProfile(f.layer,country)?.level===level)||hits[0];
  if(!hit)return;
  const profile=colorLayerProfile(hit.layer,country),p=hit.properties;
  const id=String(p.regionId??p[profile.id]??'');
  if(!id||profile.level<level&&!leafParents?.has(id)||brush===(colors.get(id)??null))return;
  const next=new Map(colors);if(brush)next.set(id,brush);else next.delete(id);
  change(next);
 }
 const modes=['mode-province','mode-prefecture','mode-third'].map(id=>document.getElementById(id)).filter(Boolean);
 const settings=select.closest('section');
 const visibility=new MutationObserver(()=>{if(settings.hidden)close();});
 visibility.observe(settings,{attributes:true,attributeFilter:['hidden']});
 function stop(){
  closed=true;
  visibility.disconnect();
  container.removeEventListener('click',paint,true);canvas.removeEventListener('pointerdown',press);
  for(const mode of modes)mode.removeEventListener('click',close,true);
  panel.remove();canvas.classList.remove('maker-active');
  restore?.();
  atlas?.releaseMaker?.();
 }
 async function begin(){
  panel.setAttribute('aria-busy','true');
  try{
   if(!atlas?.prepareMaker)restore=host.selectFirstLevel();
   for(const mode of modes)mode.addEventListener('click',close,true);
   if(atlas?.prepareMaker)leafParents=await atlas.prepareMaker(level);
   if(closed)return;
   ready=true;sync();
  }catch{
   if(!closed){status.textContent='Boundaries unavailable';tools.hidden=actions.hidden=true;}
  }finally{panel.removeAttribute('aria-busy');}
 }
 canvas.classList.add('maker-active');
 canvas.addEventListener('pointerdown',press);container.addEventListener('click',paint,true);
 return {level,get colors(){return colors;},begin,stop};
}
