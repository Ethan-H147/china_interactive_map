import {createPlacePronunciation} from './place-pronunciation.mjs';
import {bilingualText} from './inline-typography.mjs';
let sharedSearch;
import {createPlaceSearch} from './place-search.mjs';
import {createSubdivisionScope} from './scoped-country.mjs';
import {wireKoreaInfo} from './korea-info.mjs';
import {matchesKoreanSearch,koreanNameAliases} from './korean-names.mjs';
import {setSubdivisionHeading,setRegionBreadcrumb,setPlaceArticle,wikipediaLookup} from './country-page.mjs';
import {koreaComparisonProfile} from './compare.mjs';
import {koreaPanel} from './korea-panel.mjs';
import {createElectionView} from './elections.mjs';
import {koreaElections} from './korea-elections.mjs';
import {configureMapViewPicker,clearMapViewPicker,hideMapViewPicker} from './map-view-picker.mjs';
import {createHistoricBorders} from './historic-borders.mjs';
import {createHistoricView} from './historic-view.mjs';
import {koreaHistory} from './korea-history.mjs';
import {adaptiveOpacity,lineSourceOptions,internationalLineSourceOptions,addInternationalBorder,setLayerVisible} from './adaptive-lines.mjs';
export function createKoreaAtlas(map,host){
 const maplibre=window.maplibregl,home=[[124,33],[131.9,43.1]],countryNames={KP:'North Korea',KR:'South Korea'};
 const template=document.createElement('template');template.innerHTML=koreaPanel;
 const sidebar=template.content.querySelector('aside'),dialogs=template.content.querySelectorAll('dialog');
 document.querySelector('.workspace').insertBefore(sidebar,document.getElementById('map-shell'));document.body.append(...dialogs);
 const info=wireKoreaInfo();
 const $=id=>document.getElementById('k-'+id)||document.getElementById(id);
 const pronunciation=createPlacePronunciation({country:'korea',id:'k-pronunciation',heading:$('selection-name'),local:$('selection-chinese')});
let data,ready=false,active=false,loading=null,selected=null,hovered=null,mode=1,scope='',labels=[],view='';
const index=new Map();
 const subdivisionScope=createSubdivisionScope(map,'korea',{isMoving:()=>host.isMoving?.(),changed(){if(ready){if(selected)state(selected,{selected:true});syncLayers();}}});
const sourceUrls=[];
// Elections map view: the shared election dock, with South and North Korea as its two electorates.
const electionCard=()=>{const p=selected?.properties;elections.renderState($('election-card'),p?.level===2?index.get(p.parent)?.properties:p);};
const elections=createElectionView(map,{country:'korea',base:'data/korea/elections/',config:koreaElections,onDataset:id=>{if(scope!==id){scope=id;$('country').value=scope;listRegions();reset();}},onChange:()=>{elections.renderSummary($('election-summary'));electionCard();}});
// Historical snapshot: the header button replaces the present-day map with Samhan or Joseon.
const historicBorders=createHistoricBorders(map,{country:'korea',base:'data/korea/',file:koreaHistory.file});
const history=createHistoricView(map,{country:'korea',base:'data/korea/',config:koreaHistory,borders:historicBorders,fill:'#d8e2ee',onError:()=>{$('status').textContent='This snapshot could not load. Try again.';$('status').hidden=false;},onChange:()=>{history.renderSummary($('history-summary'));historyUnit();updateLabels();}});
// A historical unit fills the shared selection heading and card in place of a present-day place.
const presentOnly=['subdivisions','selection-meta','compare-place','election-card','breadcrumb-region'];
function historyUnit(){
 if(history.active)pronunciation.clear();
 history.renderState($('history-card'));
 const record=history.active&&history.datedRecord;
 if(!record){if(history.active&&!selected){$('tab-explore').hidden=true;panel('layers');}return;}
 const {unit}=record,flag=koreaHistory.flag(unit);
 state(selected,{selected:false});selected=null;
 $('selection-kind').textContent=record.kind.toUpperCase();$('selection-name').textContent=unit.name;$('selection-name').classList.toggle('long-name',unit.name.length>28);
 $('selection-chinese').textContent=unit.ko;$('selection-chinese').classList.toggle('has-hanja',!!unit.hanja);$('selection-hanja').hidden=!unit.hanja;$('selection-hanja-name').textContent=unit.hanja||'';
 $('selection-country').textContent=record.period;
 $('selection-flag').hidden=!flag;if(flag){$('selection-flag').src=flag;$('selection-flag').alt='Flag of '+record.period;}
 for(const id of presentOnly)$(id).hidden=true;
 $('tab-explore').hidden=false;panel('explore');
}
// Present-day scope and region pickers, flag and comparison leave with the present-day map.
function presentControls(shown){for(const id of ['country','province'])$(id).hidden=$(id).previousElementSibling.hidden=!shown;if(shown){$('selection-flag').hidden=false;$('compare-place').hidden=false;}}
const fitUnit=bounds=>{if(bounds)fit(bounds,8);};
const syncHistoryButton=()=>{const button=document.getElementById('historical-snapshot');if(active&&button)button.textContent=history.active?'Present day':'Historical snapshot';};
function setHistory(on){
 if(on)pronunciation.clear();
 if(on===history.active)return;
presentControls(!on);
 if(on){if(view)setView('');scope='';$('country').value='';listRegions();reset();setMode(1);hideMapViewPicker('korea');// Labels wait for the snapshot's first frame.
 history.enter().then(()=>{if(history.active)map.once('idle',updateLabels);}).catch(()=>{if(history.active){$('status').textContent='Historical boundaries could not load.';$('status').hidden=false;}});}
 else{history.leave();$('status').hidden=true;syncView();reset();}
 history.renderSummary($('history-summary'));history.renderState($('history-card'));syncHistoryButton();syncLayers();
}
addEventListener('atlas-history-toggle',()=>{if(active&&ready&&!host.isBusy())setHistory(!history.active);});
function syncView(){configureMapViewPicker({country:'korea',value:view||'administrative',options:[{value:'administrative',label:'Administrative'},{value:'elections',label:'Elections'}],onChange:setView});}
function setView(value){
 const next=value==='elections'?'elections':'';if(next===view)return syncView();view=next;syncView();
 if(view){setMode(1);elections.setDataset(scope==='KP'?'KP':'KR');elections.enter().catch(error=>{console.warn('Election results:',error.message);if(view){$('status').textContent='Election results could not load.';$('status').hidden=false;}});}
 else{elections.leave();elections.renderSummary($('election-summary'));electionCard();}
}
function showLayer(id,visible){setLayerVisible(map,id,visible);}
const nativeName=p=>p.ko+(p.hanja?' · '+p.hanja:'');
const state=(f,value)=>{if(f){const source=f.properties.level===1?'korea-first':'korea-second';for(const id of [source,source+'-selection-edges'])window.AtlasMotion.setFeatureState(map,{source:id,id:f.properties.id},value);}};
function controls(){host.controls();}
function clearHover(){state(hovered,{hover:false});hovered=null;map.getCanvas().style.cursor='';}
function fit(bounds=home,maxZoom=11,camera={}){return host.fit(bounds,maxZoom,camera);}
function scopeBounds(){if(!scope)return home;return boundsOf(data.first.features.filter(f=>f.properties.country===scope));}
function boundsOf(features){const b=new maplibre.LngLatBounds();features.forEach(f=>{b.extend(f.properties.bounds[0]);b.extend(f.properties.bounds[1]);});return b;}
function panel(name){if(name!=='explore')pronunciation.stop();const target=$(name+'-panel');for(const section of sidebar.querySelectorAll('.sidebar-scroll > section'))section.hidden=section!==target;for(const tab of sidebar.querySelectorAll('.panel-tabs button'))tab.setAttribute('aria-pressed',String(tab.getAttribute('aria-controls')===target.id));}
function setMode(value,automatic=false){if(automatic&&$('mode-lock')?.getAttribute?.('aria-pressed')==='true')value=$('mode-province').getAttribute('aria-pressed')==='true'?1:2;mode=value;$('mode-province').setAttribute('aria-pressed',String(value===1));$('mode-prefecture').setAttribute('aria-pressed',String(value===2));$('map-hint').textContent=value===1?'Select a province or city':'Select a city, county or district';clearHover();syncLayers();}
function reset(camera={}){pronunciation.clear();if(host.isBusy()||!ready)return;state(selected,{selected:false});selected=null;if(history.datedSelection)history.selectDated('');$('tab-explore').hidden=true;panel('layers');electionCard();history.renderState($('history-card'));$('breadcrumb-region').hidden=!scope;$('breadcrumb-region').textContent=scope?countryNames[scope]:'';$('province').value='';clearSearch();setMode(1,true);return fit(scopeBounds(),8,camera);}
function viewParent(camera={}){
 if(!active||host.isBusy()||!ready)return;
 if(selected){const parent=index.get(selected.properties.parent);return parent?select(parent,true,camera):reset(camera);}
 if(scope){scope='';$('country').value='';listRegions();return reset(camera);}
 return fit(home,8,camera);
}
function clearSearch(){$('search').value='';$('search-results').replaceChildren();$('search-results').hidden=true;}
function listRegions(){const select=$('province');select.replaceChildren(new Option('All regions',''));for(const c of ['KP','KR']){if(scope&&scope!==c)continue;const group=document.createElement('optgroup');group.label=countryNames[c];for(const f of data.first.features.filter(f=>f.properties.country===c).sort((a,b)=>a.properties.en.localeCompare(b.properties.en))){const option=new Option(f.properties.en+' · '+nativeName(f.properties),f.properties.id);bilingualText(option,option.textContent);group.append(option);};select.append(group);}}
async function select(f,shouldFit=true,camera={}){
 pronunciation.stop();
 if(!active||host.isBusy()||!ready)return;
 // In the snapshot, a present-day place found by search opens the historical unit there.
 if(history.active){const [lng,lat]=f.properties.center;fitUnit(history.pick(map.project([lng,lat]))?.bounds);clearSearch();return;}
 state(selected,{selected:false});selected=f;state(f,{selected:true});clearHover();clearSearch();
 const p=f.properties,parent=index.get(p.parent);scope=p.country;$('country').value=scope;listRegions();if(view)elections.setDataset(scope);electionCard();$('province').value=p.level===1?p.id:p.parent;window.AtlasStatistics.renderStatistics($('selection-meta'),'korea:'+p.id,undefined,{populationCard:true});
 $('selection-name').textContent=p.en;$('selection-name').classList.toggle('long-name',p.en.length>28);$('selection-chinese').textContent=p.ko;$('selection-kind').textContent=p.type.toUpperCase();$('selection-country').textContent=countryNames[p.country];
 // English articles normally use the city name alone, or translate -gun and -gu.
 let title=p.en.replace(/-si$/,'').replace(/-gun$/,' County').replace(/-gu$/,' District');
 if(p.type.endsWith('Province'))title+=' Province';
 if(parent&&/^(Jung|Dong|Seo|Nam|Buk)-gu$/.test(p.en))title+=', '+parent.properties.en;
 const gangwon=p.id==='KR-51'||p.id==='KP-356535';
 if(gangwon)title+=p.country==='KR'?', South Korea':', North Korea';
 setPlaceArticle($('selection-name'),gangwon?'https://en.wikipedia.org/wiki/'+title.replaceAll(' ','_'):wikipediaLookup('en',title));
 pronunciation.set(p.id);
 $('selection-hanja').hidden=!p.hanja;$('selection-hanja-name').textContent=p.hanja||'';$('selection-chinese').classList.toggle('has-hanja',!!p.hanja);
 if(gangwon){
  const url='https://ko.wikipedia.org/wiki/'+encodeURIComponent(p.country==='KR'?'강원특별자치도':'강원도_(조선민주주의인민공화국)');
  setPlaceArticle($('selection-chinese'),url);
  setPlaceArticle($('selection-hanja-name'),url);
 }
 $('selection-flag').src='vendor/flag-'+p.country.toLowerCase()+'.svg';$('selection-flag').alt='Flag of '+countryNames[p.country];
 const children=data.second.features.filter(f=>f.properties.parent===p.id).sort((a,b)=>a.properties.en.localeCompare(b.properties.en));
 $('subdivisions').hidden=!children.length;setSubdivisionHeading($('subdivisions-title'),'Subdivisions',children.length);$('region-list').replaceChildren();
 for(const child of children){const b=document.createElement('button');b.type='button';b.dataset.nav='';const en=document.createElement('span'),ko=document.createElement('small');en.textContent=child.properties.en;ko.textContent=child.properties.ko;ko.lang='ko';b.append(en,ko);if(child.properties.hanja){const h=document.createElement('small');h.lang='ko-Hani';h.textContent=child.properties.hanja;b.append(h);}b.onclick=()=>select(child);$('region-list').append(b);}
 $('tab-explore').hidden=false;panel('explore');setRegionBreadcrumb(f,r=>index.get(r.properties.parent),r=>r.properties.en,select);$('prefecture-layer').checked=true;syncLayers();setMode(view||history.active?1:2,true);sidebar.querySelector('.sidebar-scroll').scrollTop=0;const moving=shouldFit?fit(p.bounds,p.level===1?11:13,camera):null;await subdivisionScope.ensure(mode===2?(p.level===1?p.id:p.parent):null);if(selected!==f||!active)return;return moving||Promise.resolve();
}
function syncLayers(){
 if(!ready)return;
 const parent=mode===2&&selected?(selected.properties.level===1?selected.properties.id:selected.properties.parent):null;
 subdivisionScope.ensure(parent).catch(error=>console.warn('Subdivision boundaries:',error.message));
 for(const id of layerIds){
  const enabled=id==='korea-first-lines'?$('province-layer').checked:id.includes('-second-')?$('prefecture-layer').checked:true;
  showLayer(id,active&&enabled&&(!id.includes('-second-')||!!parent&&subdivisionScope.loaded===parent)&&(!history.active||id==='korea-first-fill'));
 }
 updateLabels();
}
let labelFrame;
function updateLabels(){
  if(globalThis.AtlasRenderPipeline&&!globalThis.AtlasRenderPipeline.labelsReady)return;
 if(labelFrame!==undefined)return;
 labelFrame=requestAnimationFrame(()=>{labelFrame=undefined;renderLabels();});
}
function renderLabels(){
 if(!active||!ready||host.isBusy()||host.isMoving?.())return;labels.forEach(m=>m.remove());labels=[];if(!$('label-layer').checked)return;
 if(history.active){labels=window.AtlasLabels.render(map,history.unitLabels()||[],'korea-marker');return;}
 const parent=selected&&(selected.properties.level===1?selected.properties.id:selected.properties.parent);
 const candidates=parent&&mode===2&&$('prefecture-layer').checked?data.second.features.filter(f=>f.properties.parent===parent):data.first.features;
 const visible=selected&&!candidates.includes(selected)?[selected,...candidates]:candidates;
 labels=window.AtlasLabels.render(map,visible.filter(f=>f.properties.center).map(f=>({id:f.properties.id,center:f.properties.center,en:f.properties.en,local:f.properties.ko,selected:f===selected})),'korea-marker');

}
function picked(point){const layers=mode===2&&$('prefecture-layer').checked?['korea-second-fill','korea-first-fill']:['korea-first-fill'];const hits=window.AtlasMotion.queryRegions(map,point,{layers});for(const id of layers){const hit=hits.find(f=>f.layer.id===id);if(hit)return index.get(hit.properties.id);}}
map.on('click',event=>{if(!active||!ready||host.isBusy())return;
 // The snapshot's unit under the click is selected.
 if(history.active){fitUnit(history.pick(event.point)?.bounds);return;}
 // Gwangju in the Elections view: its own unit, within Jeonnam–Gwangju.
 const unit=view?elections.pick(event.point):null;if(unit){const f=index.get(unit.place);if(f)select(f,false).then(()=>{if(active&&selected===f)fit(unit.bounds,11);});return;}
 const f=picked(event.point);if(f)select(f);});

map.on('movestart',clearHover);map.on('moveend',updateLabels);map.on('resize',updateLabels);map.getCanvas().addEventListener('mouseleave',clearHover);
$('search').addEventListener('input',()=>{const q=$('search').value.trim().toLowerCase(),box=$('search-results');box.replaceChildren();box.hidden=!q;if(!q)return;const matches=(sharedSearch??=createPlaceSearch([...index.values()].map(f=>({...f.properties,local:nativeName(f.properties),aliases:[...(f.properties.aliases||[]),...koreanNameAliases({en:f.properties.en,zh:nativeName(f.properties),code:f.properties.id})],feature:f}))))(q).map(r=>r.feature);for(const f of matches){const b=document.createElement('button');b.className='search-result';b.dataset.nav='';const strong=document.createElement('strong'),small=document.createElement('small');bilingualText(strong,f.properties.en+' · '+nativeName(f.properties));small.textContent=f.properties.type+' · '+(index.get(f.properties.parent)?.properties.en||countryNames[f.properties.country]);b.append(strong,small);b.onclick=()=>select(f);box.append(b);}if(!matches.length){const p=document.createElement('p');p.textContent='No matching places.';box.append(p);}});
$('search').onkeydown=event=>{if(event.isComposing)return;const box=$('search-results');if(event.key==='Enter'&&!box.hidden){event.preventDefault();box.querySelector('button')?.click();}if(event.key==='Escape')box.hidden=true;};
$('country').onchange=()=>{scope=$('country').value;listRegions();reset();if(view&&scope)elections.setDataset(scope);};$('province').onchange=()=>{$('province').value?select(index.get($('province').value)):reset();};
for(const id of ['province-layer','prefecture-layer','label-layer'])$(id).onchange=syncLayers;
$('compare-open').onclick=()=>host.comparison?.open(undefined,'korea');$('compare-place').onclick=()=>host.comparison?.open(selected?.properties.id,'korea');
$('selection-reset').onclick=()=>{scope='';$('country').value='';listRegions();reset();};
$('tab-explore').onclick=()=>panel('explore');$('tab-layers').onclick=()=>panel('layers');$('tab-extra').onclick=()=>{panel('extra');clearSearch();window.AtlasSheet?.expand?.();};$('about-open').onclick=()=>$('about').showModal();$('about-close').onclick=()=>$('about').close();

let preparedPromise;
 function preload(){
  if(!preparedPromise)preparedPromise=new Promise((resolve,reject)=>{const worker=new Worker(new URL('./korea-worker.mjs',import.meta.url),{type:'module'});worker.onmessage=event=>{worker.terminate();event.data.error?reject(new Error(event.data.error)):resolve(event.data.result);};worker.onerror=event=>{worker.terminate();reject(new Error(event.message||'Korea preparation failed'));};}).catch(error=>{preparedPromise=null;throw error;});
  return preparedPromise;
 }
async function ensureData(){
 if(ready)return;if(loading)return loading;
 loading=(async()=>{
 const prepared=await preload();
 data=prepared.metadata;
 const sourceData=id=>{const url=URL.createObjectURL(prepared.sources[id]);sourceUrls.push(url);return url;};
 const options={type:'geojson',tolerance:.375,maxzoom:18,buffer:128,promoteId:'id',attribution:'<a href="https://sgis.kostat.go.kr" target="_blank" rel="noopener">Statistics Korea SGIS</a> · <a href="https://github.com/vuski/admdongkor" target="_blank" rel="noopener">vuski/admdongkor</a>'};
 for(const level of ['first','second']){for(const f of data[level].features)index.set(f.properties.id,f);map.addSource('korea-'+level,{...options,data:sourceData('korea-'+level)});map.addSource('korea-'+level+'-selection-edges',{...options,...lineSourceOptions,data:sourceData('korea-'+level+'-selection-edges')});}
 for(const id of ['first','second','countries'])map.addSource('korea-'+id+'-edges',{...(id==='countries'?internationalLineSourceOptions:lineSourceOptions),data:sourceData('korea-'+id+'-edges')});
 // The selected district keeps its translucent blue rather than the shared opaque selection fill.
 for(const level of ['first','second']){map.addLayer({id:'korea-'+level+'-fill',type:'fill',metadata:{atlas:{preserveSelectionOpacity:true}},layout:{visibility:'none'},source:'korea-'+level,paint:{'fill-color':['case',['boolean',['feature-state','selected'],false],level==='first'?'#b9cfe5':'#235a91',['boolean',['feature-state','hover'],false],'#b4c9df',['match',['get','country'],'KP','#dce5ef','#e7edf5']],'fill-opacity':level==='first'?1:['case',['boolean',['feature-state','selected'],false],.45,['boolean',['feature-state','hover'],false],.4,.01],'fill-antialias':false}});}
 for(const level of ['second','first'])map.addLayer({id:'korea-'+level+'-lines',type:'line',source:'korea-'+level+'-edges',paint:{'line-color':level==='second'?'#9aafc3':'#587694','line-width':['interpolate',['linear'],['zoom'],4,level==='second'?.4:.65,8,level==='second'?.65:level==='first'?1.15:1.25],'line-opacity':adaptiveOpacity(level==='second'?.8:1)},layout:{visibility:'none','line-join':'round','line-cap':'round'}});
 addInternationalBorder(map,'korea-countries-lines','korea-countries-edges',{visibility:'none'});
 for(const level of ['first','second'])map.addLayer({id:'korea-'+level+'-selected',metadata:{atlas:{role:'selection'}},type:'line',layout:{visibility:'none','line-join':'round','line-cap':'round'},source:'korea-'+level+'-selection-edges',paint:{'line-color':'#b73945','line-width':1.8,'line-opacity':adaptiveOpacity(['case',['boolean',['feature-state','selected'],false],1,0])}});

 for(const id of layerIds)showLayer(id,false);
 listRegions();

 host.comparison?.register('korea',koreaComparisonProfile([...index.values()].map(f=>f.properties)));ready=true;controls();
 })().catch(error=>{for(const id of layerIds)if(map.getLayer(id))map.removeLayer(id);for(const id of ['korea-first','korea-second','korea-first-selection-edges','korea-second-selection-edges','korea-first-edges','korea-second-edges','korea-countries-edges'])if(map.getSource(id))map.removeSource(id);sourceUrls.splice(0).forEach(url=>URL.revokeObjectURL(url));index.clear();loading=null;throw error;});return loading;
}
const layerIds=['korea-first-fill','korea-second-fill','korea-second-lines','korea-first-lines','korea-countries-lines','korea-first-selected','korea-second-selected'];
function leave(){pronunciation.clear();if(view)setView('');if(history.active){history.leave();presentControls(true);}clearMapViewPicker('korea');subdivisionScope.clear();info.close();active=false;sidebar.hidden=true;labels.forEach(m=>m.remove());labels=[];clearHover();for(const id of layerIds)showLayer(id,false);}
async function enter(shouldFit=true){
 if(host.isBusy())return;active=true;sidebar.hidden=false;scope='';state(selected,{selected:false});selected=null;mode=1;panel('layers');$('country').value='';$('tab-explore').hidden=true;
 $('home').textContent='Korea';$('mode-province').textContent='First level';$('mode-prefecture').textContent='Second level';$('breadcrumb-region').hidden=true;setMode(1,true);
 $('status').hidden=ready;$('status').textContent='Loading Korea boundaries…';controls();
 try{await ensureData();if(!active)return;syncView();syncLayers();$('status').hidden=true;if(shouldFit)await fit(home,8);updateLabels();controls();}
 catch(error){console.error(error);if(host.isBusy())await new Promise(resolve=>map.once('moveend',resolve));host.returnToChina();}
}
window.addEventListener('pagehide',event=>{if(!event.persisted)sourceUrls.forEach(url=>URL.revokeObjectURL(url));});
return {quizMap:{sidebar,records:()=>[...index.values()].map(f=>({...f.properties,local:nativeName(f.properties)})),fillLayers:()=>['korea-first-fill'],lineLayers:()=>['korea-first-lines','korea-countries-lines'],capture:()=>({id:selected?.properties.id,scope,mode}),async begin(){pronunciation.clear();if(view)setView('');setHistory(false);scope='';$('country').value='';state(selected,{selected:false});selected=null;subdivisionScope.clear();setMode(1);},async restore(saved){scope=saved.scope;$('country').value=scope;listRegions();if(saved.id)await select(index.get(saved.id),false);setMode(saved.mode);}},unload(){pronunciation.clear();elections.dispose();history.dispose();historicBorders.dispose();subdivisionScope.clear();info.close();for(const id of layerIds)if(map.getLayer(id))map.removeLayer(id);for(const id of ['korea-first','korea-second','korea-first-selection-edges','korea-second-selection-edges','korea-first-edges','korea-second-edges','korea-countries-edges'])if(map.getSource(id))map.removeSource(id);sourceUrls.splice(0).forEach(url=>URL.revokeObjectURL(url));index.clear();sharedSearch=null;data=undefined;preparedPromise=loading=null;ready=false;selected=hovered=null;$('province').replaceChildren(new Option('All Korea',''));$('search-results').replaceChildren();},hoverAt(point,id){if(!active||!ready||host.isBusy())return;if(history.active&&!id)return history.hoverAt(point);const r=id?index.get(id):picked(point);return r?{...r.properties,local:nativeName(r.properties)}:null;},deselect(){state(selected,{selected:false});selected=null;pronunciation?.clear();if(history.active&&history.datedSelection)history.selectDated('');history.renderState($('history-card'));electionCard();$('search').value='';$('search-results').hidden=true;$('tab-explore').hidden=true;panel('layers');document.getElementById('breadcrumb-region').hidden=true;document.getElementById('map-shell').dataset.selected='false';syncLayers();updateLabels();},getSelection:()=>selected?.properties.id||null,getScope:()=>scope,async restore(id,savedScope){scope=['KP','KR'].includes(savedScope)?savedScope:'';$('country').value=scope;listRegions();const f=index.get(id);if(f)await select(f,false);syncLayers();},sync:syncLayers,enter,leave,updateLabels,pauseLabels(){labels.forEach(label=>label.remove());labels=[];},preload,warm:ensureData,get active(){return active;},get ready(){return ready;},select,viewParent,home(){scope='';$('country').value='';listRegions();reset();},fit(){return fit(selected?.properties.bounds||scopeBounds());},setMode,random(){if(!ready||host.isBusy())return;const places=data.second.features.filter(f=>!scope||f.properties.country===scope);select(places[Math.floor(Math.random()*places.length)]);}};
}
