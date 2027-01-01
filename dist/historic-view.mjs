import {addDockCollapse} from './dock-collapse.mjs';
import {OTHER_LAND,createHistoricBorders,createHostLines,administrativeBorderPaint} from './historic-borders.mjs';
import {CHEVRON,DISPUTED,TERRITORY,holderLines} from './elections.mjs';
import {getMapScene} from './map-scene.mjs';
import {compactUrl} from './geo-pack.mjs';
import {appearancePaint} from './appearance-paint.mjs';
import {createHistoricalPosts} from './historical-posts.mjs';
// A historical snapshot of a country's first level, year by year, drawn by the shared historic
// borders (historic-borders.mjs). Standalone snapshots select dated units directly.
// The country supplies names, timelines and source information.

const UNORGANIZED='#f3eee2';
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const longDate=iso=>{const [y,m,d]=iso.split('-').map(Number);return d+' '+MONTHS[m-1]+' '+y;};
const el=(tag,className,text)=>{const n=document.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=text;return n;};
const count=(n,one,many)=>n+' '+(n===1?one:many);

// The same timeline can drive in-place snapshots or link to a detailed snapshot page.
export function buildHistoryDock({id,label,entries,yearText,onSelect,onResize}){
 const dock=el('section','election-dock history-dock');dock.id=id;dock.hidden=true;dock.setAttribute('aria-label',label);
  dock.innerHTML='<div class="election-head"><div class="election-year"><strong></strong><span></span></div><div class="election-tally history-tally"><div class="history-counts"></div><div class="election-needed"></div></div></div><div class="election-legend"></div><div class="election-timeline"><div class="election-strip" role="listbox" aria-label="Year"></div><div class="election-steps"><button type="button" class="election-step" data-step="-1" aria-label="Previous year">'+CHEVRON+'</button><button type="button" class="election-step" data-step="1" aria-label="Next year">'+CHEVRON+'</button></div></div>';
 const strip=dock.querySelector('.election-strip'),ticks=new Map();
 let current;
 const select=entry=>{if(entry.href)location.hash=entry.href;else onSelect(entry.year);};
 const step=delta=>{const i=entries.findIndex(entry=>entry.year===current);select(entries[Math.max(0,Math.min(entries.length-1,i+delta))]);};
 for(const button of dock.querySelectorAll('.election-step'))button.onclick=()=>step(+button.dataset.step);
 strip.onkeydown=event=>{const delta={ArrowLeft:-1,ArrowRight:1,Home:-Infinity,End:Infinity}[event.key];if(delta===undefined)return;event.preventDefault();step(delta);};
 for(const entry of entries){
  const tick=el(entry.href?'a':'button','election-tick'+(entry.href?' history-link':''));
  if(entry.href)tick.href=entry.href;else{tick.type='button';tick.onclick=()=>select(entry);}
  tick.setAttribute('role','option');tick.dataset.year=entry.year;
  tick.style.setProperty('--party',entry.changed?'#587694':'#b8c3d1');
  const text=yearText(entry.year);
  tick.setAttribute('aria-label',entry.name?text+', '+entry.name:text);
  tick.append(el('span','election-tick-year',text));if(entry.mark)tick.dataset.mark=text;
  tick.setAttribute('aria-selected','false');tick.tabIndex=-1;
  strip.append(tick);ticks.set(entry.year,tick);
 }
 addDockCollapse(dock,{label:'historical controls',onResize});
 document.getElementById('map-shell').append(dock);
 return {dock,showYear(year,focus=false){
  const previous=ticks.get(current),tick=ticks.get(year);
  if(previous&&previous!==tick){previous.setAttribute('aria-selected','false');previous.tabIndex=-1;}
  current=year;
  if(tick){
   tick.setAttribute('aria-selected','true');tick.tabIndex=0;
   tick.scrollIntoView?.({block:'nearest',inline:'center',behavior:focus?'smooth':'auto'});if(focus)tick.focus({preventScroll:true});
  }
  dock.querySelector('[data-step="-1"]').disabled=year===entries[0].year;
  dock.querySelector('[data-step="1"]').disabled=year===entries.at(-1).year;
 }};
}

export function createHistoricView(map,{country,base,config,borders:engine,fill,onError=()=>{},fillLayer=country+'-first-fill',hostFills=[fillLayer],selectionLayer=country+'-first-selection-fill',scene=getMapScene(map),controls=()=>null,onChange=()=>{},onContextChange=()=>{},onPlace=()=>{},onPostFocus=()=>{}}){
 let request=0,active=false,year,dock,applied=false,original,focus=null,selectedRecord=null,epoch=0;
 try{year=+localStorage.getItem(config.store)||null;}catch{}
 const neighbour=config.neighbour;
 const posts=config.posts&&createHistoricalPosts(map,country,config.posts);
 function syncPosts(){
  if(!posts)return;
  posts.sync(year);
  if(focus?.post&&!posts.get(focus.post))focus=null;
  posts.select(focus?.post);
 }
 function choosePost(id){
  const post=posts.get(id);
  if(!post)return;
  focus={post:id};
  posts.select(id);
  engine.outline(current(),null);
  onChange();
  return post.bounds;
 }
 function openPost(id){
  const bounds=choosePost(id);
  if(bounds)onPostFocus(bounds);
 }
 const context=neighbour&&!config.vectorTiles?createHistoricBorders(map,{country:neighbour.country,base:new URL('../'+neighbour.country+'/',new URL(base,document.baseURI)).href,file:'history/borders.bin',tag:'history-context',frontierLines:true,lineLayer:country+'-first-lines',scene}):null;
 let contextUnit=null,contextFrame=null,contextRequest=0;
 const hostLines=createHostLines(map,{country,scene,own:id=>engine.layers.has(id)||context?.layers.has(id)});
 const labelFaces=new Map();
 const detailId=country+'-history-municipal',providers=['country-border-previews','globe-overview-borders'],savedFilters=new Map();
 let detailFile=null,syncingFrontiers=false;
 function syncDetails(){
  const file=config.details&&current().detail;
  if(!file){if(map.getLayer(detailId))map.removeLayer(detailId);if(map.getSource(detailId))map.removeSource(detailId);detailFile=null;return;}
  const data='atlas-data://'+detailId+'?'+new URLSearchParams({url:new URL(compactUrl(base+file),document.baseURI).href,member:'boundaries'});
  if(!map.getSource(detailId))map.addSource(detailId,{type:'geojson',data,tolerance:.25});else if(detailFile!==file)map.getSource(detailId).setData(data);
  if(!map.getLayer(detailId))map.addLayer({id:detailId,type:'line',source:detailId,minzoom:6,metadata:{atlas:{role:'border'}},layout:{'line-join':'round','line-cap':'round'},paint:{...administrativeBorderPaint(map,country+'-first-lines',scene),'line-width':['interpolate',['linear'],['zoom'],6,.45,10,.8,14,1.1],'line-opacity':.6}});
  detailFile=file;
 }
 function syncControls(){
  if(!active||!applied)return;const visible=controls();
  if(config.reuseSources||config.vectorTiles){engine.syncControls(visible||{});return;}
  if(!visible)return;
  for(const id of engine.layers)if(map.getLayer(id)&&(/-(lines|frontiers|outer)$/.test(id)))map.setLayoutProperty(id,'visibility',visible.borders?'visible':'none');
  if(map.getLayer(detailId))map.setLayoutProperty(detailId,'visibility',visible.details?'visible':'none');
 }
 function syncFrontiers(){
  if(!active||!config.omitFrontiers||syncingFrontiers)return;syncingFrontiers=true;try{
  const spec=config.omitFrontiers(year);
  // Border packages also carry unnamed strokes and resolved frontier IDs.
  // A missing pair must not make the entire feature filter fail.
  const pair=['string',['get','pair'],['get','resolvedFrontier'],''];
  // The US and UK chronologies both span Oregon Country. Only the
  // western IBC sections cross it. Keep the eastern frontier visible.
  const sections=spec.ibcFrom?['all',['==',pair,'CAN-USA'],['>=',['number',['get','ibcSection'],0],spec.ibcFrom]]:false;
  const affected=spec.filter??(spec.country?['any',sections,
   ['==',['get','previewLayer'],country+'-international'],['==',['get','overviewOwner'],country],
   ['==',['slice',pair,0,3],spec.country],['==',['slice',pair,4,7],spec.country],
   ['in',pair,['literal',spec.pairs||[]]]
  ]:sections);
  for(const id of providers){if(!map.getLayer(id))continue;const now=map.getFilter(id),previous=savedFilters.get(id),same=JSON.stringify(now)===JSON.stringify(previous?.applied),base=previous&&same?previous.base:now;
   const applied=affected===false?base:['all',...(base?[base]:[]),['!',affected]];
   if(JSON.stringify(now)!==JSON.stringify(applied))map.setFilter(id,applied);savedFilters.set(id,{base,applied});
  }
  }finally{syncingFrontiers=false;}
 }
 const years=()=>Object.keys(engine.data.years).map(Number);
 const snapshot=()=>engine.data.years[year];
 const current=()=>engine.data.configs[snapshot().config];
 const pickConfig=()=>engine.data.sharedLand?current():undefined;

 // What a unit was: a state, a territory, land held jointly or by another country.
 function kind(unit){
  if(config.kind)return config.kind(unit);
  if(unit.name===neighbour?.name)return 'claims';
  if(unit.type==='Disputed'||unit.sovereign==='Contested')return 'disputed';
  if(unit.type==='Foreign'||unit.sovereign!=='US')return 'foreign';
  return unit.type==='State'||unit.type==='District of Columbia'?'state':unit.type==='Territory'?'territory':'unorganized';
 }
 // A config's own keys ([kind, label or label(year), colour]) replace the defaults.
 const COLORS=config.keys?Object.fromEntries(config.keys.map(([key,,color])=>[key,color])):{colony:'#e0e8da',claims:'#e9e3d8',state:fill,territory:TERRITORY,unorganized:UNORGANIZED,disputed:DISPUTED,foreign:OTHER_LAND},colorOf=unit=>current()?.file?appearancePaint({'fill-color':COLORS[kind(unit)]},{type:'fill'},scene?.satellite.visible?scene.satellite.opacity:0)['fill-color']:COLORS[kind(unit)];
 const KEYS=config.keys||[['state',config.names?'Province':'State'],['colony','Colony'],['claims','Colonial claims'],['territory','Territory'],['unorganized','Unorganized territory'],['disputed','Disputed'],['foreign','Another country']];
 // A config of separate periods (periods: true) names each with yearText and dateText, and has no year-to-year changes.
 const yearText=y=>config.yearText?.(y)??String(y),ofYear=value=>typeof value==='function'?value(year):value;
 // The host record a unit opens: its present-day state where the unit is one, otherwise the
 // present-day place that was clicked.
 const unitPlace=unit=>unit&&kind(unit)==='state'?unit.state:null;
 function currentUnit(){
  if(!active||!engine.data||!snapshot())return null;
  if(config.standalone){
   if(focus?.post)return posts.get(focus.post);
   const unit=focus?.face!=null?engine.unit(current(),focus.face):null;
   return unit?.selectionGroup?current().units.find(u=>u.id===unit.selectionGroup):unit;
  }
  if(focus?.face!=null)return engine.unit(current(),focus.face);
  const i=selectedRecord?current().partOf[selectedRecord]:undefined;return i>=0?current().units[i]:null;
 }

 function apply(){
  if(!active||!engine.data||!map.getLayer(fillLayer))return;
  if(config.reuseSources||config.vectorTiles){
   engine.draw(current(),colorOf,config.vectorTiles?COLORS:undefined);
   engine.outline(current(),focus?.post?null:currentUnit(),{highlight:true});
   applied=true;syncControls();syncFrontiers();labelFaces.clear();onContextChange();return;
  }
  // hostFills: every layer drawing the present-day first level; the snapshot draws above fillLayer.
  if(!applied)original=new Map(hostFills.filter(id=>map.getLayer(id)).map(id=>[id,scene?.basePaint(id,'fill-color')??map.getPaintProperty(id,'fill-color')]));
  const hostColors=config.reuseHostGeometry&&[...engine.data.hostFaces].flatMap(([face,id])=>{
   const unit=engine.unit(current(),face);
   return unit?[id,colorOf(unit)]:[];
  });
  for(const id of original.keys())map.setPaintProperty(id,'fill-color',
   id===fillLayer&&hostColors?.length?['match',['get','id'],...hostColors,OTHER_LAND]:OTHER_LAND);
  if(map.getLayer(selectionLayer))map.setPaintProperty(selectionLayer,'fill-opacity',0);
  engine.draw(current(),colorOf,fillLayer,{reuseHost:!!hostColors?.length});engine.outline(current(),currentUnit(),{highlight:true});
  hostLines({borders:true,selection:true,international:!config.standalone||!!config.frameOuter});syncDetails();syncFrontiers();applied=true;syncControls();
  if(config.replaceContextLabels){if(engine.data.sharedLand)labelFaces.clear();onContextChange();}
 }
 async function syncContext(){
  if(!context)return;
  const token=++contextRequest;
  if(year>neighbour.through){context.remove();contextUnit=null;return;}
  try{
   const data=await context.load();
   // The earliest Canadian frame supplies generalized context for earlier US dates.
   const dated=data.years[Math.max(year,Number(Object.keys(data.years)[0]))];
   const frame=data.configs[dated.config];
   if(!active||token!==contextRequest)return;
   contextFrame=frame;contextUnit=context.find(frame,neighbour.key)?.unit||null;
   context.draw(frame,()=>COLORS.claims,fillLayer,{visible:unit=>unit===contextUnit});
   onChange();
  }catch(error){if(active&&token===contextRequest)console.warn('Historical neighbour:',error.message);}
 }
 function restore(){
  contextRequest++;context?.remove();contextUnit=null;
  if(!applied)return;applied=false;engine.remove();
  if(config.reuseSources||config.vectorTiles){
   for(const [id,{base,applied}]of savedFilters)if(map.getLayer(id)&&JSON.stringify(map.getFilter(id))===JSON.stringify(applied))map.setFilter(id,base??null);savedFilters.clear();
   labelFaces.clear();onContextChange();return;
  }
  hostLines();
  if(map.getLayer(detailId))map.removeLayer(detailId);if(map.getSource(detailId))map.removeSource(detailId);detailFile=null;
  for(const [id,{base,applied}]of savedFilters)if(map.getLayer(id)&&JSON.stringify(map.getFilter(id))===JSON.stringify(applied))map.setFilter(id,base??null);savedFilters.clear();
  for(const [id,color] of original)if(map.getLayer(id))map.setPaintProperty(id,'fill-color',color);
  if(map.getLayer(selectionLayer))map.setPaintProperty(selectionLayer,'fill-opacity',1);
  if(config.replaceContextLabels){labelFaces.clear();onContextChange();}
 }

 let timeline;
 function buildDock(){
  let previous;
  const entries=years().map(y=>{const next=engine.data.years[y].config,changed=next!==previous;previous=next;return {year:y,changed,mark:config.labelTicks||!config.periods&&y%20===0};});
  entries.push(...(config.links||[]).map(link=>({...link,mark:config.labelTicks})));
  timeline=buildHistoryDock({id:country+'-history-dock',label:config.label,entries,yearText,onSelect:next=>setYear(next,true),onResize:insets});
  dock=timeline.dock;if(config.periods||config.spacedTicks)dock.dataset.periods='true';
 }
 function renderDock(focusTick=false){
  if(!dock)buildDock();
  const c=current(),kinds=c.units.map(kind),states=kinds.filter(k=>k==='state').length-c.units.filter(u=>u.type==='District of Columbia').length,territories=kinds.filter(k=>k==='territory').length;
  dock.querySelector('.election-year strong').textContent=yearText(year);dock.querySelector('.election-year span').textContent=config.dateText?.(year)??longDate(snapshot().date);
  const provinceCount=count(states,...(config.names||['state','states']));
  const districts=c.units.filter(u=>u.type==='Territorial district').length;
  const colonies=c.units.filter(u=>u.type==='Colony').length;
  const territorial=c.units.filter(u=>u.type==='Territory').length;
  const summary=config.counts?config.counts(c.units,c):config.standalone
   ? [states&&provinceCount,territorial&&count(territorial,'territory','territories'),districts&&count(districts,'district','districts'),!states&&colonies&&count(colonies,'colony','colonies')].filter(Boolean).join(', ')
   : provinceCount+(territories?', '+count(territories,'territory','territories'):'');
  dock.querySelector('.history-counts').textContent=summary;
  const changes=changesIn(year),changed=snapshot().config!==engine.data.years[year-1]?.config;
  dock.querySelector('.election-needed').textContent=config.changeText?.(year,changed)??(config.periods?'':changes.length?count(changes.length,'change','changes')+' this year':'No boundary changes this year');
  const legend=dock.querySelector('.election-legend');legend.replaceChildren();
  const key=(color,label)=>{const row=el('span','election-key'),swatch=el('i','election-swatch');swatch.style.background=color;row.append(swatch,el('span',undefined,label));legend.append(row);};
  for(const [kind,label] of KEYS)if(kinds.includes(kind)||kind==='claims'&&neighbour&&year<=neighbour.through)key(config.matchLegendPaint?appearancePaint({'fill-color':COLORS[kind]},{type:'fill'})['fill-color']:COLORS[kind],ofYear(label));
  // Land the source gives to no unit keeps the gray of other land.
  const unrecorded=ofYear(config.unrecorded);if(unrecorded&&c.face?.includes(-1))key(OTHER_LAND,unrecorded);
  timeline.showYear(year,focusTick);
 }
 async function setYear(next,focusTick=false){
  next=config.resolveYear?.(next)??next;
  const token=++request;
  if(!active||!engine.data?.years[next]||next===year)return;
  const nextConfig=engine.data.configs[engine.data.years[next].config],redraw=!applied||nextConfig!==current();
  // Preserve the exact detailed-coast hit before a bounded renderer releases
  // the previous year's sources. The focus may be on land finer than the mosaic.
  const capturedLocation=redraw&&config.standalone&&engine.data.coasts?.length?focus?.location:null;
  const capturedFace=capturedLocation?engine.pickLocation(capturedLocation,nextConfig):null;
  if(redraw&&engine.prepare){try{await engine.prepare(nextConfig);}catch{if(token===request&&active)onError();return;}if(token!==request||!active)return;}
  year=next;try{localStorage.setItem(config.store,String(year));}catch{}
  syncPosts();
  if(redraw){
   // A vector snapshot keeps the same cell IDs even when a selected
   // location is offscreen. Follow that cell without a second spatial hit.
   const location=config.standalone&&!config.vectorTiles&&focus?.location, coast=engine.data.coasts?.length;
   if(location&&coast)focus.face=location===capturedLocation?capturedFace:engine.pickLocation(location,pickConfig());
   apply();
   if(location&&!coast){focus.face=engine.pickLocation(location,pickConfig());engine.outline(current(),currentUnit(),{highlight:true});}
  }else syncFrontiers();
  // The picked place may belong to another state this year; the host follows it.
  if(!config.standalone&&focus?.face!=null){const place=unitPlace(engine.unit(current(),focus.face));if(place&&place!==focus.place){focus.place=place;onPlace(place);}}
  void syncContext();renderDock(focusTick);onChange();
 }

 // Boundary changes during a year: the source's dated changes and the changes of holder.
 function changesIn(y){
  // The source's first date only sets out the 1783 boundaries.
  if(config.periods)return [];
  if(engine.data.events)return engine.data.events[y]||[];
  const seen=new Set(),list=[],first=engine.data.versions.reduce((a,b)=>a.start<b.start?a:b).start;
  for(const v of engine.data.versions)if(+v.start.slice(0,4)===y&&v.start>first){const key=v.start+v.change;if(seen.has(key))continue;seen.add(key);list.push({date:v.start,name:v.name,text:v.change,citation:v.citation});}
  for(const event of config.events||[])if(+event.date.slice(0,4)===y)list.push(event);
  return list.sort((a,b)=>a.date.localeCompare(b.date));
 }
 function renderSummary(anchor){
  if(!anchor)return;anchor.replaceChildren();anchor.hidden=!active||!engine.data;if(anchor.hidden)return;
  anchor.append(el('h3',undefined,config.title(year)));
  const changes=changesIn(year);
  if(!changes.length){if(!config.periods)anchor.append(el('p','country-note',config.noChanges||'No state or territory boundary changed this year.'));}
  else{const list=el('ol','history-changes');for(const change of changes){const item=el('li');item.append(el('strong',undefined,(change.when||longDate(change.date))+(change.name?', '+change.name:'')),el('span',undefined,change.text));list.append(item);}anchor.append(list);}
  if(neighbour&&year<=neighbour.through)anchor.append(el('p','country-note',neighbour.note));
  if(config.coverage)anchor.append(el('p','country-note',ofYear(config.coverage)));
  anchor.append(sourceLink());
 }
 function sourceLink(){const a=el('a','election-source','Borders: '+ofYear(config.sourceName));a.href=ofYear(config.source);a.target='_blank';a.rel='noopener';return a;}
 function renderState(anchor,record){
  if(!anchor)return;anchor.replaceChildren();
  // The host's selection moved away from the place picked; or the host has picked the
  // present-day place under a click on a unit without a state of its own.
  if(!config.standalone&&focus&&focus.place!=null&&focus.place!==record?.id)focus=null;
  if(!config.standalone&&focus&&focus.place==null)focus.place=record?.id;
  selectedRecord=record?.level===1?record.id:null;if(applied)engine.outline(current(),focus?.post?null:currentUnit(),{highlight:true});
  const unit=currentUnit();
  anchor.hidden=!active||!engine.data||(config.standalone?!unit:!record||record.level!==1);if(anchor.hidden)return;
  if(focus?.post){
   const facts=el('dl','election-facts');
   facts.append(el('dt',undefined,'Period'),el('dd',undefined,unit.dates),
    el('dt',undefined,unit.military?'Garrison':unit.camp?'Expedition':'Company'),el('dd',undefined,unit.operator(year)));
   const link=el('a','election-source','Source');
   link.href=unit.source;link.target='_blank';link.rel='noopener';
   anchor.append(facts,el('p','country-note',unit.note),link);
   return;
  }
  if(!config.standalone)anchor.append(el('h3',undefined,unit?unit.name:config.outside));
  const local=!config.standalone&&unit&&config.localName?.(unit);
  if(local){const names=el('p','korean-name');names.lang='ko';names.append(el('span',undefined,local[0]));if(local[1]){const hanja=el('span','hanja-name',' '+local[1]);hanja.lang='ko-Hani';names.append(hanja);}anchor.append(names);}
  if(unit){
   if(config.provinceCards&&year>=1988){anchor.hidden=true;return;}
   // A neighbouring claim has its own version numbers, unrelated to the host's.
   const adjacent=neighbour&&unit.key===neighbour.key;
   const version=!adjacent&&unit.version&&engine.data.versions.find(v=>v.id===unit.version);
   if(!config.standalone)anchor.append(el('p','election-unit',config.kindLabel(unit,kind(unit))));
   const facts=el('dl','election-facts');
   // When the state or territory began, if after the source's first date, and when this boundary did.
   const first=config.standalone?engine.data.years[years()[0]].date:engine.data.versions.reduce((a,b)=>a.start<b.start?a:b).start,since=unit.since||(version&&engine.data.versions.filter(v=>v.key===version.key).reduce((a,b)=>a.start<b.start?a:b).start);
   if(!adjacent&&since>first)facts.append(el('dt',undefined,'Since'),el('dd',undefined,longDate(since)));
   if(version)facts.append(el('dt',undefined,'Boundary'),el('dd',undefined,longDate(version.start)+' to '+(version.end>=engine.data.source.lastDate?'present':longDate(version.end))));
   if(facts.childElementCount)anchor.append(facts);
   if(adjacent)anchor.append(el('p','country-note',neighbour.note));
   const note=config.describe(unit,kind(unit));if(note)anchor.append(el('p','country-note',note));
   if(version?.change)anchor.append(el('p','history-change',version.change+' '+version.citation));
   config.renderUnit?.(anchor,unit,year);
  }
  anchor.append(sourceLink());
 }

 function focusBounds(unit){
  if(!unit)return;
  return current().units.filter(part=>part.selectionGroup===unit.id).reduce(([[w,s],[e,n]],{bounds:[[x,y],[a,b]]})=>
   [[Math.min(w,x),Math.min(s,y)],[Math.max(e,a),Math.max(n,b)]],unit.bounds);
 }
 // A map click: the host record to select (null: the present-day place under the point) and
 // the unit's bounds.
 function pick(point){
  focus=null;if(!active||!engine.data||!snapshot())return null;
  const post=posts?.hit(point);
  if(post){openPost(post.id);return {standalone:true};}
  posts?.select(null);
  const face=engine.pick(point,pickConfig());
  if(config.standalone){if(face!=null)focus={face,location:map.unproject(point)};engine.outline(current(),currentUnit(),{highlight:true});onChange();return {standalone:true,bounds:focusBounds(currentUnit())};}
  if(face==null)return null;
  const unit=engine.unit(current(),face);focus={face,place:unitPlace(unit)};
  return {place:focus.place,bounds:unit?.bounds};
 }
 function unitLabels(){
  if(!active||!engine.data||!snapshot()||!current().units)return null;
  const shown=currentUnit();
  const units=contextUnit?[...current().units.filter(unit=>unit.name!==neighbour.name),contextUnit]:current().units;
  const labels=units.filter(unit=>!unit.selectionGroup).map(unit=>{const [[w,s],[e,n]]=unit.bounds;return {id:'history-'+unit.key,en:unit.name,center:unit.label,lines:config.labelLines?.(unit)??holderLines(unit),priority:Math.min(1,(e-w)*(n-s)/400),selected:unit===shown};});
  if(posts)labels.push(...posts.labels(openPost));
  return labels;
 }
 function hoverAt(point,id){
  if(!active||!engine.data)return undefined;
  const post=posts?.hit(point,id);
  if(post)return posts.overview(post);
  if(id)return;
  const face=engine.pick(point,pickConfig()),unit=face!=null&&engine.unit(current(),face);
  return unit?{id:'history-'+unit.key,en:unit.name,kind:config.kindLabel(unit,kind(unit)),...(engine.hoverIds?{hoverIds:engine.hoverIds(current(),unit)}:{})}:contextUnit&&context.unit(contextFrame,context.pick(point))===contextUnit?{id:'history-'+contextUnit.key,en:contextUnit.name,kind:'Colonial claim'}:null;
 }
 const appearance=()=>{
  if(!active||!engine.data||!snapshot())return;
  if(current()?.file||config.vectorTiles){apply();renderDock();onChange();}
  else if(config.matchLegendPaint)renderDock();
 };
 const insets=()=>dispatchEvent(new Event('atlas-map-insets'));
 return {
  get hasDetails(){return !!(active&&engine.data&&snapshot()&&current()?.detail);},get active(){return active;},get currentYear(){return year;},
  async enter(initialYear){
   active=true;const token=++epoch;await engine.load();if(!active||token!==epoch)return;
   initialYear=config.resolveYear?.(initialYear)??initialYear;year=config.resolveYear?.(year)??year;
   if(initialYear in engine.data.years)year=initialYear;
   else if(!(year in engine.data.years))year=config.defaultYear;
   if(engine.prepare)await engine.prepare(current());if(!active||token!==epoch)return;
   syncPosts();
   addEventListener('atlas-appearance-change',appearance);
   if(config.standalone||config.vectorTiles)window.AtlasRegionColorController?.suspend(true);
   apply();if(config.omitFrontiers)map.on('styledata',syncFrontiers);renderDock();dock.hidden=false;timeline.showYear(year);onChange();insets();void syncContext();
  },
  leave(){
   if(!active)return;
   active=false;
   epoch++;
   request++;
   focus=null;
   posts?.remove();
   removeEventListener('atlas-appearance-change',appearance);
   if(config.omitFrontiers)map.off('styledata',syncFrontiers);
   restore();
   if(config.releaseOnLeave){engine.dispose();context?.dispose();contextFrame=null;}
   if((config.standalone||config.vectorTiles)&&document.getElementById('map-shell')?.dataset.quiz!=='true')window.AtlasRegionColorController?.suspend(false);
   if(dock){dock.hidden=true;insets();}
  },
  apply,syncControls,renderSummary,renderState,pick,unitLabels,hoverAt,setYear,
  coversLabel(center){
   if(!config.replaceContextLabels||!active||!applied)return false;
   if(config.hideContextLabels)return engine.coversLabel(center);
   if(config.vectorTiles){const face=engine.pickLocation({lng:center[0],lat:center[1]},pickConfig());return face!=null&&!!engine.unit(current(),face);}
   const key=center.join(",");
   if(!labelFaces.has(key))labelFaces.set(key,engine.pickLocation({lng:center[0],lat:center[1]},pickConfig()));
   const face=labelFaces.get(key);
   return face!=null&&!!engine.unit(current(),face);
  },
  datedPoints(){return active&&engine.data&&snapshot()?current().points:undefined;},
  datedOptions(){return active&&engine.data&&snapshot()?current().units.filter(u=>!u.selectionGroup).concat(posts?.options()||[]):[];},
  get datedRecord(){const unit=currentUnit();return unit&&{name:unit.name,kind:config.kindLabel(unit,kind(unit)),unit,period:config.dateText?.(year)};},
  get datedSelection(){return currentUnit()?.id||'';},
  selectDated(id){
   if(posts?.get(id))return choosePost(id);
   posts?.select(null);
   const found=id?engine.find(current(),id):null,unit=found?.unit;
   focus=unit?{face:found.face,location:{lng:unit.label[0],lat:unit.label[1]}}:null;
   engine.outline(current(),currentUnit(),{highlight:true});onChange();return focusBounds(currentUnit());
  },
  dispose(){
   this.leave();
   context?.dispose();
   contextFrame=null;
   dock?.remove();
   dock=null;
   timeline=null;
  }
 };
}
