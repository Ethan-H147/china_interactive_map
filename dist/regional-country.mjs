import {createPlacePronunciation,hasPlacePronunciations} from './place-pronunciation.mjs';
import {createCityDots} from './argentina-city-dots.mjs';
import {sourceRegionIds,metricFill} from './region-color-data.mjs';
import {nameParts} from './inline-typography.mjs';
import {renderPlaceOverview} from './place-overview.mjs';
import {createRegionalCapitals} from './regional-capitals.mjs';
import {createFirstLevelQuiz} from './first-level-quiz.mjs';
import {renderRegionalNames} from './regional-names.mjs';
import {configureMapViewPicker,clearMapViewPicker,hideMapViewPicker} from './map-view-picker.mjs';
import {selectionLineSourceOptions} from './outline-detail.mjs';
import {renderAreaCodeCard} from './area-code-card.mjs';
import {renderZipCodeCard,renderMunicipalCard} from './us-place-cards.mjs';
import {createElectionView} from './elections.mjs';
import {usElections} from './us-elections.mjs';
import {createHistoricBorders} from './historic-borders.mjs';
import {createHistoricView} from './historic-view.mjs';
import {usHistory} from './us-history.mjs';
import {russiaHistory} from './russia-history.mjs';
import {ukHistory} from './uk-history.mjs';
import {brazilHistory,mexicoHistory} from './american-history.mjs';
// Election configs of regional countries with an Elections view (c.elections).
import {canadaHistory,canadaElections} from './canada-history.mjs';
const electionConfigs={'united-states':usElections,canada:canadaElections};
// Historical snapshot configs of regional countries with one (c.history), opened by the header's
// Historical snapshot button rather than the map-view dropdown.
const historyConfigs={'united-states':usHistory,canada:canadaHistory,brazil:brazilHistory,mexico:mexicoHistory,'united-kingdom':ukHistory,russia:russiaHistory};
import {createRegionalWater} from './regional-water.mjs';
import {backgroundLandColor} from './map-palette.mjs';
import {createMapResources} from './country-loader.mjs';
import {createContextSources} from './context-sources.mjs';
import {getMapScene} from './map-scene.mjs';
import {createSettlementBoundaries} from './settlement-boundaries.mjs';
import {renderPhoneCard} from './place-contact-card.mjs';
import {expandSettlementRecords,enrichPlaces,placeLines,settlementLabelLines,visibleSettlements,settlementFeatures,settlementDotLayers,settlementDotVisible,settlementStatistics} from './settlement-layer.mjs';
import {createCountryPage,setSubdivisionHeading,setRegionBreadcrumb,showCountryPanel,setPlaceArticle,wikipediaLookup,wikipediaArticle} from './country-page.mjs';
import {loadCompressed} from './korea-data.mjs';
import {addRegionalBoundarySources,addWorkerSource} from './geo-pack.mjs';
import {createPlaceSearch} from './place-search.mjs';
import {applySharedPlacePages,sharedPlacePage,sharedPlaceGeometry,uniquePlacePages} from './shared-place-pages.mjs';
import {addInternationalBorder,internationalBorderPaint,setLayerVisible,lineSourceOptions,internationalLineSourceOptions,regionalLineWidth as lineWidth,adaptiveOpacity} from './adaptive-lines.mjs';
import {renderStatistics,clearStatistics} from './statistics.mjs';
import {cameraSettled} from './interaction-policy.mjs';

// Non-official artwork stays opt-in, including inherited provincial flags.
const isOptionalFlag=flag=>!!flag&&(flag.visibility==='optional'||/unofficial|unverified|rendition/i.test([flag.status,flag.scope].filter(Boolean).join(' ')));

// Country layout, cards and rendering are shared; names,
// levels, flags, palette and data paths are supplied by the country config.
export async function addRegionalCountry(map,host,c){
 const mapScene=getMapScene(map),resources=createMapResources(map);map=resources.map;let sidebar,contexts;
 try{
 const {country,prefix,base}=c;
 const hasCountryProfile=!!c.countryStatistics&&c.countryProfile!==false;
 const viewDefinitions=[...(c.areaCodes?[{id:'area-codes',label:'Area codes',outlineLabel:'Area-code outlines',hint:'Choose a '+(c.areaCodeParentLabel||'state or territory')+', or search an area code.'}]:[]),...(c.thematicViews||[]),...(c.elections?[{id:'elections',label:'Elections',stateLevel:true}]:[]),...(c.history?[{id:'history',label:'Historical snapshot',stateLevel:true,hidden:true}]:[])],viewData=new Map(),hasViews=viewDefinitions.length>0;
 const themeLevel=()=>viewDefinitions.find(v=>v.id===theme)?.stateLevel?1:2;
 const levelLabels=[c.firstLabel,c.secondLabel,c.thirdLabel].filter(Boolean),maxLevel=levelLabels.length,toggleLevels=Math.min(maxLevel,c.toggleLevels||maxLevel),firstControls=maxLevel>1||!!c.firstLabel&&c.firstLabel!=='Country';
 // Levels up to `bundled` arrive together in all.bin; deeper levels load per parent.
 const bundled=c.loadAllSubdivisions?maxLevel:Math.min(maxLevel,c.bundledLevels||1),lazy=level=>level>bundled;
 const allowed=()=>!window.AtlasDev||window.AtlasDev.allows(country);
 const names=record=>c.names?.(record)||record;
 const edgeOptions={...lineSourceOptions,...(c.lineTolerance?{tolerance:c.lineTolerance}:{})};
 sidebar=createCountryPage({id:country+'-sidebar',label:'Explore '+c.name,classes:'sidebar regional-sidebar',prefix:prefix+'-',
  search:{id:prefix+'-search',label:c.searchLabel||'Find a region or subdivision',resultsId:prefix+'-search-results',dataNav:true},
  tools:(c.snapshotNote?'<details class="country-note historical-note"><summary>'+window.AtlasCountries.countries[country].snapshot.year+' · Historical snapshot</summary><p>'+c.snapshotNote+'</p></details>':'')+(c.parentPage?'<a class="country-parent-link" href="#'+c.parentPage+'">← Back to '+window.AtlasCountries.countries[c.parentPage].en+'</a>':''),
  settings:`${(c.childPages||[]).map(page=>`<a class="country-subpage-link" href="#${page.id}"><span>${page.name}</span><small>${page.local}</small><span aria-hidden="true">↗</span></a>`).join('')}<label class="field-label" for="${prefix}-province"${firstControls?'':' hidden'}>${c.firstLabel}</label><select id="${prefix}-province" data-nav${firstControls?'':' hidden'}><option value="">All ${c.name}</option></select>${hasViews?`<p id="${prefix}-detail-hint" class="country-note" hidden></p>`:''}${historyConfigs[country]?.standalone?`<div id="${prefix}-dated-picker" hidden><label class="field-label" for="${prefix}-dated-unit"></label><select id="${prefix}-dated-unit"></select></div>`:''}${c.elections?`<section id="${prefix}-election-summary" class="election-summary" hidden></section>`:''}${c.history?`<section id="${prefix}-history-summary" class="election-summary" hidden></section>`:''}${c.censusPlaces?`<p id="${prefix}-municipal-coverage" class="country-note" hidden></p>`:''}<section class="layers"><h3>Visible layers</h3><label${firstControls?'':' hidden'}><span>${c.firstLabel} outlines</span><input id="${prefix}-province-layer" type="checkbox" checked data-nav></label>${c.secondLabel?`<label><span>${c.secondLabel} outlines</span><input id="${prefix}-second-layer" type="checkbox" checked data-nav></label>`:''}${c.thirdLabel?`<label><span>${c.thirdLabel} outlines</span><input id="${prefix}-third-layer" type="checkbox" checked data-nav></label>`:''}${c.censusPlaces?`<label><span>Census communities & statistical areas</span><input id="${prefix}-census-places" type="checkbox" data-nav></label>`:''}${c.settlements?`<label><span>${c.settlementLabel||'Cities & towns'}</span><input id="${prefix}-settlement-layer" type="checkbox" checked data-nav></label>`:''}${c.referencePoints?`<label><span>City dots</span><input id="${prefix}-reference-points" type="checkbox" checked data-nav></label>`:''}${c.capitalPoints?`<label><span>${c.capitalLabel||'Provincial capitals & regional seats'}</span><input id="${prefix}-capital-layer" type="checkbox" checked data-nav></label>`:''}${c.water?`<label><span>Lakes & rivers</span><input id="${prefix}-water-layer" type="checkbox" data-nav></label><span id="${prefix}-water-status" class="country-detail-spinner" role="status" hidden></span>`:""}<label><span>Place names</span><input id="${prefix}-label-layer" type="checkbox" checked data-nav></label></section>`,
  extraTabs:hasCountryProfile?'<button id="'+prefix+'-tab-country" type="button" aria-pressed="false" aria-controls="'+prefix+'-country-panel">Country</button>':'',
  extraPanels:hasCountryProfile?'<section id="'+prefix+'-country-panel" hidden><header class="country-selection-heading"><div class="selection-top"><span class="eyebrow">Country</span><div class="division-flags"><img src="'+c.nationalFlag+'" width="40" alt="Flag of '+c.name+'"></div></div><h2>'+c.name+'</h2></header><div class="country-info-cards"><div id="'+prefix+'-country-statistics" class="country-card-anchor" hidden></div></div></section>':'',
  heading:{navigation:`<button id="${prefix}-reset" class="back-button"${c.initialSelection?' hidden':''}>All ${c.name}</button><div class="division-flags">${c.nationalFlags?Object.entries(c.nationalFlags).map(([id,flag])=>`<img data-national="${id}" src="${flag.file}" width="40" alt="Flag of ${flag.name}">`).join(''):`<img src="${c.nationalFlag}" width="40" alt="Flag of ${c.name}">`}<a id="${prefix}-flag-source" target="_blank" rel="noopener" hidden><img id="${prefix}-flag" width="40" alt=""></a><a id="${prefix}-detail-flag-source" target="_blank" rel="noopener" hidden><img id="${prefix}-detail-flag" width="40" alt=""></a></div>`,kindId:prefix+'-kind',nameId:prefix+'-name',names:`${c.nameVariants?`<span id="${prefix}-local-language" class="name-caption country-local-language" lang="en" dir="ltr" hidden></span>`:''}<p id="${prefix}-local" class="country-local" lang="${c.lang}"${c.nameVariants?` aria-describedby="${prefix}-local-language"`:''}></p><div id="${prefix}-names" class="place-name-variants"></div><p id="${prefix}-administrative" class="administrative-name" hidden></p><p id="${prefix}-status" class="country-note" hidden></p>`},
  cards:`${c.elections?`<section id="${prefix}-election-card" class="place-phone-card election-card" hidden></section>`:''}${c.history?`<section id="${prefix}-history-card" class="place-phone-card election-card" hidden></section>`:''}${c.thematicViews?`<section id="${prefix}-zip-code-card" class="place-phone-card" hidden></section>`:''}${c.censusPlaces?`<section id="${prefix}-municipal-card" class="place-phone-card" hidden></section>`:''}${c.areaCodes?`<section id="${prefix}-area-code-card" class="place-phone-card" hidden></section>`:''}${c.profileMarkup||''}<div id="${prefix}-place-overview" class="place-overview" hidden></div><div id="${prefix}-statistics" class="country-card-anchor" hidden></div>${c.phoneCodes?`<section id="${prefix}-phone-card" class="place-phone-card" hidden></section>`:''}<section id="${prefix}-capital-card" class="region-capital" hidden><h3>${c.capitalPoints?'Reference capital':'Capital'}</h3><p id="${prefix}-capital"></p></section>`,
  subdivisions:`<details id="${prefix}-subdivisions" hidden><summary id="${prefix}-children-heading">Districts</summary><label class="sr-only" for="${prefix}-child-filter">Find a subdivision in this region</label><input id="${prefix}-child-filter" class="division-filter" type="search" placeholder="Find a subdivision" autocomplete="off"><div id="${prefix}-children" class="archipelago-children"></div></details>`,

  footer:`<details id="${prefix}-source-options" class="country-source-options"><summary>Sources &amp; coverage</summary><a href="${base}sources.json" target="_blank" rel="noopener">Boundary sources</a>${historyConfigs[country]?.sourcesFile?`<a href="${base}${historyConfigs[country].sourcesFile}" target="_blank" rel="noopener">Historical sources &amp; coverage</a>`:""}${historyConfigs[country]?.sourceNotes?`<div id="${prefix}-history-source-notes" hidden>${historyConfigs[country].sourceNotes.map(note=>`<p class="country-note">${note}</p>`).join('')}<a href="data/europe/soviet-union-1988/sources.json" target="_blank" rel="noopener">Soviet republic references</a></div>`:''}${c.capitalPoints?`<a href="${base}capitals.json" target="_blank" rel="noopener">Capital &amp; regional centre references</a>`:''}${c.nameVariants?`<a href="${base}regional-names.json" target="_blank" rel="noopener">Regional names &amp; language coverage</a>`:''}${c.nameSources?`<a href="${base}${c.nameSources}" target="_blank" rel="noopener">Names &amp; municipal governments</a>`:''}${c.areaCodes?`<a href="${base}area-codes/sources.json" target="_blank" rel="noopener">Area-code sources &amp; coverage</a><small id="${prefix}-area-code-coverage"></small><details><summary>Non-geographic codes</summary><div id="${prefix}-service-codes" class="archipelago-children"></div></details><details><summary>Planned codes</summary><div id="${prefix}-planned-codes"></div></details>`:''}${c.thematicViews?.map(v=>`<a href="${base}${v.id}/sources.json" target="_blank" rel="noopener">${v.label} sources &amp; coverage</a>`).join('')||''}${c.censusPlaces?`<a href="${base}municipalities/sources.json" target="_blank" rel="noopener">Municipality sources &amp; coverage</a>`:''}<label id="${prefix}-optional-flags-option" class="flag-visibility-choice" hidden><input id="${prefix}-optional-flags" type="checkbox"><span>Include unofficial flags &amp; renditions</span></label></details>`,
  afterPanels:`<span id="${prefix}-detail-spinner" class="country-detail-spinner" hidden aria-label="Loading boundaries"></span><p id="${prefix}-error" role="status" hidden></p><button id="${prefix}-retry" class="quiet-button" hidden>Retry boundaries</button>`});
 document.querySelector('.workspace').insertBefore(sidebar,document.getElementById('map-shell'));
 for(const button of sidebar.querySelectorAll('[data-landmark]'))button.onclick=()=>{const place=c.landmarks?.find(p=>p.id===button.dataset.landmark);if(place)host.fit(place.bounds,16);};
 // Retain the exact panel and its listeners off-document while it is unused.
 // Chrome's native autofill scanner otherwise walks thousands of hidden fields
 // during map gestures. Scoped lookups also keep inactive adapter work valid.
 const $=id=>sidebar.querySelector('#'+CSS.escape(prefix+'-'+id)),installed=new Map(),index=new Map(),childrenByParent=new Map(),labelsByParent=new Map();
 const pageSlot=document.createComment(country+' controls');
 function mountSidebar(){if(!sidebar.isConnected&&pageSlot.isConnected)pageSlot.replaceWith(sidebar);}
 function parkSidebar(){if(sidebar.isConnected&&sidebar.hidden){
  // Satellite controls are shared with every country. Keep their live IDs
  // available until the satellite display moves them to the next panel.
  // The phone layout moves this shared header button into the active sidebar.
  const historical=sidebar.querySelector('#historical-snapshot');if(historical)document.querySelector('.site-header h1')?.after(historical);
  const satellite=sidebar.querySelector('#satellite-controls');
  if(satellite)document.getElementById('layers-panel').querySelector('.layers').append(satellite);
  sidebar.replaceWith(pageSlot);
 }}
 const pronunciation=hasPlacePronunciations(country)?createPlacePronunciation({country,id:prefix+'-pronunciation',heading:$('name'),local:$('local')}):null;
 let firstRecords=[],firstQuiz;
 const controlOverview=c.controlOverview?await (await import('./control-overview.mjs')).createControlOverview(map,{country,prefix,base,sidebar,fit:host.fit,onSelect:r=>select(r)}):null;
 let areaData,municipalFacts,sharedPageDefinitions,theme='',themeEpoch=0,administrativeMode=1,historyFittedYear;
 // A snapshot and a dated election may use different geometry and card types.
 const snapshot=historyConfigs[country],standalone=!!snapshot?.standalone;
 const snapshotBorders=c.history?createHistoricBorders(map,{country,base,file:snapshot.file,frameOuter:snapshot.frameOuter,reuseSources:snapshot.reuseSources,vectorTiles:snapshot.vectorTiles,scene:mapScene,tag:'history'}):null;
 const election=electionConfigs[country];
 const historicBorders=c.elections&&election?.historic?createHistoricBorders(map,{country,base,file:election.historic.file,...(election.standalone?{scene:mapScene,tag:'ridings'}:{})}):null;
 const elections=c.elections?createElectionView(map,{country,base,scene:mapScene,historicBorders,config:electionConfigs[country],onError:()=>message('This election could not load. Try selecting it again.'),fill:c.fill,selected:c.selected,onPlace:id=>{const r=index.get(id);if(r&&r!==selected)select(r,false);},onChange:()=>{elections.renderSummary($('election-summary'));if(election.standalone){renderDatedSelection(elections,'election-card');datedPicker();}else if(selected)elections.renderState($('election-card'),sharedPlacePage(selected,index));updateLabels();}}):null;
 const historyView=c.history?createHistoricView(map,{country,base,scene:mapScene,borders:snapshotBorders,config:historyConfigs[country],onPostFocus:bounds=>{if(document.documentElement.hasAttribute('data-sheet'))fitDated(bounds);},controls:()=>historyConfigs[country].frameOuter?{borders:$('province-layer').checked,details:$('second-layer')?.checked??true}:null,onContextChange:host.refreshLabels,onError:()=>message('This snapshot could not load. Try selecting it again.'),fill:c.fill,onPlace:id=>{const r=index.get(id);if(r&&r!==selected)select(r,false);},onChange:()=>{historyView.renderSummary($('history-summary'));if(standalone){renderDatedSelection(historyView,'history-card');datedPicker();}else if(selected)historyView.renderState($('history-card'),sharedPlacePage(selected,index));if(historyView.active&&historyConfigs[country].reuseSources){history.replaceState(null,'','#'+country+'/history='+historyView.currentYear);syncHistoryButton();if(historyFittedYear!==historyView.currentYear){historyFittedYear=historyView.currentYear;const bounds=historyView.datedOptions().reduce(([[w,s],[e,n]],u)=>[[Math.min(w,u.bounds[0][0]),Math.min(s,u.bounds[0][1])],[Math.max(e,u.bounds[1][0]),Math.max(n,u.bounds[1][1])]],[[Infinity,Infinity],[-Infinity,-Infinity]]);host.fit(bounds,6);}}updateLabels();}}):null;
 function renderDatedSelection(view,card){
  pronunciation?.clear();
  view.renderState($(card));
  const record=view.datedRecord;
  const sources=$('history-source-notes');if(sources)sources.hidden=!(historyView?.active&&historyView.currentYear>=1988);
  $('tab-explore').hidden=!record;
  document.getElementById('map-shell').dataset.selected=String(!!record);
  if(!record){document.getElementById('breadcrumb-region').hidden=true;panel('layers');return;}
  setRegionBreadcrumb(record,()=>null,r=>r.name);
  if($('name').textContent!==record.name)sidebar.querySelector('.sidebar-scroll').scrollTop=0;
  $('kind').textContent=record.kind.toUpperCase();
  $('name').textContent=record.name;
  $('name').classList.toggle('long-name',record.name.length>28);
  for(const id of ['local','administrative','flag-source','detail-flag-source','area-code-card','municipal-card','zip-code-card','capital-card','subdivisions']){const node=$(id);if(node)node.hidden=true;}
  $('names').replaceChildren();
  renderStatus({});clearStatistics($('statistics'));renderPlaceOverview($('place-overview'));
  if(historyConfigs[country]?.provinceCards&&view.currentYear>=1988){
   const unit=record.unit,soviet=view.currentYear===1988;
   $('local').textContent=unit.local||'';$('local').hidden=!unit.local;
   $('administrative').hidden=true;
   for(const img of sidebar.querySelectorAll('[data-national],.division-flags > img'))img.hidden=true;
   const flag=soviet?unit.flag:null,flags=sidebar.querySelector('.division-flags');flags.hidden=!flag;
   if(flag){$('flag-source').hidden=false;$('flag-source').href=flag.page;$('flag-source').title=flag.credit;$('flag').src=flag.file;$('flag').alt='Flag of '+unit.name;}
   $('capital-card').hidden=!unit.capital;$('capital').textContent=unit.capital||'';
   if(soviet)renderStatistics($('statistics'),'soviet-union-1988:'+unit.id,undefined,{populationDateDetails:false});
  }
  panel('explore');
 }
 function fitDated(bounds){if(bounds)host.fit(bounds,theme==='elections'?12:8,{overview:false});}
 function datedView(){return theme==='history'&&standalone?historyView:theme==='elections'&&election?.standalone?elections:null;}
 function datedPicker(){
  if(!standalone)return;
  const sourceNotes=$('history-source-notes');if(sourceNotes)sourceNotes.hidden=!(theme==='history'&&historyView?.active&&historyView.currentYear>=1988);
  const view=datedView();
  const select=$('dated-unit');
  const units=view?.datedOptions()||[],historical=theme==='history';
  const withPosts=units.some(u=>u.outpost);
  const label=withPosts?'Territory or outpost':historical?historyConfigs[country].unitLabel||'Historical division':'Federal riding';
  if(historyConfigs[country]?.frameOuter){$('province-layer').previousElementSibling.textContent=historical?'Historical division outlines':c.firstLabel+' outlines';$('second-layer').closest('label').hidden=historical&&!historyView?.hasDetails;}
  if(historyConfigs[country]?.frameOuter&&c.thirdLabel)$('third-layer').closest('label').hidden=historical;
  const searchLabel=historyConfigs[country]?.searchLabel;
  if(searchLabel){const text=withPosts?'Find a territory or outpost':historical?searchLabel:c.searchLabel;$('search').placeholder=text;$('search').setAttribute('aria-label',text);}
  if(c.settlements)$('settlement-layer').closest('label').hidden=historical;
  $('dated-picker').hidden=!units.length;
  $('province').hidden=!!view;$('province').previousElementSibling.hidden=!!view;
  if(!units.length)return;
  select.previousElementSibling.textContent=label;
  select.replaceChildren(new Option('Select a '+label.toLowerCase(),''),...units.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(u=>new Option(u.name,u.id)));
  select.value=view.datedSelection;
  select.onchange=()=>fitDated(view.selectDated(select.value));
 }
 // The header's Historical snapshot button (atlas-entry.js) toggles the snapshot and names the way back.
 const toggleHistory=()=>{if(active&&ready&&!host.isBusy())setTheme(theme==='history'?'':'history');};
 function syncHistoryButton(){const button=document.getElementById('historical-snapshot');if(historyView&&active&&button)button.textContent=theme==='history'?'Present day':'Historical snapshot';}
 const defaultPlaceLanguage=c.labelLanguages?.some(([id])=>id==='both')?'both':c.labelLanguages?.[0]?.[0]||'both';
 const capitalDisplay=c.capitalPoints?createRegionalCapitals(map,{country,base,line:c.line,labelPriority:c.capitalLabelPriority,dots:c.capitalDots!==false,onSelect:id=>select(index.get(id))}):null;
 let settlementSelectionAliases={},streamed=null,streamRecordIds=new Set(),searchEpoch=0,childEpoch=0,resolveEpoch=0,streamError=false;
 function streamRecords(records,features){for(const id of streamRecordIds)if(id!==selected?.id)index.delete(id);streamRecordIds=new Set(records.map(r=>r.id));for(const r of records)index.set(r.id,r);settlements=records;settlementDots=new Map(features.map(f=>[f.properties.id,f]));if(streamError){streamError=false;message();}updateLabels();}
 function releaseStream(){if(!streamed)return;streamed.dispose();streamed=null;for(const id of streamRecordIds)index.delete(id);if(selected?.settlement)index.delete(selected.id);streamRecordIds.clear();streamError=false;settlements=[];settlementDots.clear();searchEpoch++;childEpoch++;resolveEpoch++;$('children').replaceChildren();$('search-results').replaceChildren();}
 async function restoreRecord(id){const token=++resolveEpoch,g=generation;let record=index.get(id);if(!record&&streamed)try{record=await streamed.resolve(id);}catch(error){if(error.name!=='AbortError')message('This place could not load.');}if(token===resolveEpoch&&g===generation&&record)await select(record,false);}
 async function streamChildren(){const parent=selected?.id,query=$('child-filter').value.trim(),token=++childEpoch,box=$('children');box.replaceChildren();if(!$('subdivisions').open)return;let offset=0;const valid=()=>active&&streamed&&selected?.id===parent&&childEpoch===token;const append=async()=>{if(!valid())return;box.setAttribute('aria-busy','true');try{const result=await streamed.children(parent,query,offset);if(!valid())return;for(const r of result.records){const button=document.createElement('button');button.type='button';button.className='search-result';button.textContent=r.en;button.onclick=()=>select(r);box.append(button);}offset+=result.records.length;if(offset<result.total){const more=document.createElement('button');more.type='button';more.className='quiet-button';more.textContent='Show more ('+(result.total-offset)+' remaining)';more.onclick=()=>{more.remove();void append();};box.append(more);}if(!result.total){const p=document.createElement('p');p.textContent='No matches.';box.append(p);}}catch(error){if(valid()&&error.name!=='AbortError'){const p=document.createElement('p');p.textContent='Places could not load. Try again.';box.append(p);}}finally{if(valid())box.setAttribute('aria-busy','false');}};await append();}

 let settlementAdmissionZooms,settlements=[],statisticalAreas=[],settlementDots=new Map(),settlementLayers=[],selectedSettlementId=null,supplement,placeLanguage=defaultPlaceLanguage,cityManifest,cityBorders,phoneData,cityLoadingEpoch=0;
 const referencePoints=c.referencePoints?createCityDots(map,{color:c.line,select:id=>select(index.get(catalogue.selectionAliases?.[id]||id)),active:()=>active,enabled:()=>$('reference-points').checked,selected:()=>selected}):null;
 let active=false,ready=false,catalogue,search,selected,scope,subscope,detailScope,thirdScope,viewportScope,viewportEpoch=0,mode=1,labels=[],warming,pending,cancelIndex,generation=0,detailEpoch=0,selectionEpoch=0;
 $('optional-flags-option').hidden=!Object.values({...c.flags,...c.detailFlags}).some(isOptionalFlag);
 $('optional-flags').onchange=()=>{if(selected)renderFlags(selected);};
 const water=c.water?createRegionalWater(map,{id:country,attribution:c.waterAttribution,input:$('water-layer'),status:$('water-status'),load:()=>loadCompressed(base+c.water),visible:()=>active&&allowed(),spinner:()=>window.AtlasSymbols.markup(country)}):null;
 // Portals and the neighbours beneath them are tiled with sub-pixel simplification (0.25 px, as the
 // archipelago does): Chile's portal alone has 355,000 vertices, all drawn at a world view otherwise.
 const portalVisible=()=>allowed()&&(!active||viewDefinitions.find(v=>v.id===theme)?.available===false);
 const fillContext=(suffix,file,role,color,visible,options={})=>({visible,retain:()=>globalThis.AtlasEntry?.current===country,id:country+'-'+suffix,url:base+file,options:{type:'geojson',tolerance:.25,...options},transform:'parts',skipEmpty:suffix!=='portal',layers:()=>[{id:country+'-'+(suffix==='portal'?'portal-fill':suffix),source:country+'-'+suffix,type:'fill',metadata:{atlas:{role,...(suffix==='portal'?{contextCountry:country}:{landPalette:true})}},layout:{visibility:visible()?'visible':'none'},paint:{'fill-color':typeof color==='function'?color():color,'fill-antialias':false}}]});
 const borderContext=(suffix,file,visible,dashed=false)=>({visible,id:country+'-'+suffix,url:base+file,options:{...internationalLineSourceOptions,attribution:c.attribution},skipEmpty:!dashed,layers:()=>[{id:country+'-'+suffix,source:country+'-'+suffix,type:'line',metadata:{atlasInternationalBorder:true,atlas:{role:'border'}},layout:{'line-join':'round','line-cap':'round',visibility:visible()?'visible':'none'},paint:{...internationalBorderPaint(),...(dashed?{'line-dasharray':[3,3]}:{})}}]});
 // Foreign land beside a far territory, below every country's map and satellite imagery (French
 // Guiana's Suriname and Brazil): an atlas country in the portal grey, others in the world's.
 contexts=createContextSources(map,mapScene,{definitions:[
  ...(!c.snapshot?[fillContext('portal','context.bin','context','#d7d7d3',portalVisible,{attribution:c.attribution})]:[]),
  ...(c.neighbours?[fillContext('neighbours','neighbours.bin','land',backgroundLandColor,allowed)]:[]),
  borderContext('international','international.bin',()=>allowed()&&!(historyConfigs[country]?.reuseSources&&theme==='history')&&(!c.snapshot||active)),
  ...(c.controlBoundary?[borderContext('control',c.controlBoundary,allowed,true)]:[])
 ],onRestore(){sync();host.syncContexts?.();},onRelease(){host.syncContexts?.();}});

 if(c.thirdLabel&&!document.getElementById('mode-third')){const button=document.createElement('button');button.id='mode-third';button.type='button';button.hidden=true;button.setAttribute('data-nav','');button.setAttribute('aria-pressed','false');document.getElementById('mode-lock').before(button);}
 function panel(name){if(name!=='explore')pronunciation?.stop();showCountryPanel(sidebar,$(name+'-panel'));}
 function showCountryProfile(){panel('country');return renderStatistics($('country-statistics'),country+':'+c.countryStatistics);}
 function allRecords(){return [...catalogue.records,...(controlOverview?.records||[]),...(c.settlementManifest?[]:settlements),...statisticalAreas,...(areaData?.records||[]),...[...viewData.values()].flatMap(d=>d.records)];}
 function themedData(){return theme==='area-codes'?areaData:viewData.get(theme);}
 const detailKey=()=>country+'-'+(theme||'second');
 let thirdCensus=false;
 const thirdTarget=()=>c.viewportDetails&&mode===3?viewportScope||scope:c.thirdScope==='state'?scope:subscope||selected?.sharedGeometryIds?.[2]||(c.regionLocalities?scope:null);
 const sharedSelectionLevel=record=>record?.sharedPageId?Math.min(mode,Math.max(...Object.keys(record.sharedGeometryIds).map(Number))):record?.level;
 const municipalCoverage=()=>catalogue?.municipalCoverage?'50 states, DC and Puerto Rico':Object.keys(catalogue?.thirdChunks||{}).map(id=>index.get(id)?.en||id).sort().join(', ');
 const selectionLevelLocked=()=>document.getElementById('mode-lock').getAttribute('aria-pressed')==='true';
 // Hawaii's Census places are its local-community layer. Keep this scoped
 // fallback separate from the user's optional-community choice in other states.
 const communitiesOnly=()=>!!c.censusPlaces&&country==='united-states'&&scope==='US-HI'&&!theme;
 const includeCensus=()=>!!c.censusPlaces&&($('census-places').checked||communitiesOnly());
 const visiblePlace=r=>!c.censusPlaces||r.incorporated!==false||$('census-places').checked||communitiesOnly()&&r.parent===scope;
 function localityInScope(record){
  const target=thirdTarget();
  if(!c.regionLocalities)return record.parent===target;
  if(record.level!==3)return false;
  const districts=record.parents||[record.parent];
  if(target!==scope)return districts.includes(target);
  return districts.some(id=>{const district=index.get(id);return (district?.parents||[district?.parent]).includes(scope);});
 }
 function regionalDistricts(id){return (childrenByParent.get('|'+id)||[]).filter(r=>r.level===2&&catalogue.chunks[r.id]?.level===3);}
 function regionalLocalities(id){return [...new Set(regionalDistricts(id).flatMap(district=>childrenByParent.get('|'+district.id)||[]))];}
 function childRecords(record){if(c.regionLocalities&&mode===3&&record?.level===1){const localities=regionalLocalities(record.id);if(localities.length)return localities;}const list=[],seen=new Set();const visit=id=>{if(seen.has(id))return;seen.add(id);for(const r of childrenByParent.get(theme+'|'+id)||[]){if(record?.sharedPageId&&r.sharedPageId===record.sharedPageId)visit(r.id);else if(visiblePlace(r)&&(!c.thirdScope||r.level!==(mode===3?2:3)||c.localityRelationships&&record?.level===2))list.push(r);}};visit(record?.id);return list;}
 function clearDetails(){for(const[key,entry]of installed)if(entry.level>1)remove(key);detailScope=thirdScope=null;}
 function clearLabels(){labels.forEach(label=>label.remove());labels=[];}
 // Countries with c.lite open on lighter copies of their region and district files (built by
 // scripts/build-russia-lite.mjs) and swap each installed area to its full file once the camera
 // zooms past c.lite, so close views keep every point of the original shape.
 const liteFile=file=>c.lite&&(file==='first.bin'||file.startsWith('second/'))?'lite/'+file:file,liteKeys=new Map();
 function fullDetail(file){return new Promise((resolve,reject)=>{const worker=new Worker(new URL('./country-boundary-worker.mjs',import.meta.url),{type:'module'});worker.onmessage=({data})=>{worker.terminate();data.error?reject(Error(data.error)):resolve(data);};worker.onerror=e=>{worker.terminate();reject(Error(e.message));};worker.postMessage({url:base+file,deferOutlines:!!c.deferOutlines});});}
 function upgradeDetail(){
  if(!c.lite||!active||theme==='history'||map.getZoom()<c.lite)return;
  for(const [key,file] of liteKeys){const entry=installed.get(key);liteKeys.delete(key);if(!entry)continue;
   fullDetail(file).then(payload=>{if(installed.get(key)!==entry)return;if(theme==='history'){liteKeys.set(key,file);return;}const urls=[payload.blob,payload.borders,payload.outlines].map(b=>URL.createObjectURL(b));entry.sources.forEach((id,i)=>map.getSource(id)?.setData(urls[i]));entry.urls.forEach(URL.revokeObjectURL);Object.assign(entry,{urls,outlineIndex:payload.outlineIndex,outlineData:payload.outlineData});}).catch(()=>{if(installed.get(key)===entry)liteKeys.set(key,file);});
  }
 }
 function remove(key){const entry=installed.get(key);liteKeys.delete(key);if(!entry)return;for(const id of entry.layers)if(map.getLayer(id))map.removeLayer(id);for(const id of entry.sources)if(map.getSource(id))map.removeSource(id);entry.urls.forEach(URL.revokeObjectURL);installed.delete(key);}
 function cancel(){firstPrefetch=null;cancelIndex?.();if(pending){const job=pending;pending=null;job.worker.terminate();job.reject(new DOMException('Selection changed','AbortError'));}}
 let firstPrefetch;
 function preload(){
  if(ready)return Promise.resolve();if(firstPrefetch)return firstPrefetch;
  const job=prepare(bundled>1?'all.bin':c.firstFile||'first.bin').catch(error=>{if(firstPrefetch===job)firstPrefetch=null;throw error;});firstPrefetch=job;return job;
 }
 // Use the same combined boundary request as cross-district localities. Keep
 // the editor's source separate from the single-parent detail and quiz layers.
 const makerKey=country+'-maker';
 let makerEpoch=0;
 function releaseMaker(){
  makerEpoch++;
  remove(makerKey);
 }
 async function prepareMaker(level){
  const token=++makerEpoch;
  if(theme)await setTheme('',1,false);
  if(!active||token!==makerEpoch)return;
  if(selected||scope)await reset(false);
  if(!active||token!==makerEpoch)return;
  await setMode(level);
  if(level===1||!lazy(level)||!active||token!==makerEpoch)return;
  const leafParents=new Set(firstRecords.filter(r=>!catalogue.chunks[r.id]).map(r=>r.id));
  const files=Object.values(catalogue.chunks).filter(chunk=>chunk.level===2).map(chunk=>chunk.file);
  const payload=await prepare({districtFiles:files});
  if(!active||token!==makerEpoch)return;
  install(makerKey,payload,2);
  sync();
  return leafParents;
 }
 function boundaryRequest(file){
  return file.districtFiles?{districtUrls:file.districtFiles.map(path=>base+path)}:base+liteFile(file);
 }
 function prepare(file,collectRegionIds=false){cancel();return new Promise((resolve,reject)=>{const worker=new Worker(new URL('./country-boundary-worker.mjs',import.meta.url),{type:'module'}),job={worker,reject};pending=job;const finish=()=>{worker.terminate();if(pending===job)pending=null;};worker.onmessage=({data})=>{finish();data.error?reject(Error(data.error)):resolve(data);};worker.onerror=e=>{finish();reject(Error(e.message));};worker.postMessage({collectRegionIds,...Array.isArray(file)?{urls:file.map(boundaryRequest)}:{url:boundaryRequest(file)},deferOutlines:!!c.deferOutlines});}).then(data=>{if(Array.isArray(file))data.chunks?.forEach((chunk,i)=>{if(typeof file[i]==='string'&&liteFile(file[i])!==file[i])chunk.fullFile=file[i];});else if(typeof file==='string'&&liteFile(file)!==file)data.fullFile=file;return data;});}
 // GeoJSON worker readiness is independent of visible tile readiness. A remote
 // selection must be indexed before flying, even while its tiles are off screen.
 function indexed(key,token){const keys=Array.isArray(key)?key:[key];return new Promise(resolve=>{let timer;const finish=value=>{clearTimeout(timer);map.off('sourcedata',check);map.off('error',failed);if(cancelIndex===abort)cancelIndex=null;resolve(value);};const abort=()=>finish(false),check=()=>{if(!active||token!==detailEpoch)finish(false);else if(keys.every(id=>{const source=map.getSource(id);return source&&(typeof source.loaded==='function'?source.loaded():map.isSourceLoaded(id));}))finish(true);},failed=e=>{if(keys.includes(e.sourceId))finish(false);};cancelIndex=abort;map.on('sourcedata',check);map.on('error',failed);timer=setTimeout(abort,15000);check();});}
 function install(key,payload,level){
  const url=URL.createObjectURL(payload.blob),edgeUrl=URL.createObjectURL(payload.borders),outlineUrl=URL.createObjectURL(payload.outlines),edge=key+'-edges',outline=key+'-outlines';
  const rendering=level===1?c.firstRendering:null;
  addRegionalBoundarySources(map,{fill:key,edges:edge,outlines:outline},{regions:url,borders:edgeUrl,selection:outlineUrl,tolerance:rendering?.fillTolerance??catalogue?.rendering?.fillTolerance,attribution:c.attribution,edgeOptions,outlineOptions:selectionLineSourceOptions});
  if(payload.regionIds)sourceRegionIds.set(map.getSource(key),payload.regionIds);
  const layers=[key+'-fill',key+'-lines',key+'-selected'];
  const view=viewDefinitions.find(v=>key.endsWith('-'+v.id))?.id||'',selectionFill=key+'-selection-fill',baseFill=c.fillByCountry?['match',['slice',['get','id'],0,2],...Object.entries(c.fillByCountry).flat(),c.fill]:c.fill;
  // Large, finely split fills are expensive to retile. Both draws share a
  // small set of promoted region IDs, including after a snapshot restores them.
  const stable=rendering?.stableShades&&!view;
  const metric=stable?{metricIds:firstRecords.map(r=>r.id)}:{};
  const fillColor=color=>stable?metricFill(color):color;
  map.addLayer({id:layers[0],metadata:{atlas:{hoverFill:true,thematic:!!view,...metric,...(c.censusPlaces&&level>1?{statisticsParent:scope}:{})}},type:'fill',source:key,layout:{visibility:'none'},paint:{'fill-color':fillColor(baseFill),...(c.localityRelationships&&level===3?{'fill-opacity':['case',['==',['get','waterLocality'],true],0,1]}:{}),...(c.selectedOnlyLevel===level?{'fill-opacity':['case',['boolean',['feature-state','selected'],false],.18,0]}:{}),'fill-antialias':false}});
  // Draw the selected polygon once above the
  // neutral fills so child subdivisions cannot cover a selected parent.
  // Keep this layer visible with its source; the state gate controls opacity,
  // avoiding a source-wide tile reload whenever the selected region changes.
  if(selectionFill){map.addLayer({id:selectionFill,metadata:{atlas:{thematic:!!view,stableSelectionFill:true,...metric,...(c.censusPlaces&&level>1?{statisticsParent:scope}:{})}},type:'fill',source:key,filter:['==',['get','id'],''],layout:{visibility:'none'},paint:{'fill-color':fillColor(c.selected),'fill-antialias':true}});layers.push(selectionFill);}
  // Borders are shared lines, each drawn once; the selected outline is the unit's whole shape,
  // coast and water edges included, as in every country.
  for(const [id,selectedLine] of [[layers[1],false],[layers[2],true]])map.addLayer({id,metadata:{atlas:{role:selectedLine?'selection':'border'}},type:'line',source:selectedLine?outline:edge,...(selectedLine?{filter:['==',['get','id'],'']}:{}),layout:{visibility:'none','line-join':'round','line-cap':'round'},paint:{'line-color':c.line,'line-width':lineWidth(level,selectedLine),'line-opacity':adaptiveOpacity(selectedLine?1:level===1?.8:.65)}});
  if(payload.fullFile)liteKeys.set(key,payload.fullFile);
  installed.set(key,{layers,selectionFill,sources:[key,edge,outline],urls:[url,edgeUrl,outlineUrl],hasBorders:payload.hasBorders??true,outlineIndex:payload.outlineIndex,outlineData:payload.outlineData,outlineId:'',highlightedId:'',level,view});
  // Every outline must remain above every fill, including parent boundaries
  // shared by municipalities in different districts. Draw province lines last.
  for(const entry of installed.values())if(entry.selectionFill)map.moveLayer(entry.selectionFill);
  for(const entry of [...installed.values()].sort((a,b)=>b.level-a.level))for(const id of entry.layers.slice(1).filter(id=>id!==entry.selectionFill))map.moveLayer(id);
  if(map.getLayer(country+'-international'))map.moveLayer(country+'-international');
 }
 function updateOutline(key,entry,record){
  if(!entry.outlineIndex)return;
  const id=record?.level===entry.level?record.id:'';if(entry.outlineId===id)return;
  entry.outlineId=id;const ranges=entry.outlineIndex[id],previous=entry.selectionUrl;
  const parts=['{"type":"FeatureCollection","features":['];
  ranges?.forEach((range,i)=>{if(i)parts.push(',');parts.push(entry.outlineData.slice(...range));});parts.push(']}');
  entry.selectionUrl=ranges?URL.createObjectURL(new Blob(parts,{type:'application/json'})):null;
  if(entry.selectionUrl)entry.urls.push(entry.selectionUrl);
  const data=entry.selectionUrl?'atlas-data://'+key+'-selection?url='+encodeURIComponent(entry.selectionUrl)+'&transform=selection-outline':{type:'FeatureCollection',features:[]};
  Promise.resolve(map.getSource(key+'-outlines').setData(data)).catch(()=>{}).finally(()=>{
   if(previous){URL.revokeObjectURL(previous);entry.urls=entry.urls.filter(url=>url!==previous);}
  });
 }
 function sync(){
  controlOverview?.sync({active:active&&allowed(),quiz:!!firstQuiz?.active});
  if(c.censusPlaces){
   const coverage=municipalCoverage(),communities=communitiesOnly();$('municipal-coverage').hidden=!coverage;$('municipal-coverage').textContent=(communities?'Communities: Hawaii':'Municipalities: '+coverage)+' · '+(catalogue?.records.find(r=>r.incorporated!==undefined)?.boundaryYear||'')+' boundaries.';
   $('census-places').closest('label').hidden=communities;
   $('third-layer').previousElementSibling.textContent=(communities?'Community':c.thirdLabel)+' outlines';
  }
  if(hasViews){const unavailable=c.censusPlaces&&!theme&&mode===3&&scope&&!catalogue?.thirdChunks?.[scope],noMunicipalities=c.censusPlaces&&!theme&&mode===3&&scope&&catalogue?.thirdChunks?.[scope]?.count===0&&!includeCensus(),communities=communitiesOnly()&&mode===3;$('detail-hint').hidden=!viewDefinitions.find(v=>v.id===theme)?.hintAlways&&!unavailable&&!noMunicipalities&&!communities&&(!!scope||mode<2);$('detail-hint').textContent=communities?'Hawaii has Census-designated communities rather than incorporated municipalities.':noMunicipalities?'No incorporated municipalities at this level. Enable unincorporated Census places to see communities.':unavailable?'Municipal boundaries cover '+municipalCoverage()+'.':theme?viewDefinitions.find(v=>v.id===theme).hint:mode===3?'Choose a '+(c.areaCodeParentLabel||'state')+', or search a municipality.':'Choose a '+(c.areaCodeParentLabel||'state or territory')+' to show its '+(c.secondLabel||'counties').toLowerCase()+'.';}
  referencePoints?.sync();
  streamed?.setEnabled(active&&allowed()&&theme!=='history'&&$('settlement-layer').checked);
  const highlighted=selected?.settlement?(c.settlementBoundaries||c.settlementPresentation==='named-places'?null:index.get(selected.parent)):selected;
  capitalDisplay?.sync(active&&allowed()&&!(standalone&&theme==='history')&&$('capital-layer').checked);
  if(c.settlements&&map.getLayer(country+'-settlements')){for(const layer of settlementLayers)setLayerVisible(map,layer,active&&allowed()&&theme!=='history'&&$('settlement-layer').checked);const id=selected?.settlement&&!selected.statisticalArea?selected.id:null;if(id!==selectedSettlementId){map.setFilter(country+'-settlements',['==',['get','id'],id||'']);selectedSettlementId=id;}}
  const hideLocalAreaOutlines=c.hideLocalAreaOutlinesWithLocalities&&mode===3&&thirdScope&&thirdScope===thirdTarget();
  for(const [key,entry] of installed){const {layers,level,view}=entry;if(level===1&&theme==='history'&&(historyConfigs[country]?.reuseSources||historyConfigs[country]?.vectorTiles))continue;const displayGeometry=highlighted?.sharedPageId?(level===sharedSelectionLevel(highlighted)?sharedPlaceGeometry(highlighted,level,index):null):highlighted,geometry=displayGeometry?.boundaryAvailable===false?null:displayGeometry?.boundaryId?{...displayGeometry,id:displayGeometry.boundaryId}:displayGeometry;updateOutline(key,entry,geometry);if(c.localityRelationships&&level===3&&entry.selectionFill){const below=!!highlighted?.waterLocality;if(below!==!!entry.selectionBelowLand){map.moveLayer(entry.selectionFill,below?country+'-first-fill':entry.layers[1]);entry.selectionBelowLand=below;}}const show=viewDefinitions.find(v=>v.id===theme)?.available!==false&&(level===1||view===theme)&&active&&allowed()&&(level===1||!lazy(level)&&level<=mode||level===2&&mode>=2&&!(c.exclusiveDetails&&mode===3)&&(key===makerKey||scope===detailScope)||level===3&&mode===3&&thirdTarget()===thirdScope);setLayerVisible(map,layers[0],show);if(c.censusPlaces&&level===3){map.setFilter(layers[0],includeCensus()?null:['!=',['get','incorporated'],false]);map.setFilter(layers[1],includeCensus()?null:['==',['get','incorporated'],true]);}const showOutline=show&&!(level===2&&hideLocalAreaOutlines);setLayerVisible(map,layers[1],showOutline&&$(level===1?'province-layer':level===2?'second-layer':'third-layer').checked);setLayerVisible(map,layers[2],showOutline);map.setFilter(layers[2],['==',['get','id'],geometry?.level===level?geometry.id:'']);if(entry.selectionFill){setLayerVisible(map,entry.selectionFill,show);map.setFilter(entry.selectionFill,['==',['get','id'],geometry?.level===level?geometry.id:'']);}const id=geometry?.level===level?geometry.id:'';if(entry.highlightedId!==id){if(entry.highlightedId)map.removeFeatureState({source:key,id:entry.highlightedId},'selected');if(id)map.setFeatureState({source:key,id},{selected:true});entry.highlightedId=id;}}
  setLayerVisible(map,country+'-portal-fill',portalVisible());setLayerVisible(map,country+'-international',allowed()&&(!c.snapshot||active));if(c.controlBoundary)setLayerVisible(map,country+'-control',allowed());if(c.neighbours)setLayerVisible(map,country+'-neighbours',allowed());contexts.refresh();water?.sync();host.syncAppearance?.();historyView?.syncControls();updateLabels();
 }
 async function cityDetail(province,id=''){if(!cityBorders||!active||!id||!province)return;const token=++cityLoadingEpoch;loading(true);message();try{await cityBorders.setProvince(province,id);}catch(error){if(active&&token===cityLoadingEpoch)message('City boundaries could not load.');}finally{if(active&&token===cityLoadingEpoch)loading(false);}}
 function updateLabels(){
  if(globalThis.AtlasRenderPipeline&&!globalThis.AtlasRenderPipeline.labelsReady)return;clearLabels();if(firstQuiz?.active){firstQuiz.labels();return;}if(!allowed()||host.isMoving?.()||map.isMoving())return;if(!active)return;if(!ready||!$('label-layer').checked)return;const labelScope=c.viewportDetails&&mode===3?thirdTarget():scope,b=map.getBounds(),position=r=>[map.getRenderWorldCopies?.()?r.center[0]+360*Math.round(((b.getWest()+b.getEast())/2-r.center[0])/360):r.center[0],r.center[1]],list=(theme?[...firstRecords,...(scope&&detailScope===scope?labelsByParent.get(theme+'|'+labelScope)||[]:[])]:c.thirdScope==='state'?[...firstRecords,...(childrenByParent.get('|'+labelScope)||[])]:catalogue.records).filter(r=>r.labelAvailable!==false&&visiblePlace(r)&&(!c.thirdScope||(mode===3?r.level!==2:r.level!==3))).filter(r=>(bundled===maxLevel?(r.level===mode||mode===3&&r.level===2&&!catalogue.chunks[r.id]):bundled===2?(r.level===1&&mode===1||r.level===2&&mode>=2&&!(mode===3&&r.id===thirdTarget())||mode===3&&r.level===3&&r.parent===thirdTarget()):(r.level===1&&!(mode>=2&&r.id===labelScope)||mode>=2&&r.parent===labelScope&&!(mode===3&&(r.id===thirdTarget()||c.regionLocalities&&thirdTarget()===scope&&regionalDistricts(scope).length))||mode===3&&localityInScope(r)))&&position(r)[0]>=b.getWest()&&position(r)[0]<=b.getEast()&&r.center[1]>=b.getSouth()&&r.center[1]<=b.getNorth());
 const settlementLabels=c.settlements&&theme!=='history'&&$('settlement-layer').checked?visibleSettlements(settlements,map.getZoom(),b,selected?.id,c.settlementPresentation==='named-places'):[],replacedLabels=new Set(settlementLabels.map(r=>r.replacesLabel).filter(id=>id&&id!==selected?.id));
 const cityLabels=referencePoints?.labels(b)||[];for(const r of cityLabels)replacedLabels.add(r.id);
 const historicLabels=elections?.unitLabels()||historyView?.unitLabels(),candidates=list.filter(r=>!replacedLabels.has(r.id)&&!(historicLabels&&r.level===1)).map(r=>({...r,...names(r),...(r.shortMapLabel?{labelBoundaryLayer:country+'-second-fill'}:{}),center:position(r),...(c.labelLanguages?{lines:placeLines(r,placeLanguage)}:{}),...(elections?.active&&r.level===1&&elections.labelLines(r)?{lines:elections.labelLines(r),className:'korea-marker election-label'}:{}),selected:r===selected||!!r.sharedPageId&&r.sharedPageId===selected?.sharedPageId||!!r.footprint&&r.footprint===selected?.footprint,...(r.primary?{onClick:()=>select(index.get(r.primary))}:{})}));if(c.settlements&&$('settlement-layer').checked){for(const r of settlementLabels.filter(r=>!r.replacesLabel||r.replacesLabel!==selected?.id))candidates.push({...r,lines:settlementLabelLines(r,placeLanguage),pointLabel:true,selected:r===selected,priority:1+(r.population?.value||0)/1000000,className:c.settlementPresentation==='named-places'?'settlement-label place-label':'settlement-label',onClick:()=>select(r)});}// Labels styled as the present-day map's, except electoral votes over result fills.
candidates.push(...cityLabels);if(historicLabels)candidates.push(...historicLabels);if(capitalDisplay&&!(standalone&&theme==='history'))candidates.push(...capitalDisplay.labels(placeLanguage,b,selected?.id));for(const place of c.landmarks||[])if(map.getZoom()>=(place.minzoom||14))candidates.push({...place,lines:[place.en],className:'vatican-landmark',priority:2,onClick:()=>host.fit(place.bounds,16)});labels=window.AtlasLabels.render(map,candidates,'korea-marker');}
 function loading(value){$('detail-spinner').hidden=!value;sidebar.setAttribute('aria-busy',String(value));if(value)$('detail-spinner').innerHTML=window.AtlasSymbols.markup(country);}
 function message(text=''){$('error').textContent=text;$('error').hidden=!text;$('retry').hidden=!text;}
 // Browse state-scoped detail without opening a place card. Resolve against
 // the already rendered first-level land rather than a second boundary source.
 function viewedDetailScope(){
  if(!map.getLayer(country+'-first-fill'))return null;
  const canvas=map.getCanvas(),padding=window.AtlasSheet?.navigationPadding()||{left:0,right:0,top:0,bottom:0},left=padding.left||0,right=canvas.clientWidth-(padding.right||0),top=padding.top||0,bottom=canvas.clientHeight-(padding.bottom||0),x=(left+right)/2,y=(top+bottom)/2;
  for(const point of [[x,y],[x,(top+y)/2],[(left+x)/2,y],[(right+x)/2,y],[x,(bottom+y)/2]]){const id=map.queryRenderedFeatures(point,{layers:[country+'-first-fill']}).find(f=>catalogue.thirdChunks?.[f.properties.id])?.properties.id;if(id)return id;}
  return map.queryRenderedFeatures([[left,top],[right,bottom]],{layers:[country+'-first-fill']}).find(f=>catalogue.thirdChunks?.[f.properties.id])?.properties.id||catalogue.records.find(r=>{if(!r.waterLocality)return false;const p=map.unproject([x,y]);return p.lng>=r.bounds[0][0]&&p.lng<=r.bounds[1][0]&&p.lat>=r.bounds[0][1]&&p.lat<=r.bounds[1][1];})?.parent||null;
 }
 async function refreshViewportDetail(){
  if(!c.viewportDetails||!active||!ready||mode!==3||host.isBusy())return;
  const token=++viewportEpoch,epoch=generation;
  if(!await cameraSettled(map,{isMoving:()=>host.isMoving?.(),current:()=>active&&ready&&mode===3&&epoch===generation&&token===viewportEpoch&&!host.isBusy()}))return;
  const target=viewedDetailScope();if(!target||target===viewportScope)return;
  viewportScope=target;void loadDetail();
 }
 async function loadDetail(){
  const target3=thirdTarget();
  if(bundled===maxLevel||!active||mode<2||!(c.viewportDetails&&mode===3?target3:scope))return;
  const token=++detailEpoch;cancel();message();
  if(lazy(2)&&detailScope!==scope&&!(c.exclusiveDetails&&mode===3))clearDetails();
  const census=includeCensus();if(mode<3||thirdScope!==target3||census!==thirdCensus){remove(country+'-third');thirdScope=null;}
  loading(true);
  const current=()=>active&&token===detailEpoch;
  try{
   if(!await cameraSettled(map,{isMoving:()=>host.isMoving?.(),current}))return;
   const tasks=[...(lazy(2)&&!(c.exclusiveDetails&&mode===3)?[[2,scope]]:[]),...(mode===3&&target3?[[3,target3]]:[])]
    .filter(([level,target])=>level===2?detailScope!==target:thirdScope!==target)
    .map(([level,target])=>{const chunks=level===3&&c.thirdScope==='state'?catalogue.thirdChunks:(theme&&level===2?themedData():catalogue).chunks;let chunk=chunks?.[target];
     if(c.regionLocalities&&level===3&&target===scope){
      const districtFiles=regionalDistricts(scope).map(district=>catalogue.chunks[district.id].file);
      chunk=districtFiles.length?{file:{districtFiles}}:null;
     }
     return {level,target,chunk,key:level===2?detailKey():country+'-third'};})
    .filter(task=>task.chunk);
   const groups=c.parallelDetails&&tasks.length>1?[tasks]:tasks.map(task=>[task]);
   for(const group of groups){
    const batch=group.length>1,payload=await prepare(batch?group.map(task=>task.level===3&&census?task.chunk.censusFile||task.chunk.file:task.chunk.file):group[0].level===3&&census?group[0].chunk.censusFile||group[0].chunk.file:group[0].chunk.file,!c.censusPlaces);if(!current())return;
    if(!await cameraSettled(map,{isMoving:()=>host.isMoving?.(),current}))return;
    group.forEach((task,i)=>install(task.key,batch?payload.chunks[i]:payload,task.level));
    if(!await indexed(group.flatMap(task=>c.parallelDetails&&installed.get(task.key)?.hasBorders?[task.key,task.key+'-edges']:[task.key]),token)){if(!current())return;group.forEach(task=>remove(task.key));throw Error('Boundary rendering failed');}
    for(const task of group){if(task.level===2)detailScope=task.target;else {thirdScope=task.target;thirdCensus=census;}}
    sync();
   }
   if(c.deferOutlines&&selected){const key=[...installed].find(([,entry])=>entry.level===sharedSelectionLevel(selected)&&entry.view===theme)?.[0];if(key&&!await indexed(key+'-outlines',token)&&current())throw Error('Selection outline rendering failed');}
  }catch(error){if(error.name!=='AbortError'&&current())message('Subdivision boundaries could not load.');}
  finally{if(token===detailEpoch)loading(false);}
 }
 function syncThemeControls(){
  if(!hasViews)return;const definition=viewDefinitions.find(v=>v.id===theme);$('second-layer').previousElementSibling.textContent=definition?.outlineLabel||c.secondLabel+' outlines';
  // The historical snapshot replaces the present-day map, so the dropdown leaves with it.
  const views=viewDefinitions.filter(v=>!v.hidden);
  if(active&&theme==='history')hideMapViewPicker(country);
  else if(active&&views.length)configureMapViewPicker({country,value:theme||c.administrativeView||'administrative',options:[{value:c.administrativeView||'administrative',label:'Administrative'},...views.map(v=>({value:v.id,label:v.label}))],onChange:value=>setTheme(value)});
  else if(active)clearMapViewPicker(country);
  syncHistoryButton();if(historyConfigs[country]?.provinceCards&&theme!=='history')for(const img of sidebar.querySelectorAll('.division-flags > img'))img.hidden=false;if(historyConfigs[country]?.reuseSources){const quizTab=$('tab-quiz');if(quizTab)quizTab.hidden=theme==='history';}const flags=sidebar.querySelector('.division-flags');if(flags)flags.hidden=theme==='history'&&!!standalone&&!(historyConfigs[country]?.provinceCards&&historyView.currentYear===1988&&historyView.datedRecord);
 }
 async function setTheme(next,requestedMode=null,reselect=true){
  if(!hasViews)return;next=viewDefinitions.some(v=>v.id===next)?next:'';
  if(theme===next&&requestedMode===null&&reselect)return;
  const token=++themeEpoch;if(!theme&&next)administrativeMode=mode;
  if(reselect&&theme&&!next&&requestedMode===null)requestedMode=administrativeMode;
  if(theme!==next){theme=next;datedPicker();detailEpoch++;cancel();clearDetails();loading(false);message();syncThemeControls();if(theme==='elections')elections.enter().catch(()=>{if(theme==='elections')message('Election results could not load.');});else{elections?.leave();elections?.renderSummary($('election-summary'));elections?.renderState($('election-card'));}if(theme==='history')await historyView.enter().catch(()=>{if(theme==='history')message('Historical boundaries could not load.');});else{historyView?.leave();historyView?.renderSummary($('history-summary'));historyView?.renderState($('history-card'));}}
  if(token!==themeEpoch||!active)return;
  if(historyConfigs[country]?.reuseSources&&next!=='history'){historyFittedYear=null;if(location.hash.startsWith('#'+country+'/history='))history.replaceState(null,'','#'+country);}
  if(reselect&&datedView()){await reset(false);panel('layers');return;}
  if(reselect){const target=index.get(scope);if(target)await select(target,false,{},requestedMode??(theme?themeLevel():null));else await reset(false);if(token!==themeEpoch||!active)return;if(requestedMode||theme)await setMode(requestedMode||themeLevel(),false,true);panel('layers');}
 }

 function setMode(value=mode,automatic=false,restoring=false){
  if(hasViews&&!automatic&&!restoring&&theme)return setTheme('',value);

  document.getElementById('mode-lock').parentElement.hidden=maxLevel<2;
  if(automatic&&selectionLevelLocked())value=mode;
  if(theme)value=themeLevel();
  if(toggleLevels<maxLevel&&selectionLevelLocked())value=Math.min(value,toggleLevels);
  const toggleMode=Math.min(value,toggleLevels);
  mode=Math.min(maxLevel,[2,3].includes(value)?value:1);if(c.viewportDetails&&mode===3&&!host.isMoving?.()&&!map.isMoving())viewportScope=viewedDetailScope()||scope;document.getElementById('mode-province').textContent=c.firstLabel;document.getElementById('mode-prefecture').textContent=c.secondLabel||'';document.getElementById('mode-province').hidden=maxLevel<2;document.getElementById('mode-prefecture').hidden=maxLevel<2;const third=document.getElementById('mode-third');if(third){third.hidden=toggleLevels<3;third.textContent=communitiesOnly()?'Communities':c.thirdLabel||'';third.setAttribute('aria-pressed',String(toggleMode===3));if(c.thirdLabel)third.onclick=()=>setMode(3);}for(const [id,pressed] of [['mode-province',toggleMode===1],['mode-prefecture',toggleMode===2]])document.getElementById(id).setAttribute('aria-pressed',String(pressed&&!theme));
  if(hasViews)syncThemeControls();
  if(bundled<maxLevel){if(mode===1){detailEpoch++;cancel();if(lazy(2)){remove(country+'-second');for(const v of viewDefinitions)remove(country+'-'+v.id);detailScope=null;}remove(country+'-third');thirdScope=null;loading(false);message();}else if(mode===2){remove(country+'-third');thirdScope=null;}else if(mode===3&&c.exclusiveDetails){remove(country+'-second');detailScope=null;}}sync();if(selected){const streamedCount=streamed&&selected.level===2?streamed.manifest.parentCounts[selected.id]||0:0,list=childRecords(selected);$('subdivisions').hidden=!(list.length||streamedCount);setSubdivisionHeading($('children-heading'),streamedCount?c.settlementLabel:list[0]?.settlement?(c.settlementLabel||'Cities & towns'):theme?viewDefinitions.find(v=>v.id===theme).label:c.thirdScope&&mode===3?(c.localityRelationships?c.thirdLabel:communitiesOnly()?'Communities':'Municipalities & Census places'):levelLabels[(list[0]?.level||selected.level+1)-1]||'Subdivisions',streamedCount||list.length);children();}if(mode>=2&&(scope||c.viewportDetails&&mode===3&&thirdTarget()))return loadDetail();
 }
 function children(){
  if(streamed&&selected?.level===2){void streamChildren();return;}
  const box=$('children');box.replaceChildren();
  if((c.censusPlaces||c.deferChildren)&&!$('subdivisions').open)return;
  const list=childRecords(selected),query=$('child-filter').value.trim(),matches=query?createPlaceSearch(list)(query):list.sort((a,b)=>a.en.localeCompare(b.en));
  let offset=0;
  const append=()=>{const end=c.censusPlaces||c.settlements||c.deferChildren?Math.min(matches.length,offset+100):matches.length,fragment=document.createDocumentFragment();
   for(;offset<end;offset++){const r=matches[offset],button=document.createElement('button');button.type='button';button.className='search-result';button.textContent=names(r).en;button.onclick=()=>select(r);fragment.append(button);}
   box.append(fragment);
   if(offset<matches.length){const more=document.createElement('button');more.type='button';more.className='quiet-button';more.textContent='Show more ('+(matches.length-offset)+' remaining)';more.onclick=()=>{more.remove();append();};box.append(more);}
  };
  append();if(query&&!matches.length){const p=document.createElement('p');p.textContent='No matches.';box.append(p);}
 }
 function renderFlags(record){
  for(const img of sidebar.querySelectorAll('[data-national]'))img.hidden=!!scope&&img.dataset.national!==scope;
  const ownFlag=record.flag||(record.level>1?c.detailFlags?.[record.id]:null);
  const parentFlag=!ownFlag&&record.level===3&&subscope?c.detailFlags?.[subscope]:null;
  const candidate=ownFlag||(parentFlag&&{...parentFlag,scope:(index.get(subscope)?.kind||'Parent')+' flag'});
  if([c.flags[scope],candidate].some(isOptionalFlag))$('optional-flags-option').hidden=false;
  const visible=flag=>flag&&(!isOptionalFlag(flag)||$('optional-flags').checked)?flag:null;
  const flag=visible(record.thematic==='area-codes'&&record.parents?.length>1?null:c.flags[scope]),detailFlag=visible((record.sharedPageId||c.hideInheritedDetailFlag)&&candidate?.file===c.flags[scope]?.file?null:candidate);
  $('flag-source').hidden=!flag;
  if(flag){$('flag-source').href=flag.page;$('flag-source').title=flag.credit+' · '+flag.license;$('flag').src=flag.file;$('flag').alt='Flag of '+(flag.name||index.get(scope).en);}else $('flag').removeAttribute('src');
  $('detail-flag-source').hidden=!detailFlag;
  if(detailFlag){$('detail-flag-source').href=detailFlag.page;$('detail-flag-source').title=detailFlag.credit+' · '+detailFlag.license;$('detail-flag').src=detailFlag.file;$('detail-flag').alt='Flag of '+(detailFlag.name||names(record).en);}else $('detail-flag').removeAttribute('src');
 }
 async function select(record,fit=true,camera={},preferredMode=null){
  pronunciation?.stop();
  if(!active||!ready||host.isBusy()||!record)return;record=index.get(catalogue.selectionAliases?.[record.id])||record;if(record.partial&&streamed){const token=++resolveEpoch,g=generation;loading(true);try{record=await streamed.resolve(record.id);}catch(error){if(token===resolveEpoch&&error.name!=='AbortError')message('This place could not load.');return;}finally{if(token===resolveEpoch)loading(false);}if(token!==resolveEpoch||g!==generation||!record)return;}if(record.controlActor){await reset(false);await controlOverview.select(record.id,{fit});$('search').value='';$('search-results').hidden=true;setRegionBreadcrumb(record,r=>index.get(r===record&&record.replacesLabel===r.parent?index.get(r.parent)?.parent:r===record&&record.parents?.length>1?scope:r.parent),r=>names(r).en,select);document.getElementById('map-shell').dataset.selected='true';panel('layers');return;}controlOverview?.clearSelection();if(hasViews&&record.level>1&&(record.thematic||'')!==theme)await setTheme(record.thematic||'',null,false);
  const epoch=++selectionEpoch;resolveEpoch++;childEpoch++;selected=record;if(streamed){if(record.settlement)index.set(record.id,record);streamed.select(record);}if(c.censusPlaces&&record.incorporated===false&&record.parent!=='US-HI')$('census-places').checked=true;cityLoadingEpoch++;if(record.settlement)cityBorders?.select(record.id);else cityBorders?.clear();loading(false);message();const selectionParent=record.parents?.includes(scope)?scope:record.parent,ancestry=[];let ancestor=record;while(ancestor){ancestry.unshift(ancestor);ancestor=index.get(ancestor===record?selectionParent:ancestor.parent);}scope=record.nonGeographic?null:ancestry.find(r=>r.level===1)?.id||null;if(!scope&&lazy(2))clearDetails();subscope=ancestry.find(r=>r.level===2)?.id;if(c.viewportDetails)viewportScope=scope;
  const pageRecord=sharedPlacePage(record,index);
  const display=c.cardNames?.(pageRecord)||names(pageRecord);
  $('search').value='';$('search-results').hidden=true;$('province').value=scope;nameParts($('kind'),display.kind.toUpperCase(),display.kindLocal?.toLocaleUpperCase(pageRecord.localLang||c.lang));$('name').textContent=display.en;$('name').classList.toggle('long-name',display.en.length>28);$('local').textContent=display.local||'';$('local').hidden=!display.local||display.local===display.en;$('local').lang=display.localLang||pageRecord.localLang||c.lang;$('local').dir=pageRecord.localDir||'auto';$('local').title=pageRecord.localLanguage||'';if(c.nameVariants){$('local-language').textContent=pageRecord.localLanguage||'';$('local-language').hidden=$('local').hidden||!pageRecord.localLanguage;}
  if(c.renderCardNames)c.renderCardNames($('names'),pageRecord);
  else renderRegionalNames($('names'),pageRecord,{shownNames:[display.en,display.local],collapseAfter:c.nameVariants?.collapseAfter??3});
  // Distinguish states such as Lagos from the cities sharing their names.
  const article=catalogue.articles?.[record.id]||catalogue.articles?.[pageRecord.id];
  if(country==='united-states'&&article)setPlaceArticle($('name'),wikipediaArticle('en',article));
  else if(record.kind==='State'&&record.aliases?.includes(display.en+' State'))
   setPlaceArticle($('name'),wikipediaLookup('en',display.en+' State'));
  pronunciation?.set(record.id);
  renderStatus(pageRecord);
  const governmentEn=display.relatedGovernmentEn||display.administrativeEn,governmentLocal=display.relatedGovernmentLocal||display.administrativeLocal;$('administrative').hidden=!governmentEn||country==='turkey'&&pageRecord.level===2;nameParts($('administrative'),governmentEn,governmentLocal);
  if(c.phoneCodes)renderPhoneCard($('phone-card'),pageRecord.phone);
  if(c.areaCodes)renderAreaCodeCard($('area-code-card'),pageRecord,areaData);elections?.renderState($('election-card'),pageRecord);historyView?.renderState($('history-card'),pageRecord);if(c.thematicViews)renderZipCodeCard($('zip-code-card'),pageRecord,viewData.get('zip-codes'));if(c.censusPlaces)renderMunicipalCard($('municipal-card'),pageRecord);
  clearStatistics($('statistics'));renderPlaceOverview($('place-overview'),pageRecord,index,select);if(pageRecord.overview){}else if(pageRecord.thematic&&!pageRecord.hasStatistics||pageRecord.incorporated!==undefined&&!pageRecord.municipalRank&&!pageRecord.municipalPopulation){}else if(pageRecord.settlement)renderStatistics($('statistics'),country+':'+pageRecord.id,settlementStatistics(pageRecord,country+':'+pageRecord.id));else if(c.hasStatistics?c.hasStatistics(pageRecord):pageRecord.level===1)renderStatistics($('statistics'),country+':'+pageRecord.id);
  $('capital-card').hidden=!pageRecord.capital||pageRecord.capital===pageRecord.en;$('capital').textContent=pageRecord.capital||'';
  renderFlags(pageRecord);c.renderDetails?.($('place-overview'),pageRecord,theme);
  $('child-filter').value='';

  $('tab-explore').hidden=false;panel('explore');sidebar.querySelector('.sidebar-scroll').scrollTop=0;setRegionBreadcrumb(pageRecord,r=>sharedPlacePage(index.get(r===pageRecord&&pageRecord.replacesLabel===r.parent?index.get(r.parent)?.parent:r===pageRecord&&pageRecord.parents?.length>1?scope:r.parent),index),r=>names(r).en,select);document.getElementById('map-shell').dataset.selected='true';
  // The camera moves at once while the next level's boundaries load beneath it; a settlement
  // still waits for its city borders, which set where the camera goes.
  const frame=()=>record.boundaryAvailable===false&&!record.navigationBounds?Promise.resolve():host.fit(record.navigationBounds||record.bounds,record.settlement?11:record.level>=2||record.overseas?13:c.homeZoom||10,camera),moving=fit&&record.bounds&&!(cityBorders&&record.settlement)?frame():null;
  await setMode(preferredMode??(record.settlement?(record.selectionMode||c.settlementMode||3):record.sharedPageId?(childRecords(record).length?Math.min(maxLevel,Math.max(...Object.keys(record.sharedGeometryIds).map(Number))+1):record.level):(catalogue.chunks[record.id]?Math.min(record.level+1,maxLevel):record.level)),preferredMode===null,preferredMode!==null);if(epoch!==selectionEpoch||!active)return;if(cityBorders&&record.settlement)await cityDetail(scope,record.id);if(epoch!==selectionEpoch||!active)return;if(moving)await moving;else if(fit&&record.bounds)await frame();
 }
 function renderStatus(record){
  const note=$('status');if(note.matches(':popover-open'))note.hidePopover();
  note.removeAttribute('popover');note.classList.remove('place-status-popover');
  let button=document.getElementById(prefix+'-status-info');if(button)button.hidden=true;
  note.hidden=!record.statusNote;note.replaceChildren();
  if(!record.statusNote)return;
  note.append(document.createTextNode(record.statusNote));
  if(record.statusSource){const a=document.createElement('a');a.href=record.statusSource;a.textContent=record.statusSourceLabel||' UN source';a.target='_blank';a.rel='noopener';note.append(a);}
  if(!record.sharedPageId)return;
  note.setAttribute('popover','auto');note.classList.add('place-status-popover');
  if(!button){button=document.createElement('button');button.id=prefix+'-status-info';button.className='place-status-info';button.type='button';button.textContent='i';button.setAttribute('aria-label','About this jurisdiction');button.setAttribute('popovertarget',note.id);$('kind').after(button);
   button.addEventListener('click',()=>{const rect=button.getBoundingClientRect();note.style.left=Math.max(12,Math.min(rect.left,innerWidth-292))+'px';note.style.top=Math.max(12,Math.min(rect.bottom+8,innerHeight-150))+'px';});
  }
  button.hidden=false;
 }
 function deselect(){
  pronunciation?.clear();selectionEpoch++;resolveEpoch++;childEpoch++;cityLoadingEpoch++;selected=null;streamed?.select(null);cityBorders?.clear();controlOverview?.clearSelection();
  if(historyView?.active&&historyView.datedSelection)historyView.selectDated('');
  renderPlaceOverview($('place-overview'));clearStatistics($('statistics'));renderStatus({});elections?.renderState($('election-card'));historyView?.renderState($('history-card'));
  $('search').value='';$('search-results').hidden=true;$('tab-explore').hidden=true;panel('layers');document.getElementById('breadcrumb-region').hidden=true;document.getElementById('map-shell').dataset.selected='false';sync();
 }
 async function reset(fit=true,camera={}){viewportScope=null;pronunciation?.clear();if(standalone){const view=datedView();if(view?.datedSelection)view.selectDated('');}renderPlaceOverview($('place-overview'));elections?.renderState($('election-card'));historyView?.renderState($('history-card'));renderStatus({});controlOverview?.clearSelection();if(c.thematicViews)renderZipCodeCard($('zip-code-card'));if(c.censusPlaces)renderMunicipalCard($('municipal-card'));if(c.areaCodes)renderAreaCodeCard($('area-code-card'));cityLoadingEpoch++;cityBorders?.clear();if(c.phoneCodes)renderPhoneCard($('phone-card'));clearStatistics($('statistics'));selected=null;streamed?.select(null);childEpoch++;scope=null;subscope=null;for(const img of sidebar.querySelectorAll('[data-national]'))img.hidden=false;selectionEpoch++;detailEpoch++;cancel();if(lazy(2)){remove(country+'-second');for(const v of viewDefinitions)remove(country+'-'+v.id);}if(lazy(3))remove(country+'-third');detailScope=null;thirdScope=null;loading(false);message();$('province').value='';$('tab-explore').hidden=true;panel('layers');document.getElementById('breadcrumb-region').hidden=true;document.getElementById('map-shell').dataset.selected='false';setMode(theme?themeLevel():1,true);if(fit)await host.fit(c.bounds,c.homeZoom||8,globalThis.AtlasCountries.countries[country]?.home?.globeBounds?{...camera,overview:true}:camera);if(c.initialSelection)await select(index.get(c.initialSelection),false);else if(hasCountryProfile)await showCountryProfile();}
 async function warm(){mountSidebar();if(ready)return;if(warming)return warming;const token=generation;const job=(async()=>{await controlOverview?.warm();await capitalDisplay?.warm();if(token!==generation)throw new DOMException('Country changed','AbortError');catalogue??=await loadCompressed(base+'catalogue.bin');if(c.areaCodes&&!areaData)areaData=await loadCompressed(base+'area-codes/catalogue.bin');for(const v of c.thematicViews||[])if(!viewData.has(v.id))viewData.set(v.id,v.available===false?{records:[],chunks:{}}:await loadCompressed(base+v.id+'/catalogue.bin'));if(c.municipalFacts){const loadedFacts=municipalFacts||await fetch(base+c.municipalFacts).then(r=>{if(!r.ok)throw Error('Municipal facts unavailable');return r.json();});if(token!==generation)throw new DOMException('Country changed','AbortError');municipalFacts=loadedFacts;const populationIds=new Set(municipalFacts.populationIds||[]);for(const r of catalogue.records){r.municipalPopulation=populationIds.has(r.id);const f=municipalFacts.records[r.id];if(f){r.municipalRank=f.rank;r.flag=f.flag;}}}if(token!==generation)throw new DOMException('Country changed','AbortError');if(c.settlementManifest&&!streamed){const {createStreamedSettlements}=await import('./streamed-settlements.mjs');const instance=await createStreamedSettlements(map,{country,base,manifestFile:c.settlementManifest,color:c.line,onRecords:streamRecords,onError:()=>{if(active){streamError=true;message('City and town points could not load.');}}});if(token!==generation){instance.dispose();throw new DOMException('Country changed','AbortError');}streamed=instance;settlementLayers=instance.layers;}if(c.settlements&&!c.settlementManifest&&!supplement){const [data,extra]=await Promise.all([c.settlementFile?loadCompressed(base+c.settlementFile):fetch(base+'settlements.json').then(r=>{if(!r.ok)throw Error('Settlement data unavailable');return r.json();}),fetch(base+'place-names-flags.json').then(r=>{if(!r.ok)throw Error('Place names unavailable');return r.json();})]);if(token!==generation)throw new DOMException('Country changed','AbortError');supplement=extra;statisticalAreas=(data.statisticalAreas||[]).map(r=>({...r,parent:r.provinceId,level:4,settlement:true,statisticalArea:true}));settlementAdmissionZooms=data.dotzooms;settlementSelectionAliases=data.selectionAliases||{};settlements=expandSettlementRecords(data).map(r=>({...r,...(c.settlementPresentation==='named-places'?{dotzoom:data.dotzooms?.[r.id]}:{}),parent:r.parentId,level:c.snapshot?1:4,settlement:true,bounds:r.bounds||[[r.center[0]-.04,r.center[1]-.04],[r.center[0]+.04,r.center[1]+.04]]}));enrichPlaces(settlements,supplement);enrichPlaces(catalogue.records,supplement);}
 if((c.settlementBoundaries&&!cityManifest)||(c.phoneCodes&&!phoneData)){const read=file=>fetch(base+file).then(r=>{if(!r.ok)throw Error('City details unavailable');return r.json();});const [manifest,phones]=await Promise.all([c.settlementBoundaries?read('settlement-boundaries/manifest.json'):null,c.phoneCodes?read('phone-codes.json'):null]);if(token!==generation)throw new DOMException('Country changed','AbortError');cityManifest=manifest;phoneData=phones;for(const record of settlements){if(manifest?.cities[record.id])record.bounds=manifest.cities[record.id].bounds;record.phone=phones?.records[record.id];}if(manifest)cityBorders=createSettlementBoundaries(map,{country,base:base+'settlement-boundaries/',manifest,line:c.line,fill:c.selected,onChange:()=>{if(active)updateLabels();}});}
 if(c.areaCodes){$('area-code-coverage').textContent='Assignments: '+areaData.asOf+'. Generalized reference areas.';$('planned-codes').replaceChildren();for(const r of areaData.planned){const p=document.createElement('p');p.textContent=r.code+' · '+r.area+' · '+(r.date||'Date not announced');$('planned-codes').append(p);}$('service-codes').replaceChildren();for(const r of areaData.records.filter(r=>r.nonGeographic)){const b=document.createElement('button');b.type='button';b.className='search-result';b.textContent=r.code+' · '+r.service;b.onclick=()=>select(r);$('service-codes').append(b);}}
 if(c.sharedPlacePages){sharedPageDefinitions??=await fetch(base+c.sharedPlacePages).then(r=>{if(!r.ok)throw Error('Shared place definitions unavailable');return r.json();});if(token!==generation)throw new DOMException('Country changed','AbortError');applySharedPlacePages(catalogue.records,sharedPageDefinitions);}
 index.clear();childrenByParent.clear();labelsByParent.clear();firstRecords=catalogue.records.filter(r=>r.level===1);const add=(buckets,key,r)=>{if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(r);};for(const v of viewDefinitions){const data=v.id==='area-codes'?areaData:viewData.get(v.id);for(const r of data?.labels||[])for(const parent of r.parents||[r.parent])if(parent)add(labelsByParent,v.id+'|'+parent,r);}allRecords().forEach(r=>{if(c.nameAliases)r.aliases=[...new Set([...(r.aliases||[]),...c.nameAliases(r)])];if(c.names){const display=names(r);r.aliases=[...new Set([...(r.aliases||[]),display.en,display.local].filter(Boolean))];}index.set(r.id,r);for(const parent of r.parents||[r.parent])if(parent)add(childrenByParent,(r.thematic||'')+'|'+parent,r);});for(const [alias,target]of Object.entries({...catalogue.selectionAliases,...settlementSelectionAliases}))if(index.has(target))index.set(alias,index.get(target));search??=createPlaceSearch(uniquePlacePages(allRecords()),c.settlementPresentation==='named-places'?{rankGroup:r=>r.settlement&&!r.statisticalArea?(r.kind==='City'?-2:r.kind==='Town'&&r.population?.value>=2500?-1:0):0,compare:(a,b)=>(b.population?.value||0)-(a.population?.value||0)}:c.settlementSearchPriority?{rankGroup:r=>r.settlement?(r.population?.value>=2500?-1:1):0,compare:(a,b)=>(b.population?.value||0)-(a.population?.value||0)}:c.censusPlaces?{rankGroup:(r,q)=>r.thematic&&/[a-z]/i.test(q)&&!/\b(?:zip|code|npa)\b/i.test(q)?1:0}:{});$('province').replaceChildren(new Option('All '+c.name,''));for(const r of (c.snapshot?allRecords():catalogue.records).filter(r=>r.level===1).sort((a,b)=>a.en.localeCompare(b.en)))$('province').append(new Option(r.en,r.id));const payload=await (firstPrefetch||preload());firstPrefetch=null;if(token!==generation)throw new DOMException('Country changed','AbortError');for(const part of payload.levels||[{level:1,...payload}])install(country+'-'+['first','second','third'][part.level-1],part,part.level);if(c.settlements&&!c.settlementManifest){const dots=settlementFeatures(settlements,settlementAdmissionZooms);settlementDots=new Map(dots.features.map(f=>[f.properties.id,f]));selectedSettlementId=null;map.addSource(country+'-settlements',{type:'geojson',promoteId:'id',data:dots});const layers=settlementDotLayers(country+'-settlements',dots,c.line);settlementLayers=layers.map(l=>l.id);for(const layer of layers)map.addLayer(layer);}referencePoints?.install(catalogue.records.filter(r=>r.point));ready=true;})().catch(error=>{if(token===generation){for(const key of [...installed.keys()])remove(key);releaseStream();}throw error;}).finally(()=>{if(warming===job)warming=null;});warming=job;return job;}
 // Parent polygons provide context, but cannot be selected through a locked level.
 function picked(point){const reference=referencePoints?.hit(point);if(reference)return index.get(catalogue.selectionAliases?.[reference.id]||reference.id);const capital=capitalDisplay?.pick(point);if(capital)return index.get(capital);if(c.settlements&&$('settlement-layer').checked&&map.getLayer(country+'-settlements')){const hit=map.queryRenderedFeatures(point,{layers:settlementLayers}).find(f=>settlementDots.has(f.properties.id)&&settlementDotVisible(settlementDots.get(f.properties.id),map.getZoom(),selected?.id));if(hit)return index.get(hit.properties.id);}const city=cityBorders?.pick(point);if(city)return index.get(city);const layers=[...(mode===2&&installed.has(makerKey)?[makerKey+'-fill']:[]),...(mode===3&&(!lazy(3)||thirdScope===thirdTarget())?[country+'-third-fill']:[]),...(mode>=2&&(!lazy(2)||detailScope===scope)?[detailKey()+'-fill']:[]),country+'-first-fill'].filter(id=>map.getLayer(id)&&!(c.viewportDetails&&mode===3&&id!==country+'-third-fill')&&(!selectionLevelLocked()||installed.get(id.slice(0,-5))?.level===mode));if(!layers.length)return;const rawHits=map.queryRenderedFeatures(point,{layers}),waterOverLand=c.localityRelationships&&rawHits.some(f=>f.properties.waterLocality)&&map.getLayer(country+'-first-fill')&&map.queryRenderedFeatures(point,{layers:[country+'-first-fill']}).length>0,hits=waterOverLand?rawHits.filter(f=>!f.properties.waterLocality):rawHits;return layers.map(id=>hits.find(f=>f.layer.id===id)).filter(Boolean).map(f=>index.get(f.properties.id)).find(Boolean);}
 map.on('click',event=>{if(!active||!ready||host.isBusy())return;
  // Historic election borders: a click opens the state that held the place on election day.
  const unit=elections?.active?elections.pick(event.point):historyView?.active?historyView.pick(event.point):null;
  // A unit of its own is framed; a territory or foreign land keeps the camera.
  if(unit?.standalone){fitDated(unit.bounds);return;}
  if(datedView()?.active)return;
  if(unit){const record=index.get(unit.place)||picked(event.point);if(record)select(record,false).then(()=>{if(unit.place&&unit.bounds&&active&&selected?.id===record.id)host.fit(unit.bounds,c.homeZoom||10);});return;}
  select(controlOverview?.picked(event.point)||picked(event.point));});map.on('moveend',updateLabels);map.on('moveend',upgradeDetail);map.on('moveend',refreshViewportDetail);map.on('resize',updateLabels);map.on('resize',refreshViewportDetail);
 let enterSearch=null;
 function renderSearch(records){const box=$('search-results');box.replaceChildren();for(const r of records){const button=document.createElement('button');button.type='button';button.className='search-result';const title=document.createElement('strong'),kind=document.createElement('small');title.textContent=names(r).en;nameParts(kind,r.searchContext||names(r).administrativeEn||r.kind,r.kindLocal);if(r.parent)kind.append(document.createTextNode(' · '+index.get(r.parent)?.en));button.append(title,kind);button.onclick=()=>select(r,true,{maxDuration:c.searchDuration});box.append(button);}if(!box.childNodes.length){const p=document.createElement('p');p.textContent='No matches.';box.append(p);}}
 $('search').oninput=async()=>{const query=$('search').value.trim(),box=$('search-results'),token=++searchEpoch;enterSearch=null;box.replaceChildren();box.hidden=!query;box.setAttribute('aria-busy','false');if(!query||!search)return;const dated=datedView();if(dated?.active){const matches=createPlaceSearch(dated.datedOptions().map(u=>({id:u.id,en:u.name,local:u.local,kind:u.type,aliases:u.aliases})))(query);for(const r of matches.slice(0,30)){const button=document.createElement('button');button.type='button';button.className='search-result';button.textContent=r.en;button.onclick=()=>{fitDated(dated.selectDated(r.id));$('search').value='';box.hidden=true;};box.append(button);}if(!matches.length){const p=document.createElement('p');p.textContent='No matches.';box.append(p);}return;}const local=search(query);if(!streamed){renderSearch(local);return;}box.setAttribute('aria-busy','true');try{const remote=await streamed.search(query);if(token!==searchEpoch||!active||$('search').value.trim()!==query)return;renderSearch(streamed.merge(local,remote,query));}catch(error){if(token!==searchEpoch||!active)return;if(error.name!=='AbortError'){enterSearch=null;renderSearch(local);const note=document.createElement('p');note.textContent='City search unavailable. Try again.';box.append(note);}}finally{if(token===searchEpoch){box.setAttribute('aria-busy','false');if(enterSearch===query){enterSearch=null;box.querySelector('button')?.click();}}}};
 $('search').onkeydown=event=>{if(event.key==='Enter'){if($('search-results').getAttribute('aria-busy')==='true')enterSearch=$('search').value.trim();else $('search-results').querySelector('button')?.click();}if(event.key==='Escape'){searchEpoch++;$('search-results').hidden=true;$('search-results').setAttribute('aria-busy','false');}};$('child-filter').oninput=children;$('child-filter').onkeydown=event=>{if(event.key==='Enter')$('children').querySelector('button')?.click();};
 if(hasCountryProfile)$('tab-country').onclick=showCountryProfile;
 $('province').onchange=()=>$('province').value?select(index.get($('province').value)):reset();$('reset').onclick=()=>reset();$('tab-explore').onclick=()=>panel('explore');$('tab-layers').onclick=()=>panel('layers');$('retry').onclick=()=>streamed?.stats().error?streamed.retry():cityBorders?cityDetail(scope||cityBorders.province,selected?.settlement?selected.id:''):loadDetail();for(const id of ['province-layer',...(c.secondLabel?['second-layer']:[]),...(c.thirdLabel?['third-layer']:[]),'label-layer',...(c.capitalPoints?['capital-layer']:[]),...(c.settlements?['settlement-layer']:[]),...(c.referencePoints?['reference-points']:[])])$(id).onchange=sync;
 if(c.censusPlaces||c.settlementManifest||c.deferChildren)$('subdivisions').ontoggle=()=>{if($('subdivisions').open)children();};
 if(c.censusPlaces)$('census-places').onchange=async()=>{if(selected?.incorporated===false&&!includeCensus())return select(index.get(scope),false,{},3);if(!theme&&mode===3)await loadDetail();sync();if(selected)children();};
 sync();await contexts.ensure();resources.commit();
 firstQuiz=createFirstLevelQuiz(map,host,{country,sidebar,prefix,onActiveChange:sync,hideLabels:clearLabels,records:()=>firstRecords,ready:()=>ready,capture:()=>({id:controlOverview?.selectedId||selected?.id,mode,theme}),begin:async()=>{if(hasViews)await setTheme('',1,false);await reset(false);await setMode(1,false,true);},review:(r,state={})=>{const key=country+'-first',entry=installed.get(key);if(!entry)return;updateOutline(key,entry,r);map.setFilter(key+'-selected',['==',['get','id'],r?.id||'']);map.setPaintProperty(key+'-selected','line-color',r?(state.target?'#926b16':state.wrong?'#b44737':'#548165'):c.line);},restore:async saved=>{if(hasViews)await setTheme(saved.theme||'',null,false);if(saved.id)await select(index.get(saved.id),false,{},saved.mode);else{await reset(false);await setMode(saved.mode,false,true);}panel('layers');}});
function quizMapFor(level=globalThis.AtlasCountries?.countries?.[country]?.quiz?.level||1,getScope=()=>null){return{sidebar,forLevel:quizMapFor,
 review(record){for(const [key,entry]of installed)if(entry.level===level)updateOutline(key,entry,record);},
 records:()=>catalogue?.records||[],fillLayers:()=>[...installed.values()].filter(e=>e.level===level).map(e=>e.layers[0]),lineLayers:()=>[...installed.values()].filter(e=>e.level===level).map(e=>e.layers[1]),
 capture:()=>({id:selected?.id,mode,theme}),async begin(){if(hasViews)await setTheme('',1,false);await reset(false);const scope=getScope();if(scope){await select(index.get(scope),false,{},level);if(lazy(level)&&detailScope!==scope)throw Error('Subdivision boundaries unavailable');}else{await setMode(level,false,true);if(lazy(level))for(const [id,chunk]of Object.entries(catalogue.chunks).filter(([,c])=>c.level===level)){const key=country+'-second-'+id;if(!installed.has(key))install(key,await prepare(chunk.file),level);}}},
 async restore(saved){for(const key of [...installed.keys()])if(key.startsWith(country+'-second-'))remove(key);if(hasViews)await setTheme(saved.theme||'',null,false);if(saved.id)await select(index.get(saved.id),false,{},saved.mode);else{await reset(false);await setMode(saved.mode,false,true);}panel('layers');}};}
  if(country!==globalThis.AtlasEntry?.current)parkSidebar();
  return{prepareMaker,releaseMaker,mount:mountSidebar,quiz:firstQuiz,quizMap:quizMapFor(),setLevelLocked(locked){if(locked&&toggleLevels<mode)return setMode(toggleLevels);},unload(){elections?.dispose();historyView?.dispose();historicBorders?.dispose();snapshotBorders?.dispose();removeEventListener('atlas-history-toggle',toggleHistory);referencePoints?.clear();renderStatus({});releaseStream();capitalDisplay?.dispose();controlOverview?.dispose();if(hasViews)clearMapViewPicker(country);themeEpoch++;generation++;detailEpoch++;selectionEpoch++;cancel();warming=null;cityBorders?.leave();cityBorders=null;cityManifest=phoneData=supplement=settlementAdmissionZooms=undefined;water?.dispose();for(const key of [...installed.keys()])remove(key);for(const id of settlementLayers)if(map.getLayer(id))map.removeLayer(id);if(map.getSource(country+'-settlements'))map.removeSource(country+'-settlements');settlementLayers=[];settlementDots.clear();selectedSettlementId=null;ready=false;areaData=municipalFacts=sharedPageDefinitions=undefined;viewData.clear();catalogue=search=undefined;index.clear();childrenByParent.clear();labelsByParent.clear();firstRecords=[];settlements=[];settlementSelectionAliases={};renderPlaceOverview($('place-overview'));selected=scope=subscope=viewportScope=null;$('province').replaceChildren(new Option('All '+c.name,''));$('children').replaceChildren();$('search-results').replaceChildren();if(c.areaCodes){$('service-codes').replaceChildren();$('planned-codes').replaceChildren();}clearLabels();},hoverAt(point,id){if(!active||!ready||host.isBusy())return;if(!id||historyView?.active){let unit=id?undefined:elections?.hoverAt(point);if(unit===undefined)unit=historyView?.hoverAt(point,id);if(unit!==undefined)return unit;}const r=id?index.get(id):picked(point);return r&&(!selectionLevelLocked()||r.settlement||r.level===mode)?{...r,...names(r),...(r.settlement?{dotSource:country+'-settlements'}:r.point&&referencePoints?{dotSource:referencePoints.source}:{}),...(c.labelLanguages?{overviewNames:placeLines(r,placeLanguage)}:{}),kind:r.settlement?(c.settlementPresentation==='named-places'?r.kind:c.settlementKind||'Settlement'):names(r).kind}:null;},labelLanguages:c.labelLanguages,getLanguage:c.labelLanguages?()=>placeLanguage:undefined,setLanguage:c.labelLanguages?value=>{placeLanguage=c.labelLanguages.some(([id])=>id===value)?value:defaultPlaceLanguage;const selector=sidebar.querySelector('[data-regional-language]');if(selector)selector.value=placeLanguage;updateLabels();}:undefined,bounds:c.bounds,preload,warm,sync,setMode:(value,automatic=false,restoring=false)=>{if(restoring&&hasViews&&theme){administrativeMode=Math.min(maxLevel,[2,3].includes(value)?value:1);return setMode(2,false,true);}return setMode(value,automatic,restoring);},updateLabels,pauseLabels:clearLabels,get ready(){return ready;},get active(){return active;},getSettlementStatus:()=>streamed?.stats()||null,getMode:()=>theme?administrativeMode:mode,deselect,getSelection:()=>historyConfigs[country]?.reuseSources&&historyView?.active?historyView.datedSelection||null:controlOverview?.selectedId||selected?.sharedPageId||selected?.id||null,
  // The top-level unit containing the selection (a county's state), for quiz scopes.
  coversHistoricalLabel:center=>historyView?.coversLabel(center),
  get historicalMemory(){return snapshotBorders?.memory;},
  get historicalActive(){return !!historyView?.active;},
  get historicalYear(){return historyView?.active?historyView.currentYear:null;},
  async setHistoryYear(year){if(!historyView)return;await setTheme('history',null,false);await historyView.setYear(year);},
  hasHistoricalPlace:point=>!!(historyView?.active&&standalone&&historyView.hoverAt(point)),getSelectionRoot:()=>{let r=selected;while(r?.parent&&index.get(r.parent))r=index.get(r.parent);return r?.id||null;},getScope:()=>theme||c.administrativeView||'',restore:async (id,savedScope)=>{if(hasViews)await setTheme(savedScope||'',null,false);if(historyConfigs[country]?.reuseSources&&historyView?.active){historyView.selectDated(id);return;}await restoreRecord(id);},async enter(fit=true){
   themeEpoch++;
   theme='';
   if(hasViews)syncThemeControls();
   await warm();
   cityBorders?.enter();
   active=true;
   if(historyView)addEventListener('atlas-history-toggle',toggleHistory);
   if(referencePoints)referencePoints.install(catalogue.records.filter(r=>r.point));
   sidebar.hidden=false;
   await reset(fit);
   sync();
  },leave(){historyFittedYear=null;removeEventListener('atlas-history-toggle',toggleHistory);mountSidebar();pronunciation?.clear();elections?.leave();historyView?.leave();renderStatus({});releaseStream();capitalDisplay?.dispose();controlOverview?.leave();if(hasViews)clearMapViewPicker(country);themeEpoch++;if(c.areaCodes)renderAreaCodeCard($('area-code-card'));$('optional-flags').checked=false;$('source-options').open=false;water?.dispose();document.getElementById('mode-lock').parentElement.hidden=false;cityLoadingEpoch++;cityBorders?.leave();if(c.phoneCodes)renderPhoneCard($('phone-card'));if(c.settlements){for(const id of settlementLayers)if(map.getLayer(id))map.removeLayer(id);if(map.getSource(country+'-settlements'))map.removeSource(country+'-settlements');settlementLayers=[];settlementDots.clear();selectedSettlementId=null;}clearStatistics($('statistics'));renderPlaceOverview($('place-overview'));generation++;detailEpoch++;selectionEpoch++;active=false;referencePoints?.clear();sidebar.hidden=true;cancel();warming=null;clearLabels();for(const key of [...installed.keys()])remove(key);ready=false;selected=null;scope=null;subscope=null;viewportScope=null;detailScope=null;thirdScope=null;loading(false);sync();parkSidebar();},home:()=>firstQuiz?.active?firstQuiz.end():reset(),viewParent:(camera={})=>{const page=sharedPlacePage(selected,index);return page?.parent?select(index.get(page.parent),true,camera):reset(true,camera);},random(){const dated=datedView();if(dated?.active){const units=dated.datedOptions();if(units.length)fitDated(dated.selectDated(units[Math.floor(Math.random()*units.length)].id));return;}const list=(theme&&themedData()?themedData().records.filter(r=>!r.nonGeographic&&r.bounds):catalogue.records.filter(visiblePlace)).filter(r=>r.level===mode&&(!lazy(mode)||mode===1||theme&&!scope||r.parent===(mode===3?thirdTarget():scope)));if(list.length)select(list[Math.floor(Math.random()*list.length)]);}};
 }catch(error){contexts?.dispose();resources.dispose();sidebar?.remove();throw error;}
}
