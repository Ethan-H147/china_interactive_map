const createPlaceSearch=(...args)=>window.AtlasPlaceSearch.createPlaceSearch(...args);
const $=id=>document.getElementById(id);
const english={110000:'Beijing',120000:'Tianjin',130000:'Hebei',140000:'Shanxi',150000:'Inner Mongolia',210000:'Liaoning',220000:'Jilin',230000:'Heilongjiang',310000:'Shanghai',320000:'Jiangsu',330000:'Zhejiang',340000:'Anhui',350000:'Fujian',360000:'Jiangxi',370000:'Shandong',410000:'Henan',420000:'Hubei',430000:'Hunan',440000:'Guangdong',450000:'Guangxi',460000:'Hainan',500000:'Chongqing',510000:'Sichuan',520000:'Guizhou',530000:'Yunnan',540000:'Tibet',610000:'Shaanxi',620000:'Gansu',630000:'Qinghai',640000:'Ningxia',650000:'Xinjiang',710000:'Taiwan',810000:'Hong Kong',820000:'Macao'};
const reducedMotion={get matches(){return window.AtlasSettings.prefersReducedMotion();}};
let atlasStarting=true,restoringView=false;
let zoomLock;
const initialCountry=window.AtlasEntry?.initial;
const lowMemory=!!window.AtlasEntry?.lowMemory;
let chinaCountyScope;
const registry=window.AtlasCountries;
// A polar country opens on the globe overview, ahead of the shared land and other countries (init).
const overviewStart=!!registry.countries[initialCountry]?.polar;
const map=window.AtlasEntry.map;
// A tall phone viewport must not force a wide country back toward the equator.
const phoneCameraQuery=matchMedia('(max-width:760px)');
function constrainPhoneCamera(center,zoom){const camera=window.AtlasGlobeNavigation.constrainCamera(center,zoom,{free:!!registry.countries[document.documentElement.dataset.atlas]?.freeGlobePan&&map.getProjection?.()?.type==='globe',minZoom:map.getMinZoom(),maxZoom:map.getMaxZoom()});return {...camera,center:new maplibregl.LngLat(camera.center.lng,camera.center.lat)};}
function syncPhoneCamera(){map.setTransformConstrain(phoneCameraQuery.matches||registry.countries[document.documentElement.dataset.atlas]?.polar?constrainPhoneCamera:null);}
phoneCameraQuery.addEventListener('change',syncPhoneCamera);syncPhoneCamera();
window.AtlasGlobeRendererController=window.AtlasGlobeRenderer.attachGlobeRenderer(map);
window.AtlasPerformanceController=window.AtlasPerformance.attach(map,{refreshLabels:updateLabels});
const mapScene=window.AtlasMapScene.createMapScene(map);
map.touchZoomRotate.disableRotation();map.keyboard.disableRotation();
window.AtlasRegionColorController=window.AtlasRegionColors.createRegionColors(map,{changed:()=>saveViewSoon(),
 makerAtlas:()=>currentAtlas(),
 selectFirstLevel:()=>{
  if(atlasMode!=='china'){$('mode-province').click();return;}
  clearHover();setMode('province');syncLayers();updateLabels();
  return ()=>{if(atlasMode==='china')syncLayers();};
 },
 getLevel:()=>currentAtlas()?.getMode?.()||($('mode-province').getAttribute('aria-pressed')==='true'?1:2)});
// Motion previews download after the first view is usable; until then camera
// movement renders the full map directly.
let finishStartup;const startupFinished=new Promise(resolve=>finishStartup=resolve);
const motionRenderer=window.AtlasMotion.createMotionRenderer(map,initialCountry,{startAfter:startupFinished});
map.addControl(new maplibregl.AttributionControl({compact:true,customAttribution:'Country silhouettes: Natural Earth · IBGE · IGN · IGM / IDE Uruguay | World land: <a href="https://www.naturalearthdata.com/">Natural Earth</a> (public domain) | Malaysia: <a href="https://github.com/dosm-malaysia/data-open/tree/main/datasets/geodata">DOSM</a> | Singapore: <a href="https://data.gov.sg/datasets/d_29f066d67df3eae91df8a42f443863c8/view">SLA</a> (Singapore Open Data Licence) | Boundaries: <a href="https://datav.aliyun.com/portal/school/atlas/area_selector" target="_blank" rel="noopener">DataV</a> · <a href="https://data.gov.tw/dataset/7442" target="_blank" rel="noopener">NLSC</a> · <a href="https://data.gov.tw/dataset/7441" target="_blank" rel="noopener">NLSC townships</a> · <a href="https://github.com/xiangyuecn/AreaCity-JsSpider-StatsGov" target="_blank" rel="noopener">AreaCity</a> · <a href="https://portal.csdi.gov.hk/csdi-webpage/metadata/landsd_rcd_1637221775627_85634/html" target="_blank" rel="noopener">© HK SAR Government</a> · <a href="https://webmap.gis.gov.mo/MapGIS/index.html" target="_blank" rel="noopener">Macao Government</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>'}));
window.AtlasMapSources.setupMapSources(map);


const labels=[];
const countryLabels=window.AtlasLabels.createCountryLabels(map,{allows:country=>window.AtlasDev.allows(country)});
let labelFrame;
const sourceFor=r=>r.feature.properties.parentCity?'city-districts':r.feature.properties.level==='province'?'provinces':isPrefectureLevel(r.feature.properties)?'prefectures':'others';
// Selection strokes are separate high-resolution files. Their layers start
// empty. Fetch only the level that first needs an outline, including quizzes.
// Key by source instance so leaving and revisiting China loads the new source.
const requestedEdges=new WeakSet();
function setRegionState(region,state){
 if(!region.feature.geometry)return;
 const source=sourceFor(region),edge=source+'-selection-edges';
 if(source!=='city-districts'&&(state.selected||state.quizTarget||state.quizCorrect||state.quizWrong)){
  const target=map.getSource(edge);
  if(target&&!requestedEdges.has(target)){
   requestedEdges.add(target);
   window.AtlasChinaMobile.setSourceData(map,edge,window.AtlasChinaMobile.mobileChinaUrl(edge)).catch(error=>{
    requestedEdges.delete(target);console.warn('Selection outline unavailable',edge,error);
   });
  }
 }
 for(const id of [source,edge])window.AtlasMotion.setFeatureState(map,{source:id,id:region.feature.properties.adcode},state);
}
function layerVisible(id,visible){const value=visible?'visible':'none';for(const key of [id,id+'-repaired'])if(map.getLayer(key)&&mapScene.baseVisibility(key)!==value)map.setLayoutProperty(key,'visibility',value);}
function syncCountryFills(){
  for(const id of ['province-fill','province-fragment-fill'])layerVisible(id,atlasMode==='china'&&chinaReady&&!countrySwitching&&!chinaHistory?.replacesLand);
  layerVisible('china-context',atlasMode!=='china'||!chinaReady||countrySwitching);
}
function syncLayers(){
  syncDistrictLayers();
  const ids=['prefecture-fill','prefecture-fragment-fill','prefecture-lines','prefecture-selection','other-fill','other-lines','other-selection','province-selection','province-lines'];
  if(atlasMode!=='china'||countrySwitching||historyActive()){for(const id of ids)layerVisible(id,false);return;}
  if(activeChinaQuiz()){const prefectures=chinaPrefectureQuiz?.active;for(const id of ids)layerVisible(id,id==='province-lines'||prefectures&&['prefecture-fill','prefecture-fragment-fill','prefecture-lines','prefecture-selection'].includes(id));return;}
  if(quiz.active){for(const id of ['other-fill','other-lines','other-selection','province-selection'])layerVisible(id,false);for(const id of ['prefecture-fill','prefecture-fragment-fill','prefecture-lines','prefecture-selection','province-lines'])layerVisible(id,true);return;}
  const painting=map.getCanvas().classList.contains('maker-active');
  const pref=!painting&&$('prefecture-layer').checked,other=!painting&&$('other-layer').checked,prov=$('province-layer').checked;
  for(const id of ['prefecture-fill','prefecture-fragment-fill','prefecture-lines','prefecture-selection'])layerVisible(id,pref);
  for(const id of ['other-fill','other-lines','other-selection'])layerVisible(id,other);
  layerVisible('province-lines',prov);
  layerVisible('province-selection',true);
}
const fillColors=['#efe2c8','#eee6d5','#f2e9d6','#e9ddc3','#f4e6d0','#e9e0ca'];
const provinceLayers=new Map(),detailLayers=new Map(),regionIndex=[];
let regionNames={},regionPopulation,provincePopulation,xinjiangAdministration,explorer;
// Prefectures with county-level divisions, shared by public and developer views.
let districtCities=new Set();
function districtScope(){const p=selected?.layer.feature.properties;return p?.parentCity||(districtCities.has(p?.adcode)?p.adcode:null);}
function districtsVisible(){return atlasMode==='china'&&!quiz.active&&!!districtScope()&&$('other-layer').checked&&$('map-shell').dataset.level==='prefecture';}
function syncDistrictLayers(){
  const scope=districtsVisible()?districtScope():null;
  if(chinaCountyScope)chinaCountyScope.ensure(scope).catch(error=>console.warn('China county area',error));
  const visible=districtsVisible()&&chinaCountyScope?.loaded===scope,filter=['==',['get','parentCity'],districtScope()||0];
  for(const id of ['city-district-fill','city-district-lines','city-district-selection'])if(map.getLayer(id)){map.setFilter(id,filter);layerVisible(id,visible);}
}
let provinceFeatures=[],manifest,selected=null,allReady=false,cameraBusy=false,activeCode=null,finishNavigation=null,hovered=null;
let chinaFirstQuiz,chinaPrefectureQuiz,chinaCityQuiz,chinaMiscQuiz;
// Every China division uses the shared quiz controller and installed map layers.
const activeChinaQuiz=()=>chinaMiscQuiz?.active?chinaMiscQuiz:chinaFirstQuiz?.active?chinaFirstQuiz:chinaCityQuiz?.active?chinaCityQuiz:chinaPrefectureQuiz?.active?chinaPrefectureQuiz:null;
const quiz={active:false,round:null,pool:[],saved:null,highlighted:[],reviewLayer:null};
let failedCountry=null,recoveringCountry=false,chinaReady=false,chinaLoading,countrySwitching=false,countryEpoch=0,requestedCountry,countryPreparation,countryLoadFailed=false;
// Keep all county search records; load boundary geometry for the selected area.
let chinaCounties=false,chinaCountiesLoading=null,chinaArticles;
function chinaComparisonLayers(){
 const seen=new Set();
 return [...provinceLayers.values(),...regionByCode.values()].filter(layer=>{
  const code=layer.feature.properties.adcode;
  if(seen.has(code))return false;
  seen.add(code);return true;
 });
}
const chinaCountyRecords=()=>Promise.all([json('data/china-counties-regions.json'),json('data/china-county-names.json'),json('data/taiwan-townships/index.json')]);
function loadChinaCounties(records){
 return chinaCountiesLoading??=(async()=>{
  const [regions,names,taiwan]=await (records||chinaCountyRecords());
  regions.districts.push(...taiwan.districts);Object.assign(names.regions,taiwan.names);
  Object.assign(regionNames,names.regions);Object.assign(chinaArticles.regions,names.articles);
  // The five-city districts leave the index; the counties (the five cities' refined ones among them) take their place.
  const selectedCode=selected?.layer.feature.properties.parentCity?selected.layer.feature.properties.adcode:null;
  for(let i=regionIndex.length-1;i>=0;i--)if(regionIndex[i].layer.feature.properties.parentCity){regionByCode.delete(regionIndex[i].layer.feature.properties.adcode);regionIndex.splice(i,1);}
  for(const code of districtCities){const list=detailLayers.get(code);if(list)detailLayers.set(code,list.filter(l=>!l.feature.properties.parentCity));}
  districtCities=new Set(regions.districts.map(f=>f.properties.parentCity));
  for(const f of regions.districts){const code=f.properties.parentCity;if(!detailLayers.has(code))detailLayers.set(code,[]);detailLayers.get(code).push(bindRegion(f,f.properties.provinceCode));}
  if(selectedCode&&regionByCode.get(selectedCode))selected.layer=regionByCode.get(selectedCode);
  comparison.register('china',{regions:chinaComparisonLayers(),name:englishName,kind,provincePopulation,regionPopulation});
  chinaCounties=true;chinaSearch=null;syncLayers();
 })().catch(error=>{chinaCountiesLoading=null;throw error;});
}
let comparison, modernContext;
// Each country's own adapter, created in init; the regional collections hold portals per country.
const atlases={};
// Portals are added after China's first view; a country switch requested before then waits for them.
let atlasesReady=false,finishAtlases;const atlasesSetup=new Promise(resolve=>finishAtlases=resolve);
let normalProvinceColors,atlasMode='china',southernAfrica,europe,capitalDisplay,waterDisplay,satelliteDisplay,placeTools;
const regionByCode=new Map();
const homeBounds=[[73,17.3],[135.5,54]];
const overview=window.AtlasLabels.createHoverOverview(map,{onHover:window.AtlasRegionColorController.hoverAt,highlight:place=>mapScene.hoverPlace(place),blocked:()=>cameraBusy||countrySwitching||!allReady||quiz.active,resolve:(point,id)=>{if(atlasMode!=='china')return currentAtlas()?.hoverAt?.(point,id);if(historyActive())return id?null:chinaHistory.hoverAt(point);const region=id?(regionByCode.get(Number(id))||regionByCode.get(id)):pickedRegion(point);if(!region)return;const p=region.feature.properties;return {id:p.adcode,en:englishName(p),local:p.name,kind:kind(p)};}});
// Historical snapshot (china-history.mjs), loaded when the header button is first pressed.
let chinaHistory=null,chinaHistoryLoading=null;
const historyActive=()=>atlasMode==='china'&&!!chinaHistory?.active;
function historyStatus(text){$('status').textContent=text||'';$('status').hidden=!text;}
function loadChinaHistory(){
 return chinaHistoryLoading??=import('./china-history.mjs').then(m=>chinaHistory=m.attachChinaHistory(map,{$,scene:mapScene,reset,clearSelection,showPanel,syncLayers,syncLand:()=>{syncCountryFills();syncPortals(atlasMode);},createSearch:createPlaceSearch,clearSearch,updateLabels,status:historyStatus,fit:bounds=>navigateBounds(bounds,{paddingTopLeft:[35,70],paddingBottomRight:[55,65],maxZoom:7})})).catch(error=>{chinaHistoryLoading=null;throw error;});
}
addEventListener('atlas-history-toggle',()=>{
 if(atlasMode!=='china'||!allReady||countrySwitching||quiz.active)return;
 loadChinaHistory().then(h=>{if(atlasMode==='china'&&!quiz.active)h.set(!h.active);}).catch(()=>historyStatus('Historical boundaries could not load.'));
});
function clearHover(hideOverview=true){if(hovered){setRegionState(hovered,{hover:false});hovered=null;}if(hideOverview)overview.clear();map.getCanvas().style.cursor='';}
map.on('movestart',clearHover);
const shortName=n=>n.replace(/壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区|特別行政區|省|市/g,'');
const provinceTypes={110000:'Municipality',120000:'Municipality',310000:'Municipality',500000:'Municipality',150000:'Autonomous Region',450000:'Zhuang Autonomous Region',540000:'Autonomous Region',640000:'Hui Autonomous Region',650000:'Uyghur Autonomous Region',810000:'Special Administrative Region',820000:'Special Administrative Region'};
function englishName(p){return p.level==='province'?english[p.adcode]:regionNames[p.adcode]?.en||p.name;}
function bilingualName(p){return englishName(p)+' · '+p.name;}
function renderRegionFlag(p){
  const flags={710000:['roc','Republic of China'],810000:['hk','Hong Kong'],820000:['mo','Macau']};
  const [asset,name]=flags[p.provinceCode||p.adcode]||['prc','People’s Republic of China'],flag=$('selection-flag');
  flag.src='vendor/flag-'+asset+'.svg';
  flag.alt='Flag of '+(/China$/.test(name)?'the ':'')+name;
  flag.title=name;
}
function renderRegionNames(p){
  const name=englishName(p);
  $('selection-name').textContent=name;$('selection-name').classList.toggle('long-name',name.length>28);
  $('selection-chinese').textContent=p.name;
  $('selection-chinese').lang=[710000,810000,820000].includes(p.provinceCode||p.adcode)?'zh-Hant':'zh-Hans';
  const container=$('selection-regional'),names=regionNames[p.adcode]?.regional||[];
  container.replaceChildren();container.hidden=!names.length;
  for(const n of names){
    const row=document.createElement('div');row.className='regional-name';
    const caption=document.createElement('span');caption.className='name-caption';caption.textContent=n.language;
    const text=document.createElement('p');text.className='regional-text';text.lang=n.lang;text.dir=n.dir;text.dataset.vertical=String(n.vertical);text.textContent=n.text;
    caption.lang='en';row.append(caption,text);container.append(row);
  }
  window.AtlasChinaPage.setChinaPronunciation(p);
}
function renderPopulation(p){
  const panel=$('population'),provinceRecord=p.level==='province'?provincePopulation.china[p.adcode]:null,record=provinceRecord||regionPopulation.regions[p.adcode];
  $('population-boundaries').hidden=!!provinceRecord;
  $('population-source').textContent=provinceRecord?.sourceLabel||record?.sourceLabel||'Wikipedia: population data';
  panel.hidden=!record;
  if(!record)return;
  window.AtlasChinaPage.renderPopulationMetrics(record,{province:!!provinceRecord,scope:provinceRecord?.measure});
  const dates={'2020-11-01':'1 November 2020','2020年底':'End of 2020','2020第四季度':'Fourth quarter of 2020'};
  $('population-date').textContent=provinceRecord?.dateLabel||dates[record.date]||record.date;window.AtlasTypography.splitMetadata($('population-date'));
  $('population-source').href=provinceRecord?.sourceUrl||record.sourceUrl||regionPopulation.source.revisionUrl;
  $('population-source').title=provinceRecord?.sourceLabel||record.sourceLabel||'Wikipedia: '+record.name;
  const census=provinceRecord?regionPopulation.census?.provinces[p.adcode]:record.census,differences=census?.differences||[],labels={total:'Total',towns:'Cities and towns',urbanCore:'Urban core'};
  const quality=[];
  if(record.inconsistent)quality.push('The source’s population figures are inconsistent.');
  if(differences.length)quality.push('Differs from the supplied 2020 census workbook: '+differences.map(d=>labels[d.field]+' '+d.website.toLocaleString('en-US')+' on website; '+d.workbook.toLocaleString('en-US')+' in workbook ('+d.cell+')').join('. ')+'.');
  if(record.scopeNote)quality.push(record.scopeNote);
  $('population-quality').textContent=quality.join(' ');$('population-quality').hidden=!quality.length;
  const censusRows=census?.components?.map(c=>c.row).join(', ')||census?.row;
  $('population-quality').title=census?'Workbook: '+census.workbook+'; '+census.sheet+' row '+censusRows+'; PDF pages '+census.pdfPages.join('–'):'';
  $('population-source').title+=(record.sourceLabel==='2020 census: Table 1'&&census?' — '+census.sheet+' row '+censusRows+'; PDF pages '+census.pdfPages.join('–'):'');
}
function isPrefectureLevel(p){return window.AtlasChinaLevels.isPrefectureLevel(p);}
function kind(p){
  if(p.adminType)return p.adminType;
  if(p.adcode===710000)return 'Region';
  if(p.level==='province')return provinceTypes[p.adcode]||'Province';
  if(p.level==='district')return 'District';
  if(String(p.adcode).slice(2,4)==='90'){
    if(p.name.endsWith('市'))return 'Directly administered county-level city';
    if(p.name.endsWith('自治县'))return 'Directly administered autonomous county';
    if(p.name.endsWith('林区'))return 'Directly administered forestry district';
    return 'Directly administered county';
  }
  if(p.name.endsWith('自治州'))return 'Autonomous Prefecture';
  if(p.name.endsWith('地区'))return 'Prefecture';
  if(p.name.endsWith('盟'))return 'League';
  return 'Prefecture-level City';
}
function syncMapActivity(){
  const busy=countrySwitching||cameraBusy;
  $('map-shell').setAttribute('aria-busy',String(atlasStarting||busy));
  $('moving-indicator').hidden=atlasStarting||!busy;
  $('map-activity-label').textContent=countrySwitching?'Loading '+window.AtlasEntry.countries[requestedCountry].en+' map':'Map moving';
}
const quizOverlayInstances=new Map();
function activeCountryQuiz(){const atlas=currentAtlas();return atlas?.footballQuiz?.active?atlas.footballQuiz:atlas?.countyQuiz?.active?atlas.countyQuiz:atlas?.cityQuiz?.active?atlas.cityQuiz:atlas?.quiz;}
function mountCountryQuiz(){
 if(!allReady||countrySwitching||!archipelagoHost)return;
 const atlas=currentAtlas();if(atlas?.ready&&registry.countries[atlasMode].quiz?.mapQuiz&&!atlas.quiz){const overlay=window.AtlasMapQuiz.attachMapQuiz(map,archipelagoHost,atlasMode,atlas);if(overlay)quizOverlayInstances.set(atlasMode,overlay);}
 if(atlas?.ready&&registry.countries[atlasMode].quiz?.counties&&!atlas.countyQuiz){const county=window.AtlasUsCountyQuiz.attachUsCountyQuiz(map,archipelagoHost,atlas);if(county)quizOverlayInstances.set(atlasMode,county);}
 if(atlas?.ready&&(registry.countries[atlasMode].quiz?.cities||registry.countries[atlasMode].quiz?.football)&&!registry.countries[atlasMode].quiz.counties&&atlasMode!=='china'&&atlas.quiz&&!atlas.cityQuiz){const cities=window.AtlasCityQuiz.attachCityQuiz(map,archipelagoHost,atlas,atlasMode);if(cities)quizOverlayInstances.set(atlasMode+':cities',cities);}
 for(const [country,overlay]of quizOverlayInstances)overlay.setCountryActive(country.split(':')[0]===atlasMode);
}
function controls(){
  syncMapActivity();mountCountryQuiz();
  const koreaLoading=atlasMode!=='china'&&!currentAtlas()?.ready;
  document.querySelectorAll('[data-nav]').forEach(el=>{const disabled=atlasStarting||countrySwitching||(cameraBusy&&el.matches('input[type="checkbox"],input[type="range"]'))||!allReady||koreaLoading||(quiz.active&&!['home','zoom-in','zoom-out','fit-map','satellite-layer','satellite-opacity'].includes(el.id));if(el.disabled!==disabled)el.disabled=disabled;});
  document.querySelectorAll('[data-quiz-nav]').forEach(el=>el.disabled=cameraBusy||!allReady);
  for(const id of ['tab-explore','tab-layers'])$(id).disabled=quiz.active;

}
function setMode(mode,automatic=false){if(automatic&&$('mode-lock')?.getAttribute?.('aria-pressed')==='true')mode=$('mode-province').getAttribute('aria-pressed')==='true'?'province':'prefecture';$('map-shell').dataset.level=mode;$('mode-province').setAttribute('aria-pressed',String(mode==='province'));$('mode-prefecture').setAttribute('aria-pressed',String(mode==='prefecture'));$('map-hint').textContent=mode==='province'?'Select a province':'Select a subdivision';}
const interactionNames=['dragPan','scrollZoom','doubleClickZoom','touchZoomRotate','boxZoom','keyboard'];
let enabledInteractions=[];
function lockCamera(){
  if(!cameraBusy)enabledInteractions=interactionNames.filter(name=>map[name]?.isEnabled());
  cameraBusy=true;renderPipeline.pause();controls();

  countryLabels.clear();labels.forEach(label=>label.remove());labels.length=0;currentAtlas()?.pauseLabels();
  clearHover();
}
function unlockCamera(){cameraBusy=false;renderPipeline.resume();enabledInteractions.forEach(name=>map[name].enable());enabledInteractions=[];controls();updateLabels();}
const fitCountry=(bounds,maxZoom,camera={})=>navigateBounds(bounds,window.AtlasInteractionPolicy.cameraOptions(bounds,maxZoom,camera).options);
// While an Elections map view shows its dock, fits keep their target above it; other views keep their usual padding.
function electionInset(padding){const dock=document.querySelector('.election-dock:not([hidden])');if(!dock)return padding;const box=map.getContainer().getBoundingClientRect(),cover=Math.round(box.bottom-dock.getBoundingClientRect().top)+12;return{...padding,bottom:Math.max(padding.bottom,Math.min(cover,box.height-padding.top-120))};}
function navigationOptions(options={}){const top=options.paddingTopLeft||options.padding||[35,76],bottom=options.paddingBottomRight||options.padding||[55,55];return{padding:electionInset(window.AtlasSheet?.navigationPadding({selection:options.overview===undefined?!!(atlasMode==='china'?selected:currentAtlas()?.getSelection()):!options.overview})||{left:top[0],top:top[1],right:bottom[0],bottom:bottom[1]}),maxZoom:Number.isFinite(options.maxZoom)?options.maxZoom:11,retainPadding:false};}
let navigationEpoch=0,navigationCleanup,previewStart;
function cancelNavigation(){navigationEpoch++;navigationCleanup?.(false);navigationCleanup=null;finishNavigation=null;map.stop();}
// The latest fit is repeated when the election dock appears or leaves, so the map clears it and then returns to its usual framing.
let lastNavigation=null;
// An automatic fit can be repeated after rotation. Respect manual pans and zooms.
map.on('movestart',event=>{if(event.originalEvent&&lastNavigation)lastNavigation.adjusted=true;});
window.addEventListener('atlas-map-insets',()=>{if(lastNavigation?.mode===atlasMode&&!quiz.active&&!countrySwitching&&!atlasStarting&&!lastNavigation.options.camera)navigateBounds(lastNavigation.bounds,lastNavigation.options);});
function countryOverviewBounds(country){
 const home=registry.countries[country]?.home;
 return map.getProjection?.()?.type==='globe'&&home?.globeBounds?home.globeBounds:home?.bounds;
}
async function navigateBounds(bounds,options={},animate=true){
 if(zoomLock&&!zoomLock.allows({manual:options.manual,initial:atlasStarting,restoring:restoringView})){updateLabels();saveViewSoon();return true;}
 if(options.overview&&registry.countries[atlasMode]?.home?.globeBounds)bounds=countryOverviewBounds(atlasMode)||bounds;
 if(registry.countries[atlasMode]?.polar&&options.overview&&!options.camera)options={...options,camera:currentAtlas()?.homeCamera()};
 cancelNavigation();lastNavigation={bounds,options,mode:atlasMode};const epoch=navigationEpoch,cameraOptions=navigationOptions(options);
 if(!animate||reducedMotion.matches||atlasStarting||restoringView){await motionRenderer.end();const target=options.camera||window.AtlasCameraFit.cameraForBounds(map,bounds,cameraOptions);if(target)map.jumpTo(target);unlockCamera();return !!target;}
 lockCamera();
 if(!previewStart)previewStart=motionRenderer.begin().catch(error=>console.warn('Motion preview:',error.message)).finally(()=>previewStart=null);
 await previewStart;if(epoch!==navigationEpoch)return false;
 if(atlasMode!=='china'&&!await renderPipeline.paintFill()){
  if(epoch===navigationEpoch){await motionRenderer.end({interactive:true});if(epoch===navigationEpoch)unlockCamera();}
  return false;
 }
 if(epoch!==navigationEpoch)return false;
 const target=options.camera||window.AtlasCameraFit.cameraForBounds(map,bounds,cameraOptions);if(!target){unlockCamera();return false;}
 const point=map.project(target.center),size=map.getContainer();
 const distance=Math.hypot(point.x-size.clientWidth/2,point.y-size.clientHeight/2)/Math.max(1,Math.min(size.clientWidth,size.clientHeight));
 const zoomDelta=Math.abs(target.zoom-map.getZoom());const far=distance>1.15||zoomDelta>2;
 return new Promise(resolve=>{
  let timer;const cleanup=value=>{map.off('moveend',finish);clearTimeout(timer);resolve(value);};
  const finish=async()=>{if(epoch!==navigationEpoch)return;cleanup(true);navigationCleanup=null;finishNavigation=null;await motionRenderer.end();if(epoch===navigationEpoch){unlockCamera();saveViewSoon();}};
  navigationCleanup=cleanup;finishNavigation=finish;map.once('moveend',finish);
  // A throttled background tab can stall the flight. Land on the target so the
  // camera never stays over the previous country while the new one is active.
  timer=setTimeout(()=>{if(epoch!==navigationEpoch)return;map.jumpTo(target);},1600);
  const duration=far?Math.min(1000,650+distance*50):Math.min(460,220+distance*140+zoomDelta*65);
  const movement={...target,retainPadding:false,duration:Number.isFinite(options.maxDuration)?Math.min(duration,Math.max(120,options.maxDuration)):duration,easing:t=>1-Math.pow(1-t,3)};
  if(far)map.flyTo({...movement,curve:1.3});else map.easeTo(movement);
 });
}
for(const type of ['mousedown','touchstart','wheel','keydown'])map.getCanvas().addEventListener(type,()=>{if(!cameraBusy)return;cancelNavigation();const epoch=navigationEpoch;Promise.resolve(motionRenderer.end({interactive:true})).then(()=>{if(epoch===navigationEpoch)unlockCamera();});},{passive:true});
function fitHome(animate=false,camera={}){return navigateBounds(homeBounds,{paddingTopLeft:[28,65],paddingBottomRight:[55,65],overview:true,manual:camera.manual===true},animate);}
zoomLock=window.AtlasZoomLock.createZoomLock($('zoom-lock'),{onLock(){cancelNavigation();const epoch=navigationEpoch;Promise.resolve(motionRenderer.end()).then(()=>{if(epoch===navigationEpoch)unlockCamera();});}});
fitHome();

function showPanel(panel){if(quiz.active&&panel!=='quiz')return;for(const name of ['explore','layers','quiz','extra']){$(name+'-panel').hidden=name!==panel;$('tab-'+name).setAttribute('aria-pressed',String(name===panel));}}
function clearSelection(){window.AtlasChinaPage.clearChinaPronunciation();window.AtlasDev?.resetSequence();if(selected){setRegionState(selected.layer,{selected:false});selected=null;}}
function clearSearch(){$('search').value='';$('search-results').hidden=true;$('search-results').replaceChildren();}
function reset(camera={}){clearSelection();chinaHistory?.clear();activeCode=null;$('province').value='';$('welcome').hidden=true;$('selection').hidden=true;$('tab-explore').hidden=true;$('breadcrumb-region').hidden=true;$('map-shell').dataset.selected='false';clearSearch();showPanel('layers');setMode('province',true);syncLayers();return fitHome(true,camera);}
function setStory(code){const s=stories[code]||Object.values(stories).find(s=>s.subdivisionCodes.includes(code));$('story').hidden=!s;$('story-title').textContent=s?.place||'';$('story-text').textContent=s?.text||'';if(s)$('story-source').href=s.source;else $('story-source').removeAttribute('href');}
function renderChildren(code){
  const children=detailLayers.get(code)||[];$('subdivisions').hidden=!children.length;$('subdivisions').open=false;window.AtlasCountryPage.setSubdivisionHeading($('subdivisions-title'),code===650000?'Administrative divisions':'Subdivisions',children.length);$('region-list').replaceChildren();
  const groups=code===710000?[['Special municipalities',children.filter(l=>l.feature.properties.adminType==='Special Municipality')],['Cities',children.filter(l=>l.feature.properties.adminType==='City')],['Counties',children.filter(l=>l.feature.properties.adminType==='County')]]:code===650000?[['Prefecture-level areas',children.filter(layer=>isPrefectureLevel(layer.feature.properties))],['Directly administered county-level cities',children.filter(layer=>!isPrefectureLevel(layer.feature.properties))]]:[['',children]];
  for(const [title,layers] of groups){
    if(title){const heading=document.createElement('h4');heading.textContent=`${title} (${layers.length})`;$('region-list').append(heading);}
    for(const layer of layers){const b=document.createElement('button');b.type='button';b.dataset.nav='';const en=document.createElement('span');en.textContent=englishName(layer.feature.properties);const zh=document.createElement('small');zh.lang='zh';zh.textContent=layer.feature.properties.name+(layer.feature.geometry?'':' · Boundary unavailable');b.append(en,zh);b.onclick=()=>selectRegion(layer,code);$('region-list').append(b);}
  }
}
function renderDivisionNote(layer){
  const p=layer.feature.properties,container=$('division-note');container.replaceChildren();
  let note=container;
  const data=xinjiangAdministration;
  function paragraph(text){const el=document.createElement('p');el.textContent=text;note.append(el);return el;}
  function source(label,url){const a=document.createElement('a');a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener';note.append(a);}
  if(p.adcode===650000){
    note=document.createElement('details');
    const summary=document.createElement('summary');
    summary.textContent='Administration and coverage';
    note.append(summary);container.append(note);
    paragraph('Xinjiang’s prefecture-level areas and XPCC (Bingtuan) cities follow different administrative arrangements. XPCC cities are county-level cities directly under Xinjiang; their governments share administration with XPCC divisions (师市合一).');
    source('XPCC administration',data.sources.xpcc);
    paragraph('Ili also administers Tacheng and Altay. Their territories are shown separately on this map.');
    source('Ili’s administrative structure',data.sources.ili);
    paragraph(`Boundary coverage: ${Object.keys(data.mappedCities).length} of ${Object.keys(data.mappedCities).length+data.missingCities.length} directly administered cities are mapped. The dataset omits:`);
    const list=document.createElement('ul');
    for(const city of data.missingCities){const li=document.createElement('li'),a=document.createElement('a');a.textContent=`${city.en} · ${city.zh} (${city.announcementYear})`;a.href=city.source;a.target='_blank';a.rel='noopener';li.append(a);list.append(li);}note.append(list);
  }else if(data.missingCities.some(c=>c.adcode===p.adcode)){
    const city=data.missingCities.find(c=>c.adcode===p.adcode);
    paragraph('Caohu is a county-level city administered directly by Xinjiang. It was established on 17 April 2026, with its government in Caohu Town.');
    paragraph('Its boundary is unavailable in the checked datasets. This entry has no mapped outline.');
    source('Establishment announcement',city.source);
  }else if(data.mappedCities[p.adcode]){
    const city=data.mappedCities[p.adcode];
    paragraph(`XPCC ${city.division} Division · 新疆生产建设兵团第${{1:'一',2:'二',3:'三',4:'四',5:'五',6:'六',7:'七',8:'八',9:'九',10:'十',13:'十三',14:'十四'}[parseInt(city.division)]}师`);
    paragraph(city.note||'A county-level city administered directly by Xinjiang, with its city government and XPCC division sharing administration (师市合一).');
    source('Administrative details',data.sources[city.sourceKey||'xpcc']);
    if(p.adcode===659002)source('Sub-prefectural rank',data.sources.rank);
    source('XPCC division',data.sources.divisions);
    const count=layer.feature.geometry.parts;
    if(count>1)paragraph(`This boundary snapshot contains ${count} separate areas. A city’s boundary does not represent every farm managed by its XPCC division.`);
  }else if(p.adcode===654000){
    paragraph('Ili Kazakh Autonomous Prefecture administers Tacheng and Altay as well as its directly administered counties and cities. This polygon shows the directly administered area; Tacheng and Altay have separate polygons.');
    source('Ili’s administrative structure',data.sources.ili);
  }else if(data.iliPrefectures.includes(p.adcode)){
    paragraph(`${englishName(p)} is administered by Ili Kazakh Autonomous Prefecture (伊犁哈萨克自治州). It has a separate polygon in the boundary dataset.`);
    source('Ili’s administrative structure',data.sources.ili);
  }
  container.hidden=!container.childElementCount;
}
function selectRegion(layer,parentCode,shouldFit=true,camera={}){
  if(!allReady||quiz.active)return Promise.resolve(false);
  // In the snapshot, a present-day place opens the historical unit there.
  if(historyActive()){const p=layer.feature.properties;chinaHistory.pickAt(p.centroid||p.center);clearSearch();return Promise.resolve(false);}
  clearSelection();clearSearch();
  const p=layer.feature.properties,isProvince=p.level==='province',code=isProvince?p.adcode:p.provinceCode||parentCode;
  activeCode=code;selected={layer};
  if(!isProvince){const id=isPrefectureLevel(p)?'prefecture-layer':'other-layer';$(id).checked=true;syncLayers();}
  setRegionState(layer,{selected:true});clearHover();
  $('province').value=String(code);$('welcome').hidden=true;$('selection').hidden=false;$('tab-explore').hidden=false;showPanel('explore');
  $('selection-kind').textContent=kind(p).toUpperCase();renderRegionFlag(p);renderRegionNames(p);renderPopulation(p);window.AtlasStatistics.renderStatistics($('selection-meta'),'china:'+p.adcode);renderDivisionNote(layer);explorer.render(p.adcode);
  const path=[];
  if(!isProvince){const province=provinceLayers.get(code);path.push({label:english[code],select:()=>selectRegion(province,code)});if(p.parentCity){const parent=regionByCode.get(p.parentCity);path.push({label:englishName(parent.feature.properties),select:()=>selectRegion(parent,code)});}}
  path.push({label:bilingualName(p)});window.AtlasCountryPage.setMapBreadcrumb(path);$('map-shell').dataset.selected='true';
  $('compare-place').hidden=!comparison?.eligible(p);
  placeTools?.show(p.adcode);setStory(p.adcode);renderChildren(p.adcode);setMode('prefecture',true);syncLayers();refreshStatus();
  document.querySelector('.sidebar-scroll').scrollTop=0;
  if(shouldFit&&layer.feature.geometry)return navigateBounds(layer.getBounds(),{paddingTopLeft:[35,70],paddingBottomRight:[55,65],maxZoom:regionZoom(p),manual:camera.manual===true});
  updateLabels();return Promise.resolve(true);
}
function waitForCountrySources(ids,signal){
 if(!ids.length)return Promise.resolve(!signal.aborted);
 return new Promise((resolve,reject)=>{
  let timer;
  const cleanup=()=>{clearTimeout(timer);map.off('sourcedata',check);map.off('render',check);map.off('error',failed);signal.removeEventListener('abort',aborted);};
  const finish=error=>{cleanup();error?reject(error):resolve(!signal.aborted);};
  const check=()=>{if(ids.every(id=>map.getSource(id)&&map.isSourceLoaded(id)))finish();};
  const failed=event=>{if(ids.includes(event.sourceId))finish(Error('Country boundary source failed'));};
  const aborted=()=>finish();
  // Source events can precede the tile manager's final readiness update. Hidden
  // or cached sources may then emit no further source event. Recheck after the
  // native frame update so a ready country never waits for the fallback timer.
  map.on('sourcedata',check);map.on('render',check);map.on('error',failed);signal.addEventListener('abort',aborted,{once:true});
  // Slow devices can take longer to index a large country. Waiting is only for a smooth
  // first flight, so after 15 s the switch continues while indexing finishes; only a
  // source error fails it.
  timer=setTimeout(()=>finish(),15000);
  if(signal.aborted)aborted();else check();
 });
}
// Faded country shapes: the open country's in its colour; another country's territory that
// the open country draws as its own claim is hidden.
// A country whose own lines draw its frontiers while open (countries.js: ownFrontier) hides its
// frontiers in the shared layer meanwhile, so each edge is drawn once. Where two claims overlap
// (China's and India's), a frontier inside the land the open country claims is hidden too, and a
// claim line that is not the line of actual control (claimants) shows only on its claimants' maps.
const unclaimed=open=>['all',['!=',['coalesce',['get','claimedBy'],''],open],['any',['!',['has','claimants']],['in',open||'-',['get','claimants']]]];
function syncFrontiers(open){if(map.getLayer('shared-context-borders'))map.setFilter('shared-context-borders',unclaimed(open));if(map.getLayer('atlas-frontiers'))map.setFilter('atlas-frontiers',registry.countries[open]?.ownFrontier?['all',['!',['in',' '+open+' ',['concat',' ',['get','countries'],' ']]],unclaimed(open)]:unclaimed(open));}
// China's displayed land in the neighbour band (world-land.mjs) sits beneath its simplified portal on
// other maps; on China's own map it would show through a selected or hovered province's fill.
const replacedContexts=open=>mapScene.snapshot?.id===open?mapScene.snapshot.replaceContexts:open==='china'&&chinaHistory?.replacesLand?['china']:registry.countries[open]?.snapshot?.replaces||[];
const neighbourLandFilter=(open,detail)=>['all',...(detail?[['!=',['get','country'],detail]]:[]),...(open==='china'||replacedContexts(open).length?[['!',['in',['get','country'],['literal',open==='china'&&!replacedContexts(open).length?['china']:replacedContexts(open)]]]]:[]),['!',['in',['get','country'],['literal',registry.ids.filter(id=>id!=='china'&&(window.AtlasDev?.allows(id)??registry.countries[id].release!=='developer')&&registry.countries[id].portal&&map.getLayer(registry.countries[id].portal.layer))]]]];
const activeNeighbourLandFilter=(open,detail)=>['!',['in',['get','country'],['literal',[open,...replacedContexts(open),...(detail?[detail]:[])]]]];
let contextAppearanceQueued=false;
function syncContextAppearance(){
 if(contextAppearanceQueued)return;contextAppearanceQueued=true;
 queueMicrotask(()=>{contextAppearanceQueued=false;syncPortals(atlasMode);});
}
function syncPortals(open){
 const detail=modernContext?.country;
 const replaced=replacedContexts(open);
 const allows=id=>window.AtlasDev?.allows(id)??registry.countries[id].release!=='developer';
 window.AtlasBorderPreviews?.setCountry(open);
 window.AtlasGlobeOverviewController?.setCountry(open,{replaceContexts:replaced});
 if(map.getLayer('world-land')){
  const hidden=registry.ids.filter(id=>allows(id)&&(id===open||id===detail||replaced.includes(id)||map.getLayer(registry.countries[id].portal?.layer||'')));
  map.setFilter('world-land',['!',['in',['get','country'],['literal',hidden]]]);
 }
 if(map.getLayer('china-neighbour-land'))map.setFilter('china-neighbour-land',neighbourLandFilter(open,detail));
 for(const country of registry.ids){
  const portal=registry.countries[country].portal;
  if(portal&&map.getLayer(portal.layer)){
   map.setPaintProperty(portal.layer,'fill-color',country===open?window.AtlasSettings.countryFill(registry.countries[country]):'#d7d7d3');
   map.setFilter(portal.layer,country===detail?['literal',false]:unclaimed(open));
  }
  if(map.getLayer(country+'-international'))map.setFilter(country+'-international',unclaimed(open));
  if(map.getLayer(country+'-neighbours'))map.setFilter(country+'-neighbours',activeNeighbourLandFilter(open,detail));
 }
 modernContext?.schedule();
}
async function flyCountry(bounds,overview=false){const target=overview&&registry.countries[atlasMode]?.home?.globeBounds?window.AtlasCameraFit.cameraForBounds(map,countryOverviewBounds(atlasMode),navigationOptions({overview:true,maxZoom:6})):map.cameraForBounds(bounds,{padding:45,maxZoom:6});if(!target)return false;await new Promise(resolve=>{map.once('moveend',resolve);map.flyTo({...target,duration:2800,curve:1.65,minZoom:.65,retainPadding:false,essential:false,easing:t=>t*t*(3-2*t)});});return true;}
function atlasFor(country){return atlases[country]||{'southern-africa':southernAfrica,europe}[registry.countries[country]?.adapter]?.portals[country]||null;}
function currentAtlas(){return atlasFor(atlasMode);}
const renderPipeline=window.AtlasRenderPipeline=window.AtlasCountryRenderPipeline.createCountryRenderPipeline(map,mapScene,{getCountry:()=>atlasMode,pauseLabels:pauseMapLabels,refreshLabels:renderLabels});
const countryMemory=window.AtlasCountryLoader.createCountryResidency({limit:1,async dispose(id){
 await motionRenderer.end();motionRenderer.unloadCountry(id);
 if(id==='china')await unloadChina();else{const atlas=atlasFor(id);if(!atlas?.unload)throw Error('Missing country cleanup: '+id);await atlas.unload();}
 window.AtlasRegionColorController.releaseCountry(id);
 window.AtlasStatistics.releaseStatistics(id,countryMemory.snapshot().countries.map(r=>r.id).filter(country=>country!==id));
 comparison?.unregister(id);
}});
window.AtlasCountryMemory={snapshot:countryMemory.snapshot};
async function unloadChina(){
 chinaHistory?.dispose();chinaHistory=chinaHistoryLoading=null;
 await chinaCountiesLoading?.catch(()=>{});await chinaCountyScope?.dispose();chinaCountyScope=null;
 waterDisplay?.dispose();waterDisplay=null;explorer?.dispose();explorer=null;
 const owns=id=>/^(provinces?|prefectures?|others?|city-districts?)(-|$)/.test(id);
 for(const layer of [...mapScene.layerInventory()].reverse())if(owns(layer.source||''))map.removeLayer(layer.id);
 for(const id of mapScene.sourceInventory())if(owns(id))map.removeSource(id);
 chinaLoading=chinaCountiesLoading=null;chinaReady=chinaCounties=false;
 quiz.pool=[];quiz.round=quiz.saved=quiz.reviewLayer=null;quiz.highlighted=[];
 provinceLayers.clear();detailLayers.clear();regionByCode.clear();regionIndex.length=0;provinceFeatures=[];districtCities.clear();
 regionNames={};regionPopulation=chinaArticles=xinjiangAdministration=undefined;manifest=null;
 $('province').replaceChildren(new Option('All China',''));$('search-results').replaceChildren();$('region-list').replaceChildren();
}

// focus: an overseas territory to open directly ({region, bounds}); the camera goes to it
// instead of the country's home view.
async function changeAtlas(next,animate=true,flight=false,focus=null){
 if(window.AtlasDev&&!window.AtlasDev.allows(next))return false;
 if(!allReady||quiz.active||!window.AtlasEntry.countries[next])return false;
 // An overview entry's own country opens before the others have loaded (init).
 if(!atlasesReady&&!(overviewStart&&next===initialCountry)){await atlasesSetup;if(quiz.active)return false;}
 let targetAtlas=atlasFor(next);
 if(!countrySwitching&&!countryLoadFailed&&next===atlasMode&&(next==='china'?chinaReady:targetAtlas?.ready))return true;
 if(countrySwitching&&next===requestedCountry)return false;
 window.AtlasChinaPage.stopPlacePronunciation();window.AtlasChinaPage.clearChinaPronunciation();
 const previous=atlasMode,epoch=++countryEpoch;countryPreparation?.abort();const preparation=new AbortController();countryPreparation=preparation;requestedCountry=next;saveView();const renderToken=renderPipeline.beginCountry(next);countrySwitching=true;countryLoadFailed=false;controls();cancelNavigation();
 // Acknowledge the destination immediately while keeping the camera still during preparation.
 window.AtlasEntry.remember(next);window.AtlasTheme.applyAtlasTheme(map,next);map.setRenderWorldCopies?.(!!registry.countries[next].worldCopies);
 document.documentElement.dataset.switching='true';
 $('status').hidden=true;

 try{
  if(previous==='china'&&next!=='china')chinaHistory?.leave();
  const collection={europe,'southern-africa':southernAfrica}[registry.countries[next]?.adapter];
  // Shared land and borders cover other countries until their adapter is needed.
  if(collection)await collection.ensure(next);
  else if(portalLoader&&portalLoader.status(next)!=='unloaded')await portalLoader.ensure(next);
  if(epoch!==countryEpoch)return false;
  targetAtlas=atlasFor(next);if(next!=='china'&&!targetAtlas)throw Error('Country outline unavailable');
  targetAtlas?.mount?.();setupViewControls();
  await motionRenderer.end();if(epoch!==countryEpoch)return false;
  window.AtlasChinaPage.closeChinaInfo();if(atlasMode==='china')chinaHistory?.leave();currentAtlas()?.leave();clearHover();clearSelection();clearSearch();activeCode=null;atlasMode=next;if(!registry.countries[next].freeGlobePan&&map.getBearing())map.jumpTo({bearing:0});syncGlobe(false);mapScene.setSnapshot(registry.countries[next].snapshot?next:null,{replaceContexts:registry.countries[next].snapshot?.replaces||[]});
  labels.forEach(label=>label.remove());labels.length=0;
  $('china-sidebar').hidden=next!=='china';if($('mode-third'))$('mode-third').hidden=true;$('mode-province').hidden=false;$('mode-prefecture').hidden=false;$('breadcrumb-region').hidden=true;$('map-shell').dataset.selected='false';
  for(const f of provinceFeatures)setRegionState(provinceLayers.get(f.properties.adcode),{inactive:next!=='china'});
  syncCountryFills();syncLayers();updateLabels();for(const [country,atlas] of Object.entries(atlases))atlas.context?.(next===country);
  syncPortals(next);syncFrontiers(next);
  const bounds=focus?[focus.bounds.slice(0,2),focus.bounds.slice(2)]:targetAtlas?.bounds||registry.countries[next].home.bounds||homeBounds;
  const fly=()=>flight&&!registry.countries[next].polar&&!lowMemory&&!zoomLock?.locked&&!reducedMotion.matches?renderPipeline.paintFill().then(painted=>painted&&epoch===countryEpoch?flyCountry(bounds,!focus):false):navigateBounds(bounds,{paddingTopLeft:[35,76],paddingBottomRight:[55,55],maxZoom:focus?14:registry.countries[next].home.maxZoom||8,overview:!focus},animate);
  if(next!=='china'){targetAtlas.preload?.()?.catch(()=>{});await fly();if(epoch!==countryEpoch)return false;}
  await countryMemory.ensure(next,async()=>{if(next==='mongolia'&&!provincePopulation)provincePopulation=await json('data/province-population.json');await (next==='china'?loadChina():targetAtlas.warm());await motionRenderer.loadCountry(next);});
  window.AtlasRegionColorController?.setCountry(next);
  if(epoch!==countryEpoch)return false;
  // Source registration precedes worker indexing. Finish both before the first flight.
  const pendingSources=mapScene.sourceInventory().filter(id=>!id.endsWith('-motion')&&(next==='china'?/^(provinces?|prefectures?|others?|city-districts?)(-|$)/.test(id):id.startsWith(next+'-')||id.startsWith('south-'+next+'-')));
  if(!await waitForCountrySources(pendingSources,preparation.signal)||epoch!==countryEpoch)return false;
  if(next==='china')await fly();
  if(epoch!==countryEpoch)return false;
  await motionRenderer.end();if(epoch!==countryEpoch)return false;
  countrySwitching=false;syncCountryFills();syncLayers();delete document.documentElement.dataset.switching;
  if(targetAtlas){await targetAtlas.enter(false);if(focus)await targetAtlas.restore?.(focus.region);}
  else{$('province').value='';$('selection').hidden=true;$('tab-explore').hidden=true;showPanel('layers');$('home').textContent='China';$('mode-province').textContent='Provinces';$('mode-prefecture').textContent='Subdivisions';setMode('province',true);}
  if(epoch!==countryEpoch)return false;
  // The destination's search/tabs can be taller than the previous country's.
  // Refit against the newly mounted controls before releasing the loading view.
  if(phoneCameraQuery.matches&&!focus)await navigateBounds(bounds,{maxZoom:registry.countries[next].home.maxZoom||17,overview:!targetAtlas?.getSelection()},false);
  if(countryPreparation===preparation)countryPreparation=null;failedCountry=null;countryMemory.activate(next);unlockCamera();controls();refreshStatus();renderPipeline.finishCountry(renderToken);updateLabels();saveViewSoon();return true;
 }catch(error){
  if(epoch!==countryEpoch)return false;
  renderPipeline.finishCountry(renderToken);
  if(countryPreparation===preparation)countryPreparation=null;countryLoadFailed=true;countrySwitching=false;delete document.documentElement.dataset.switching;unlockCamera();console.warn('Country switch:',error);
  // Return to the country the visitor was on, so the page stays whole, and offer a retry.
  if(previous&&previous!==next&&!recoveringCountry){recoveringCountry=true;try{await changeAtlas(previous,false);}finally{recoveringCountry=false;}}
  failedCountry=next;showLoadFailure();return false;
 }
}
function regionZoom(p){return p.parentCity?14:[810000,820000].includes(p.provinceCode||p.adcode)?p.level==='province'?14:17:p.level==='province'?8:10;}
// Regions carry properties, bounds and part counts; MapLibre holds the geometry.
function bindRegion(region,parentCode){
  const feature={type:'Feature',properties:region.properties,geometry:region.geometry};
  // The region index focuses Taiwan views on its nearby islands.
  const box=region.focus||region.bounds,bounds=box?new maplibregl.LngLatBounds([box[0],box[1]],[box[2],box[3]]):new maplibregl.LngLatBounds();
  const p=window.AtlasChinaPage.applyChinaSearchAliases(feature.properties);
  const layer={feature,getBounds:()=>bounds};
  regionIndex.push({layer,parentCode,name:p.name,english:englishName(p),regional:(regionNames[p.adcode]?.regional||[]).map(n=>n.text).join(' '),type:kind(p)});regionByCode.set(p.adcode,layer);return layer;
}
function addLabel(p,text,small){if(window.AtlasPerformanceController.labelsSuppressed)return;const xy=p.centroid||p.center;if(!xy)return;const div=document.createElement('div');div.className='province-label';div.textContent=text;if(small){const el=document.createElement('small');el.textContent=small;div.append(el);}labels.push(new maplibregl.Marker({element:div,anchor:'center'}).setLngLat(xy).addTo(map));}
function pauseMapLabels(){
 countryLabels.clear();labels.forEach(label=>label.remove());labels.length=0;currentAtlas()?.pauseLabels();
}
function updateLabels(){
 if(labelFrame!==undefined)return;
 labelFrame=requestAnimationFrame(()=>{labelFrame=undefined;renderLabels();});
}
function renderLabels(){
 if(!renderPipeline.labelsReady)return;
  capitalDisplay?.sync();
  waterDisplay?.sync();
  satelliteDisplay?.sync();
  if(map.isMoving()){pauseMapLabels();return;}
  if(cameraBusy||countrySwitching)return;
  const atlas=atlasMode==='china'?null:currentAtlas();
  countryLabels.sync(atlasMode,({center})=>!chinaHistory?.coversLabel(center)&&!atlas?.coversHistoricalLabel?.(center));
  if(atlasMode!=='china'){labels.forEach(label=>label.remove());labels.length=0;atlas?.updateLabels();return;}
  labels.forEach(label=>label.remove());labels.length=0;
  if(activeChinaQuiz()){activeChinaQuiz().labels();return;}
  if(historyActive()){const candidates=chinaHistory.unitLabels();if($('label-layer').checked)labels.push(...window.AtlasLabels.render(map,candidates,'province-label'));return;}
  if(!$('label-layer').checked||!provinceFeatures)return;
  const candidates=[];
  if(activeCode&&map.getZoom()>=4){for(const layer of detailLayers.get(districtsVisible()?districtScope():activeCode)||[]){const p=layer.feature.properties;if((isPrefectureLevel(p)&&$('prefecture-layer').checked)||(!isPrefectureLevel(p)&&$('other-layer').checked))candidates.push(p);}}
  if(!candidates.length)candidates.push(...provinceFeatures.map(f=>f.properties));
  const selectedP=selected?.layer.feature.properties;if(selectedP&&selectedP.level!=='province'&&!candidates.includes(selectedP))candidates.unshift(selectedP);
  labels.push(...window.AtlasLabels.render(map,candidates.filter(p=>(p.centroid||p.center)&&!(activeCode&&p.level==='province'&&String(p.adcode)===String(activeCode))).map(p=>({id:p.adcode,center:p.centroid||p.center,en:englishName(p),district:Number(p.provinceCode)===310000&&p.name.endsWith('区'),local:p.level==='province'?shortName(p.name):p.name,selected:p===selectedP})),'province-label'));

}
// A country that failed to load keeps its message and Retry button until it loads.
function showLoadFailure(){const status=$('status'),retry=document.createElement('button');retry.type='button';retry.className='status-retry';retry.textContent='Retry';retry.onclick=()=>{const country=failedCountry;failedCountry=null;refreshStatus();changeAtlas(country);};status.replaceChildren((window.AtlasEntry.countries[failedCountry]?.en||'The country')+' could not load. ',retry);status.hidden=false;}
function refreshStatus(){if(failedCountry&&allReady){showLoadFailure();return;}$('status').hidden=allReady;$('status').textContent=allReady?'':'Loading boundaries…';}
let chinaSearch;
function renderSearch(){
  const query=$('search').value.trim().toLowerCase();const results=$('search-results');results.replaceChildren();results.hidden=!query;if(!query)return;
  chinaSearch??=createPlaceSearch(regionIndex.map(r=>({...r,en:r.english,local:r.name,level:r.layer.feature.properties.level==='province'?1:2,aliases:[r.regional,String(r.layer.feature.properties.adcode),...(r.layer.feature.properties.searchAliases||'').split(/[;,|]/)].filter(Boolean)})));
  const historical=historyActive()?chinaHistory.search(query):undefined;
  const matches=historical??chinaSearch(query);
  if(!matches.length){const p=document.createElement('p');p.textContent='No matches. Try an English province name or a Chinese place name.';results.append(p);return;}
  for(const r of matches){const b=document.createElement('button');b.type='button';b.className='search-result';b.dataset.nav='';const strong=document.createElement('strong');window.AtlasTypography.nameParts(strong,historical?r.en:r.english,historical?r.local:r.name);const small=document.createElement('small');small.textContent=historical?r.kind:r.type+(r.layer.feature.properties.level==='province'?'':' · '+(r.layer.feature.properties.parentCity?englishName(regionByCode.get(r.layer.feature.properties.parentCity).feature.properties)+' · ':'')+english[r.parentCode])+(r.layer.feature.geometry?'':' · Boundary unavailable');b.append(strong,small);b.onclick=historical?()=>{clearSearch();chinaHistory.selectPlace(r.id);}:()=>selectRegion(r.layer,r.parentCode);results.append(b);}
}
for(const [code,s] of Object.entries(stories)){const b=document.createElement('button');b.className='discovery-card';b.type='button';b.dataset.nav='';b.disabled=true;const mark=document.createElement('span');mark.className='region-mark';mark.lang='zh';mark.setAttribute('aria-hidden','true');mark.textContent=s.mark;const content=document.createElement('span');const strong=document.createElement('strong');strong.textContent=s.name;const small=document.createElement('small');small.textContent=s.place;content.append(strong,small);b.append(mark,content);b.onclick=()=>selectRegion(provinceLayers.get(Number(code)),Number(code));$('discovery-cards').append(b);}
async function json(url){
  const bytes=await window.AtlasGeoPack.fetchBytes(window.AtlasGeoPack.compactUrl(url));
  if(!url.endsWith('.gz')&&!url.endsWith('.bin'))return JSON.parse(new TextDecoder().decode(bytes));
  return window.AtlasGeoPack.decodeData(bytes);
}
// Source geometry retains full detail; rendering tiles omit subpixel detail.
const sourceOptions={type:'geojson',tolerance:.375,maxzoom:18,buffer:128};
// Simplifying neighboring fill triangles independently opens long diagonal gaps.
const fillSourceOptions={tolerance:0};
function addSource(id,data,options={}){map.addSource(id,{...sourceOptions,...options,data,promoteId:'adcode'});}
const feature=geometry=>({type:'Feature',properties:{},geometry});
function addFill(id,source,baseColor,baseOpacity){
  map.addLayer({id,type:'fill',source,metadata:{atlas:{preserveSelectionOpacity:true,...(source==='provinces'||source==='provinces-fragments'?{satellite:{fill:'province'}}:{}),...(source.startsWith('city-district')?{motion:'live'}:{})}},layout:{visibility:atlasMode==='china'&&!countrySwitching?'visible':'none'},paint:fillPaint(baseColor,baseOpacity)});
}
function fillPaint(baseColor,baseOpacity){return {'fill-color':['case',['boolean',['feature-state','quizCorrect'],false],'#548165',['boolean',['feature-state','quizWrong'],false],'#b44737',['boolean',['feature-state','quizTarget'],false],'#d4ad55',['boolean',['feature-state','selected'],false],'#ca6a45',['boolean',['feature-state','hover'],false],'#d6a34f',baseColor],'fill-opacity':['case',['boolean',['feature-state','quizTarget'],false],.9,['boolean',['feature-state','quizCorrect'],false],.65,['boolean',['feature-state','quizWrong'],false],.55,['boolean',['feature-state','selected'],false],.3,['boolean',['feature-state','hover'],false],.35,baseOpacity],'fill-antialias':false};}
let legacyProvinceStyling=window.AtlasSettings.legacyStylingActive();
function provinceColor(){return ['case',['boolean',['feature-state','quizActive'],false],'#e9e5dc',['boolean',['feature-state','inactive'],false],'#d7d7d3',legacyProvinceStyling?normalProvinceColors:fillColors[0]];}
function updateProvinceStyling(){
  const next=window.AtlasSettings.legacyStylingActive();if(next===legacyProvinceStyling)return;legacyProvinceStyling=next;
  // Other maps' legacy colours: portal fills, the globe overview and adapters (atlas-styling-change).
  syncPortals(atlasMode);window.AtlasGlobeOverviewController?.refreshPalette?.();window.dispatchEvent(new Event('atlas-styling-change'));
  for(const base of ['province-fill','province-fragment-fill'])for(const id of [base,base+'-motion'])if(map.getLayer(id))map.setPaintProperty(id,'fill-color',fillPaint(provinceColor(),1)['fill-color']);
  window.AtlasRegionColorController.sync();
}
function satelliteAppearance(visible,opacity){$('map-shell').dataset.satellite=String(visible&&opacity>=.5);}
function addLine(id,source,color,width,opacity=1,dash,role='border'){const paint={'line-color':color,'line-width':width,'line-opacity':opacity};if(dash)paint['line-dasharray']=dash;map.addLayer({id,metadata:{atlas:{role,...(role==='selection'?{visibleStates:window.AtlasMapScene.selectionStates,selectionDraw:true}:{}),...(source.startsWith('city-district')?{motion:'live'}:{})}},type:'line',source,layout:{'line-cap':'round','line-join':'round'},paint});}
function addSelection(id,source){
 const color=['case',['boolean',['feature-state','quizTarget'],false],'#926b16',['boolean',['feature-state','quizCorrect'],false],'#38684a','#a43829'];
 const opacity=['case',['any',['boolean',['feature-state','selected'],false],['boolean',['feature-state','quizTarget'],false],['boolean',['feature-state','quizCorrect'],false],['boolean',['feature-state','quizWrong'],false]],1,0];
 addLine(id,source+'-selection-edges',color,1.7,window.AtlasLines.adaptiveOpacity(opacity),undefined,'selection');
}
function pickedRegion(point){
  if(quiz.active)return;
  const layers=['province-fill'];if($('map-shell').dataset.level==='prefecture'){if($('prefecture-layer').checked)layers.unshift('prefecture-fill');if($('other-layer').checked)layers.unshift('other-fill');}
  if(districtsVisible())layers.unshift('city-district-fill');
  const aliases={'province-fill':'province-fragment-fill','prefecture-fill':'prefecture-fragment-fill'};
  const hits=window.AtlasMotion.queryRegions(map,point,{layers:layers.flatMap(id=>aliases[id]?[id,aliases[id]]:[id])});
  for(const id of layers){const hit=hits.find(f=>f.layer.id===id||f.layer.id===aliases[id]);if(hit)return regionByCode.get(hit.properties.adcode);}
}
// The country under a point. An overseas territory also gives its region and bounds, so a
// click on it from another country opens it directly. The open country's own land wins.
function countryAt(point){
 const countries=Object.fromEntries(registry.ids.flatMap(id=>registry.countries[id].hitLayers.map(layer=>[layer,id])));
 const hits=window.AtlasMotion.queryRegions(map,point,{layers:Object.keys(countries)}).map(f=>({country:countries[f.layer.id],region:f.properties.region,bounds:f.properties.bounds}));
 if((mapScene.overview||!map.getLayer('world-land'))&&map.getLayer('globe-overview-land'))for(const f of map.queryRenderedFeatures(point,{layers:['globe-overview-land']})){const id=f.properties.country;if(id&&registry.countries[id]&&window.AtlasDev.allows(id))hits.push({country:id,region:f.properties.region,bounds:f.properties.bounds});}
 // Shared land is the hit target until a country is opened.
 if(map.getLayer('world-land'))for(const f of map.queryRenderedFeatures(point,{layers:['world-land']})){const id=f.properties.country;if(id&&registry.countries[id]&&window.AtlasDev.allows(id))hits.push({country:id,region:f.properties.region,bounds:f.properties.bounds});}
 const detail=modernContext?.hit(point);if(detail)hits.push(detail);
 const polar=window.AtlasAntarcticCap?.hit(point);if(polar)hits.push(polar);
 return hits.find(h=>h.country===atlasMode)||hits.find(h=>h.country&&h.region)||hits.find(h=>h.country);
}
map.on('click',event=>{
 if(!allReady)return;
 if(historyActive()&&!countrySwitching&&!quiz.active&&chinaHistory.hoverAt(event.point)){chinaHistory.click(event.point);return;}
 // A dated division can extend beyond today's country; its atlas handles the click.
 if(!countrySwitching&&!quiz.active&&currentAtlas()?.hasHistoricalPlace?.(event.point))return;
 // Gray context land never leaves a historical snapshot.
 const hit=historyActive()||currentAtlas()?.historicalActive?null:countryAt(event.point);
 if(!quiz.active&&hit&&(hit.country!==atlasMode||countrySwitching)){changeAtlas(hit.country,true,false,hit.region?{region:hit.region,bounds:typeof hit.bounds==='string'?JSON.parse(hit.bounds):hit.bounds}:null);return;}
 if(countrySwitching||atlasMode!=='china'||quiz.active)return;
 if(historyActive()){chinaHistory.click(event.point);return;}
 const region=pickedRegion(event.point);if(region)selectRegion(region,region.feature.properties.provinceCode||region.feature.properties.adcode);
});
// The shared overview resolves hover once for both the tooltip and fill tint.
map.getCanvas().addEventListener('mouseleave',clearHover);
async function loadChina(){
 if(chinaReady)return;if(chinaLoading)return chinaLoading;
 chinaLoading=(async()=>{
  // Index exact sources once on every device; county geometry loads by selected area.
  const [china,m,names,administration,population,districtNames,articles,landmarks,provincePop]=await Promise.all([(window.AtlasEntry.takeEarly('chinaRegions')||fetch('data/china-regions.json')).then(r=>{if(!r.ok)throw new Error(`China regions: ${r.status}`);return r.json();}),json('data/manifest.json'),json('data/region-names.json'),json('data/xinjiang-administration.json'),json('data/region-population.json'),json('data/city-district-names.json'),json('data/region-articles.json'),json('data/landmarks.json'),provincePopulation||json('data/province-population.json')]);manifest=m;regionNames={...names.regions,...districtNames.regions};chinaArticles=articles;xinjiangAdministration=administration;regionPopulation=population;provincePopulation=provincePop;explorer=window.AtlasExplore.createExplorer(articles,landmarks);
  $('retrieved').textContent=new Date(m.retrieved).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
  provinceFeatures=china.provinces;
  const chinaSource=async(id,options)=>{
   addSource(id,window.AtlasChinaMobile.emptyCollection(),options);
   if(!id.startsWith('city-district')&&!id.endsWith('-selection-edges'))await window.AtlasChinaMobile.setSourceData(map,id,window.AtlasChinaMobile.mobileChinaUrl(id));
  };
  // The two repaired fills use unsimplified triangles. Other regions use
  // subpixel tile simplification, retaining every original source coordinate.
  const sources=[
   ['provinces'],['prefectures'],['others'],['provinces-fragments',fillSourceOptions],['prefectures-fragments',fillSourceOptions],
   ...china.boundaries.map(name=>[name+'-boundaries',window.AtlasLines.lineSourceOptions]),
   ...['provinces','prefectures','others'].map(name=>[name+'-selection-edges',window.AtlasLines.lineSourceOptions])
  ];
  // Fetch the search index during geometry indexing instead of after it.
  const countyRecords=chinaCountyRecords();countyRecords.catch(()=>{});
  // Match indexing concurrency to the available workers and keep phone memory bounded.
  async function indexSources(){for(let next;(next=sources.shift());)await chinaSource(...next);}
  await Promise.all(lowMemory?[indexSources()]:[indexSources(),indexSources()]);
  const colors=['match',['get','adcode']];for(const f of provinceFeatures)colors.push(f.properties.adcode,fillColors[Number(f.properties.adcode)/10000%fillColors.length|0]);colors.push(fillColors[0]);normalProvinceColors=colors;
  addFill('province-fill','provinces',provinceColor(),1);addFill('province-fragment-fill','provinces-fragments',provinceColor(),1);addFill('prefecture-fill','prefectures','#d6b974',.025);addFill('prefecture-fragment-fill','prefectures-fragments','#d6b974',.025);addFill('other-fill','others','#dbc886',.1);
  addLine('prefecture-lines','prefecture-boundaries','#b39a77',.7,window.AtlasLines.adaptiveOpacity(.85));addLine('other-lines','other-boundaries','#9f874e',.7,window.AtlasLines.adaptiveOpacity(.85),[3,3]);
  addSelection('province-selection','provinces');addSelection('prefecture-selection','prefectures');addSelection('other-selection','others');
  addLine('province-lines','province-boundaries','#987343',['interpolate',['linear'],['zoom'],3,.65,8,1.2],window.AtlasLines.adaptiveOpacity(.95));
  await chinaSource('city-districts',fillSourceOptions);
  await chinaSource('city-district-boundaries',window.AtlasLines.lineSourceOptions);
  await chinaSource('city-districts-selection-edges',window.AtlasLines.lineSourceOptions);
  addFill('city-district-fill','city-districts','#dbc886',.02);
  addLine('city-district-lines','city-district-boundaries','#9f874e',.75,window.AtlasLines.adaptiveOpacity(.9));
  addSelection('city-district-selection','city-districts');
  for(const f of provinceFeatures){const code=f.properties.adcode;provinceLayers.set(code,bindRegion(f,code));}
  for(const f of china.subdivisions){const code=f.properties.provinceCode;if(!detailLayers.has(code))detailLayers.set(code,[]);detailLayers.get(code).push(bindRegion(f,code));}
  districtCities=new Set(china.districts.map(f=>f.properties.parentCity));
  for(const f of china.districts){const code=f.properties.parentCity;if(!detailLayers.has(code))detailLayers.set(code,[]);detailLayers.get(code).push(bindRegion(f,f.properties.provinceCode));}
  for(const city of administration.missingCities){regionNames[city.adcode]={en:city.en,zh:city.zh,source:city.source,regional:[]};detailLayers.get(650000).push(bindRegion({type:'Feature',properties:{adcode:city.adcode,name:city.zh,provinceCode:650000,level:'city',boundaryAvailable:false},geometry:null},650000));}
  for(const f of [...provinceFeatures].sort((a,b)=>english[a.properties.adcode].localeCompare(english[b.properties.adcode]))){const p=f.properties,o=document.createElement('option');o.value=p.adcode;window.AtlasTypography.nameParts(o,english[p.adcode],p.name);$('province').append(o);}
  syncLayers();
  await motionRenderer.prepare();
  placeTools??=window.AtlasPlaceTools.createPlaceTools({get:code=>{const layer=regionByCode.get(Number(code))||regionByCode.get(code);return layer?{name:bilingualName(layer.feature.properties)}:null;},select:code=>{const layer=regionByCode.get(Number(code))||regionByCode.get(code);if(layer)selectRegion(layer,layer.feature.properties.provinceCode||layer.feature.properties.adcode);},controls,shareUrl:()=>{const url=new URL(location.href);url.hash=viewHash(captureView());return url;}});
  waterDisplay=window.AtlasWater.createWaterDisplay(map,{mode:()=>atlasMode,quiz:()=>quiz.active,load:()=>json('data/major-water.bin')});
  for(const id of ['water-layer'])if($(id).checked)$(id).dispatchEvent(new Event('change'));
  comparison.register('china',{regions:chinaComparisonLayers(),name:englishName,kind,provincePopulation,regionPopulation});
  $('compare-open').onclick=()=>comparison.open();$('compare-place').onclick=()=>comparison.open(selected?.layer.feature.properties.adcode);
  chinaCountyScope=window.AtlasChinaMobile.createCountyScope(map,{changed:()=>{syncDistrictLayers();updateLabels();}});
  chinaReady=true;initQuiz();syncLayers();
  await loadChinaCounties(countyRecords);
  for(const f of provinceFeatures)setRegionState(provinceLayers.get(f.properties.adcode),{inactive:atlasMode!=='china'});
  syncCountryFills();syncLayers();
 })().catch(error=>{chinaLoading=null;throw error;});return chinaLoading;
}
async function init(){try{

 // Request every first-view file at once; awaiting each before asking for the next serialised them.
 const early=promise=>{promise.catch(()=>{});return promise;};
 const worldLand=early(import('./world-land.mjs')),compare=early(import('./compare.mjs')),population=early(json('data/province-population.json'));
 const capitals=early(fetch('data/capitals.json').then(r=>{if(!r.ok)throw new Error('Capital locations could not load');return r.json();}));
 // Southern Africa's outlines are requested after China's first view unless another country opens first.
 if(window.AtlasEntry.current!=='china')preloadLater();
 const overviewEntry=overviewStart&&window.AtlasEntry.current===initialCountry;
 comparison=(await compare).createComparison();
 // A map that opens on the globe overview (Antarctica) draws only the overview's land and borders,
 // the pole cap and its own country there, so it shows those first; the shared land and borders and
 // the other countries load after that view (map-scene.mjs keeps each layer in its role's band).
 const land=await worldLand;
 const overview=await land.addOverview(map);
 if(overviewEntry && overview && map.getZoom()<7){
  await land.addPoleCap(map);
  const reveal=()=>{
   if(!map.isSourceLoaded('globe-overview-land')||!map.isSourceLoaded('globe-overview-borders'))return;
   map.off('render',reveal);
   $('map-loading').hidden=true;
  };
  map.on('render',reveal);map.triggerRepaint();
 }
  const lists=JSON.parse(document.getElementById('first-preloads').textContent);
  for(const href of lists[initialCountry]||lists.default){
    const link=document.createElement('link');link.rel='preload';link.as='fetch';link.crossOrigin='anonymous';link.href=href;document.head.append(link);
  }
 if(overviewEntry){
  createPortals();portalLoader.ensure(initialCountry).catch(()=>{});
  await Promise.all([land.addOverview(map),land.addPoleCap(map)]);
  addSatelliteDisplay();allReady=true;await showFirstView();
 }
 await land.addWorldLand(map,{deferBorderPreviews:overviewEntry,changed:syncContextAppearance});
 modernContext=land.createModernContext(map,{registry,active:()=>atlasMode,excludes:replacedContexts,
  allowed:id=>window.AtlasDev.allows(id),changed:syncContextAppearance});
 provincePopulation=await population;
 // Outline files are decoded in MapLibre's workers (geo-pack.mjs addWorkerSource); their preloads start at once.
 const workerSource=(id,url,options)=>window.AtlasGeoPack.addWorkerSource(map,id,url,{...sourceOptions,...options,promoteId:'adcode'});
 await workerSource('china-context','data/china-context.bin',{tolerance:0});
 map.addLayer({id:'china-context',metadata:{atlas:{role:'context',contextCountry:'china'}},type:'fill',source:'china-context',paint:{'fill-color':'#d7d7d3','fill-antialias':false}});
  if(initialCountry==='china'){await countryMemory.ensure('china',loadChina);countryMemory.activate('china');}
 allReady=true;
  await workerSource('shared-context-borders','data/shared-context-borders.bin',window.AtlasLines.internationalLineSourceOptions);
  window.AtlasLines.addInternationalBorder(map,'shared-context-borders','shared-context-borders');
  // Every public country's frontiers, whichever country is open (scripts/build-atlas-frontiers.mjs).
  await workerSource('atlas-frontiers','data/atlas-frontiers.bin',window.AtlasLines.internationalLineSourceOptions);
  window.AtlasLines.addInternationalBorder(map,'atlas-frontiers','atlas-frontiers');syncFrontiers(atlasMode);
  if(!satelliteDisplay)addSatelliteDisplay();
  // The portals around China draw its neighbours' land, so its first view waits for them.
  await addPortals();
  if(overviewEntry){preloadLater();await addRegions(capitals);joinOverviewStart();}
  else if(window.AtlasEntry.current==='china'){await showFirstView();preloadLater();await addRegions(capitals);}
  else{preloadLater();await addRegions(capitals);await showFirstView();}
  if(overviewEntry)(await worldLand).addBorderPreviews(map).then(()=>syncPortals(atlasMode)).catch(e=>console.warn('Border previews',e));
}catch(e){console.error(e);$('map-loading').hidden=true;$('status').textContent='Map could not load';$('load-error').hidden=false;finishAtlases();}}
function addSatelliteDisplay(){

 satelliteDisplay=window.AtlasSatellite.createSatelliteDisplay(map,{mode:()=>atlasMode,quiz:()=>quiz.active,onVisible:satelliteAppearance,placeControls(){
  const panel=$(registry.countries[atlasMode]?.panel||'layers-panel')?.querySelector('.layers'),block=$('satellite-controls'),sidebar=panel?.closest('.sidebar'),footer=sidebar?.querySelector('.sidebar-footer');
  document.querySelectorAll('.quiz-satellite-dock').forEach(dock=>dock.hidden=true);
  if(quiz.active&&footer){
   let dock=sidebar.querySelector('.quiz-satellite-dock');if(!dock){dock=document.createElement('section');dock.className='layers quiz-satellite-dock';dock.setAttribute('aria-label','Satellite imagery');footer.before(dock);}
   dock.hidden=false;if(block.parentElement!==dock)dock.append(block);
  }else if(panel&&block.parentElement!==panel)panel.append(block);
 }});
 satelliteDisplay.sync();if($('satellite-layer').checked)$('satellite-layer').dispatchEvent(new Event('change'));
}
// After an overview entry's first view, the shared land, borders and other countries arrive;
// they are filtered for the open country as a country switch would have, and their pages get
// view controls.
function joinOverviewStart(){
 for(const [country,atlas] of Object.entries(atlases))atlas.context?.(country===atlasMode);
 syncCountryFills();syncLayers();syncPortals(atlasMode);syncFrontiers(atlasMode);setupViewControls();controls();updateLabels();storeForRepeatVisits();
}
// Startup preloads in index.html cover China's first view; southern Africa's outline files are
// listed there too and requested here, after that view or straight away.
let preloadedLater=false;
function preloadLater(){
 if(preloadedLater)return;preloadedLater=true;if(lowMemory)return;
 for(const href of JSON.parse($('later-preloads').textContent).filter(href=>href.includes('/'+window.AtlasEntry.current+'/'))){const link=document.createElement('link');link.rel='preload';link.as='fetch';link.crossOrigin='anonymous';link.href=href;document.head.append(link);}
}
async function showFirstView(){
 syncGlobe(false);
 const requestedCountry=window.AtlasEntry.current,requestedHistoryHash=/^#russia\/history=/.test(location.hash)?location.hash:null;
 let linked;controls();if(requestedCountry&&requestedCountry!=='china')await changeAtlas(requestedCountry,false);else if(!window.AtlasView.fromHash(location.hash))linked=await followPlaceLink();
 if(!map.loaded())await new Promise(resolve=>map.once('idle',resolve));
 // Only a selected color metric needs the full regional dataset.
 const colors=window.AtlasRegionColorController?.setCountry(atlasMode);if(window.AtlasRegionColorController?.getMetric()!=='none')await colors;
 setupViewControls();let restored=linked||await restoreView();if(requestedHistoryHash){history.replaceState(null,'',requestedHistoryHash);await followPlaceLink();restored=true;}syncGlobe();
 atlasStarting=false;window.AtlasEntry.ready();
 const selection=atlasMode==='china'?selected?.layer.feature.properties.adcode:currentAtlas()?.getSelection();
 if(phoneCameraQuery.matches&&!restored&&(!selection||registry.countries[atlasMode].map?.initialSelection===selection))await navigateBounds(currentAtlas()?.bounds||registry.countries[atlasMode].home.bounds||homeBounds,{maxZoom:registry.countries[atlasMode].home.maxZoom||17,overview:!selection},false);
 if(window.AtlasEntry.previewCamera&&requestedCountry===initialCountry)map.jumpTo(window.AtlasEntry.previewCamera);
 window.AtlasEntry.finishPreview();
 finishStartup();controls();refreshStatus();updateLabels();saveViewSoon();
 $('map-loading').hidden=true;
 storeForRepeatVisits();
}
// sw.js keeps this deploy's files on the device and serves them from the next visit on; it is
// handed the files this visit loaded.
function storeForRepeatVisits(){
 if(!('serviceWorker' in navigator))return;
 navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(registration=>registration.active?.postMessage({store:[...new Set(performance.getEntriesByType('resource').map(e=>e.name).filter(url=>url.startsWith(location.origin)))]})).catch(()=>{});
}
let archipelagoHost,portalLoader,portalAdapters;
function createPortals(){
  if(portalLoader)return;
  archipelagoHost={async stopCamera(){cancelNavigation();await motionRenderer.end();unlockCamera();},setQuizActive(value){quiz.active=value;quiz.type=value?'regional':undefined;window.AtlasRegionColorController?.suspend(value);$('map-shell').dataset.quiz=String(value);satelliteDisplay?.sync();controls();},isBusy:()=>quiz.active||countrySwitching,isMoving:()=>cameraBusy,controls,fit:fitCountry,refreshLabels:updateLabels,syncAppearance:()=>satelliteDisplay?.sync(),syncContexts:syncContextAppearance,started:startupFinished};
  // Adapters by name (countries.js gives each country's); loaded independently from the registry.
  portalAdapters={antarctica:async(_id,map)=>(await import('./antarctica.mjs')).addAntarctica(map,archipelagoHost),korea:(_id,map)=>window.AtlasKorea.addKoreaPortal(map,{comparison,isBusy:()=>quiz.active||countrySwitching,isMoving:()=>cameraBusy,controls,fit:fitCountry,switchAtlas:changeAtlas,returnToChina:()=>changeAtlas('china')}),
  mongolia:(_id,map)=>window.AtlasMongolia.addMongoliaPortal(map,{isBusy:()=>quiz.active||countrySwitching,isMoving:()=>cameraBusy,controls,fit:fitCountry,switchAtlas:changeAtlas,returnToChina:()=>changeAtlas('china'),population:p=>provincePopulation.mongolia[p.iso]||provincePopulation.mongolia[provincePopulation.mongoliaAliases[(p.en||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'')]]}),
  japan:(_id,map)=>window.AtlasJapan.addJapanPortal(map,{comparison,isBusy:()=>quiz.active||countrySwitching,isMoving:()=>cameraBusy,controls,fit:fitCountry,switchAtlas:changeAtlas}),
  archipelago:(id,map)=>window.AtlasArchipelago.addArchipelagoPortal(map,archipelagoHost,id),'southeast-asia':(id,map)=>window.AtlasSoutheastAsia.addCountryPortal(map,archipelagoHost,id),russia:(_id,map)=>window.AtlasRussia.addRussiaPortal(map,archipelagoHost)};
  portalLoader=window.AtlasCountryLoader.createCountryLoader(async id=>{
    const resources=window.AtlasCountryLoader.createMapResources(map);
    try{const atlas=await portalAdapters[registry.countries[id].adapter](id,resources.map);resources.commit();atlases[id]=atlas;return atlas;}
    catch(error){resources.dispose();document.getElementById(id+'-sidebar')?.remove();throw error;}
  });
}
async function addPortals(){
  createPortals();
  const ids=registry.ids.filter(id=>portalAdapters[registry.countries[id].adapter]);
  const results=await portalLoader.ensureAll(ids);
  results.forEach((result,i)=>{if(result.status==='rejected')console.warn(ids[i]+' outline could not load',result.reason);});
}
// Regional country collections and capitals, after China's first view. Capitals follow
// the portals: their legend lives in the Korea panel.
async function addRegions(capitals){
  // Each step stands alone: one that fails to load leaves the others, and every country switch, working.
  const step=async(name,run)=>{try{await run();}catch(error){console.warn(name+' could not load',error);}};
  await step('Southern Africa',async()=>{southernAfrica=await window.AtlasSouthernAfrica.addSouthernAfrica(map,archipelagoHost);});
  // Europe's previews are large (the UK's carries 20 m coasts and its overseas territories), so
  // they load after the first view unless Europe is the first view.
  europe=window.AtlasEurope.createEurope(map,archipelagoHost);if(europe.handles(window.AtlasEntry.current))await step('Europe',()=>europe.ensure(window.AtlasEntry.current));
  await step('Capitals',async()=>{capitalDisplay=window.AtlasCapitals.createCapitalDisplay(map,{mode:()=>historyActive()&&chinaHistory.hasHistoricalCities?'roc-history':atlasMode,quiz:()=>quiz.active},await capitals);});
  window.AtlasDev.mount({eligible:()=>atlasMode==='china'&&!quiz.active&&!countrySwitching&&selected?.layer.feature.properties.adcode===310105});
  window.addEventListener('atlas-developer-change',async()=>{southernAfrica?.syncDeveloper();europe.syncDeveloper();syncPortals(atlasMode);for(const atlas of Object.values(atlases))atlas.syncDeveloper?.();if(!window.AtlasDev.allows(atlasMode))await changeAtlas(registry.fallback,false);});
  atlasesReady=true;finishAtlases();
}
let viewSaveTimer,viewControlsReady=false;
function captureView(){const center=map.getCenter();return {v:1,country:atlasMode,center:[+center.lng.toFixed(6),+center.lat.toFixed(6)],zoom:+map.getZoom().toFixed(4),...(Math.abs(map.getBearing())>.0001?{bearing:+map.getBearing().toFixed(4)}:{}),selection:atlasMode==='china'?selected?.layer.feature.properties.adcode:currentAtlas()?.getSelection(),scope:currentAtlas()?.getScope?.(),mode:currentAtlas()?.getMode?.()||($('mode-province').getAttribute('aria-pressed')==='true'?1:2),locked:$('mode-lock').getAttribute('aria-pressed')==='true',language:currentAtlas()?.getLanguage?.()||window.AtlasLabels.getLanguage(),colorBy:window.AtlasRegionColorController?.getMetric()||'none',layers:Object.fromEntries(window.AtlasView.controls.filter(id=>$(id)).map(id=>[id,id==='satellite-opacity'?$(id).value:$(id).checked]))};}
function viewHash(view){
 // Local preferences can include controls for other countries. Only share this map.
 const visible=new Set([...registry.countries[view.country].controls,'satellite-layer','satellite-opacity']);
 const layers=Object.fromEntries(Object.entries(view.layers).filter(([id])=>visible.has(id)));
 const year=historyActive()?chinaHistory.year:atlasMode==='russia'?currentAtlas()?.historicalYear:null;
 const hash=window.AtlasView.hashFor({...view,layers,selection:historyActive()?chinaHistory.selection:view.selection});
 return year&&hash?hash.replace('/view=','/history='+year+'&view='):hash;
}
window.AtlasFeedback.configureReports(()=>{
 const view=captureView(),url=new URL(location.href);url.hash=viewHash(view);
 const sidebar=[...document.querySelectorAll('.sidebar')].find(node=>!node.hidden&&getComputedStyle(node).display!=='none');
 const place=view.selection?sidebar?.querySelector('.country-selection-heading h2')?.textContent.trim():'';
 return {country:registry.countries[view.country].en||view.country,place,selection:view.selection,center:view.center,zoom:view.zoom,url:url.href};
});
let followingLink=0;
function saveView(force=false){
 if(!viewControlsReady||atlasStarting||restoringView||quiz.active||(!force&&cameraBusy)||countrySwitching||countryLoadFailed)return;
 const view=captureView();
 try{window.AtlasView.write(view,localStorage);}catch{}
 // A hash change can point at the next country before its map has loaded.
 if(followingLink||force||map.isMoving()||window.AtlasEntry.fromHash(location.hash)!==atlasMode)return;
 const hash=viewHash(view);
 if(hash&&hash!==location.hash)history.replaceState(history.state,'',hash);
}
function saveViewSoon(){clearTimeout(viewSaveTimer);viewSaveTimer=setTimeout(saveView,180);}
function readSavedView(){try{return window.AtlasView.read(atlasMode,localStorage);}catch{return null;}}
async function restoreView(linked){
 const shared=linked||window.AtlasView.fromHash(location.hash);
 const saved=shared||(!location.hash.includes('/place=')&&!location.hash.startsWith('#place=')?readSavedView():null);
 if(!saved||saved.country!==atlasMode)return;
 restoringView=true;
 try{
  await window.AtlasRegionColorController?.setCountry(atlasMode,saved.colorBy);
  if(currentAtlas()?.setLanguage)currentAtlas().setLanguage(saved.language);else window.AtlasLabels.setLanguage(saved.language);
  if(historyActive()){if(saved.selection||chinaHistory.selection)chinaHistory.selectPlace(saved.selection||'',false);}
  else if(atlasMode==='china'){if(saved.selection&&!regionByCode.has(Number(saved.selection))&&!regionByCode.has(saved.selection))await loadChinaCounties();const layer=regionByCode.get(Number(saved.selection))||regionByCode.get(saved.selection);if(layer)await selectRegion(layer,layer.feature.properties.provinceCode||layer.feature.properties.adcode,false);}
  else await currentAtlas().restore(saved.selection,saved.scope);
  for(const [id,value] of Object.entries(saved.layers)){const el=$(id);if(!el)continue;if(id==='satellite-opacity'){el.value=value;el.dispatchEvent(new Event('input'));}else{el.checked=value;el.dispatchEvent(new Event('change'));}}
  $('mode-lock').setAttribute('aria-pressed',String(saved.locked));
  if(atlasMode==='china'){setMode(saved.mode===1?'province':'prefecture');syncLayers();}else currentAtlas().setMode(saved.mode,false,true);
  if(saved.camera!==false&&(!registry.countries[atlasMode].view.frame||saved.scope===registry.countries[atlasMode].view.frame))map.jumpTo({center:saved.center,zoom:saved.zoom,bearing:saved.bearing||0});updateLabels();
 }finally{restoringView=false;}
 return true;
}
// Run again for country pages added after the first view (joinOverviewStart).
function setupViewControls(){
 for(const sidebar of document.querySelectorAll('.sidebar:not(.startup-sidebar)')){
  const target=sidebar.querySelector('[id$="layers-panel"]');if(!target||target.querySelector('.view-preferences'))continue;
  const section=document.createElement('section');section.className='view-preferences';
  const label=document.createElement('label');label.textContent='Map label language';
  const regional=atlasFor(sidebar.id.replace(/-sidebar$/,'')),singapore=sidebar.id==='singapore-sidebar',select=document.createElement('select');if(regional?.labelLanguages)select.dataset.regionalLanguage='';else if(singapore)select.dataset.singaporeLanguage='';else select.dataset.labelLanguage='';select.setAttribute('aria-label','Map label language');
  for(const [value,text] of regional?.labelLanguages|| (singapore?[['zh','Chinese'],['ms','Malay'],['en','English'],['ta','Tamil']]:[['both','Bilingual'],['en','English'],['local','Local language']]))select.append(new Option(text,value));
  if(regional?.labelLanguages)select.value=regional.getLanguage();else if(singapore)select.value=atlases.singapore.getLanguage();
  select.onchange=()=>{if(regional?.labelLanguages)regional.setLanguage(select.value);else if(singapore)atlases.singapore.setLanguage(select.value);else window.AtlasLabels.setLanguage(select.value);updateLabels();saveViewSoon();};label.append(select);label.hidden=regional?.labelLanguages?.length===1;
  const share=document.createElement('button');share.className='quiet-button';share.textContent='Copy map view link';
  const status=document.createElement('p');status.setAttribute('role','status');status.className='quiz-note';
  const sharedLink=document.createElement('a');sharedLink.textContent='Open shared view';sharedLink.hidden=true;
  const fallback=document.createElement('input');fallback.readOnly=true;fallback.hidden=true;fallback.setAttribute('aria-label','Map view link');
  share.onclick=async()=>{const url=new URL(location.href);url.hash=viewHash(captureView());sharedLink.href=url.href;sharedLink.hidden=false;try{await navigator.clipboard.writeText(url.href);status.textContent='Map view link copied.';}catch{fallback.value=url.href;fallback.hidden=false;fallback.select();status.textContent='Copy this link to share the same map view.';}};
  section.append(label,share,status,sharedLink,fallback);target.append(section);
 }
 window.AtlasLabels.setLanguage(window.AtlasLabels.getLanguage());if(viewControlsReady)return;viewControlsReady=true;document.addEventListener('change',saveViewSoon);document.addEventListener('input',saveViewSoon);document.addEventListener('click',saveViewSoon);map.on('moveend',saveViewSoon);window.addEventListener('pagehide',()=>saveView(true));
}
async function followPlaceLink(){
 followingLink++;
 try{return await applyPlaceLink();}
 finally{followingLink--;saveViewSoon();}
}
async function applyPlaceLink(){
 const hash=location.hash;
 const russian=/^#russia\/history=(\d+)(?:&view=(.*))?$/.exec(hash),oldSoviet=/^#soviet-union-1988(?:\/view=(.*))?$/i.exec(hash);
 if((russian||oldSoviet)&&allReady&&!quiz.active){
  if(atlasMode!=='russia'&&!await changeAtlas('russia',false))return;
  await currentAtlas().setHistoryYear(oldSoviet?1988:+russian[1]);
  const encoded=russian?.[2]||oldSoviet?.[1];
  if(encoded?.length<10000){
   let saved=window.AtlasView.fromHash('#russia/view='+encoded);
   if(oldSoviet)try{const view=JSON.parse(decodeURIComponent(encoded));view.country='russia';view.scope='history';view.layers=Object.fromEntries(Object.entries(view.layers||{}).map(([id,value])=>[id.replace(/^su-/,'ru-'),value]));saved=window.AtlasView.validate(view);}catch{}
   if(saved?.country==='russia'){await restoreView(saved);await currentAtlas().setHistoryYear(oldSoviet?1988:+russian[1]);}
  }
  return;
 }
 const legacy=/^#china-1949(?:\/view=(.*))?$/i.exec(hash);
 const historical=/^#china\/history=(2|250|742|1100|1430|1820|1949)(?:&view=(.*))?$/.exec(hash);
 if((historical||legacy)&&allReady&&!quiz.active){
  if(atlasMode!=='china'&&!await changeAtlas('china',false))return;
  if(location.hash===hash&&atlasMode==='china')return loadChinaHistory().then(async view=>{
   await view.set(true,legacy?1949:+historical[1]);
   const encoded=legacy?.[1]||historical?.[2];
   if(encoded?.length<10000){
    let saved=window.AtlasView.fromHash('#china/view='+encoded);
    if(legacy)try{const old=JSON.parse(decodeURIComponent(encoded));saved=window.AtlasView.validate({...old,country:'china',layers:{...old.layers,...(legacy&&typeof old.layers?.['roc-capital-layer']==='boolean'?{'capital-layer':old.layers['roc-capital-layer']}:{})}});}catch{}
    if(saved)await restoreView(saved);
   }
   return true;
  }).catch(()=>historyStatus('Historical boundaries could not load.'));
  return;
 }
 const routeCountry=window.AtlasEntry.fromHash(location.hash);if(routeCountry&&!window.AtlasDev.allows(routeCountry)){window.AtlasEntry.remember(atlasMode,{preservePlace:false});return;}
  const shared=window.AtlasView.fromHash(location.hash);
  if(shared&&allReady){
   await atlasesSetup;
   if(location.hash!==hash||quiz.active)return;
   if(shared.country!==atlasMode&&!await changeAtlas(shared.country,false))return;
   if(historyActive())chinaHistory.leave();
   if(location.hash===hash)await restoreView(shared);
   return;
  }
  const country=window.AtlasEntry.fromHash(location.hash);
  if(country&&!location.hash.includes('place=')){
    if(!allReady)return;if(country!==atlasMode)await atlasesSetup;
    if(cameraBusy){map.once('idle',followPlaceLink);return;}
    if(country===atlasMode)window.AtlasEntry.remember(country);else await changeAtlas(country);return;
  }
  if(allReady&&routeCountry==='china'&&atlasMode!=='china'){if(!await changeAtlas('china',false))return;}
  const code=placeTools?.linkCode();
  if(!allReady||!code)return;
  if(atlasMode!=='china'||!chinaReady){if(!await changeAtlas('china',false))return;}
  if(!regionByCode.has(Number(code))&&!regionByCode.has(code))await loadChinaCounties();
  const layer=regionByCode.get(Number(code))||regionByCode.get(code);if(!layer)return;
  if(cameraBusy){map.once('idle',followPlaceLink);return;}
  if(quiz.active){configureQuiz();map.once('idle',followPlaceLink);return;}
  if(atlasMode!=='china')await changeAtlas('china',false);
  await selectRegion(layer,layer.feature.properties.provinceCode||layer.feature.properties.adcode);
}
window.addEventListener('hashchange',followPlaceLink);
$('province').addEventListener('change',e=>{if(historyActive()&&chinaHistory.isRepublic){if(e.target.value)chinaHistory.selectPlace(e.target.value);else reset();return;}const code=Number(e.target.value);code?selectRegion(provinceLayers.get(code),code):reset();});
for(const id of ['province-layer','prefecture-layer','other-layer'])$(id).addEventListener('change',()=>{
  if(cameraBusy)return;clearHover();syncLayers();
  if(selected&&selected.layer.feature.properties.level!=='province'){
    const checkbox=isPrefectureLevel(selected.layer.feature.properties)?'prefecture-layer':'other-layer';if(!$(checkbox).checked)selectRegion(provinceLayers.get(activeCode),activeCode,false);
  }
  updateLabels();refreshStatus();
});
$('label-layer').addEventListener('change',updateLabels);map.on('movestart',pauseMapLabels);map.on('moveend',updateLabels);map.on('atlashistoryready',updateLabels);
$('mode-province').onclick=()=>{if(atlasMode!=='china')return currentAtlas().setMode(1);if(!countrySwitching){clearHover();setMode('province');syncLayers();updateLabels();}};
$('mode-prefecture').onclick=()=>{if(atlasMode!=='china')return currentAtlas().setMode(2);if(!countrySwitching){clearHover();setMode('prefecture');$('prefecture-layer').checked=true;syncLayers();refreshStatus();}};
$('mode-lock').onclick=()=>{const locked=$('mode-lock').getAttribute('aria-pressed')!=='true';$('mode-lock').setAttribute('aria-pressed',String(locked));$('mode-lock').title=locked?'Unlock selection level':'Lock selection level';currentAtlas()?.setLevelLocked?.(locked);};
$('tab-extra').onclick=()=>showPanel('extra');$('tab-explore').onclick=()=>showPanel('explore');$('tab-layers').onclick=()=>showPanel('layers');$('tab-quiz').onclick=()=>openChinaQuiz();
// Clear a map selection from any focused control without moving the camera.
document.addEventListener('keydown',event=>{
 if(event.key!=='Escape'||event.isComposing||event.target.closest?.('.details-resizable, #country-menu')||document.querySelector('dialog[open], [popover]:popover-open')||atlasStarting||countrySwitching||quiz.active)return;
 if(cameraBusy){cancelNavigation();const epoch=navigationEpoch;void motionRenderer.end({interactive:true}).then(()=>{if(epoch===navigationEpoch)unlockCamera();});}
 clearHover();
 if(atlasMode==='china'){
  clearSelection();chinaHistory?.clear();activeCode=null;$('province').value='';$('selection').hidden=true;$('tab-explore').hidden=true;$('breadcrumb-region').hidden=true;$('map-shell').dataset.selected='false';clearSearch();showPanel('layers');syncLayers();
 }else currentAtlas()?.deselect?.();
 updateLabels();saveViewSoon();
},true);
$('search').addEventListener('input',renderSearch);$('search').addEventListener('keydown',e=>{if(e.key==='Escape')clearSearch();if(e.key==='Enter')$('search-results').querySelector('button')?.click();});
function randomPlace(){
  if(!allReady)return;
  const places=regionIndex.filter(r=>r.layer.feature.geometry&&isPrefectureLevel(r.layer.feature.properties)&&r.layer!==selected?.layer);
  if(!places.length)return;
  const {layer}=places[Math.floor(Math.random()*places.length)];
  return selectRegion(layer,layer.feature.properties.provinceCode);
}
$('surprise').onclick=()=>atlasMode!=='china'?currentAtlas().random():randomPlace();
$('home').onclick=()=>atlasMode!=='china'?currentAtlas().home():quiz.active?configureQuiz():reset();$('selection-reset').onclick=reset;$('fit-map').onclick=viewParent;
function zoomBy(amount){
  if(lastNavigation)lastNavigation.adjusted=true;
 if(!allReady||countrySwitching)return;
 const minimum=registry.countries[atlasMode]?.freeGlobePan ? .5+Math.log2(Math.cos(map.getCenter().lat*Math.PI/180)):map.getMinZoom(),zoom=Math.max(minimum,Math.min(map.getMaxZoom(),map.getZoom()+amount));
 if(zoom===map.getZoom())return;
 return navigateBounds(homeBounds,{camera:{center:map.getCenter(),zoom},padding:[0,0],manual:true});
}
function viewParent(){
  if(!allReady)return;
  const camera={manual:true};
  if(atlasMode!=='china')return activeCountryQuiz()?.active?activeCountryQuiz().fit():currentAtlas().viewParent(camera);
  if(activeChinaQuiz())return activeChinaQuiz().fit();
  if(quiz.active)return fitQuizScope(true,camera);
  if(!selected)return reset(camera);
  const p=selected.layer.feature.properties;
  if(p.level==='province')return reset(camera);
  const parent=p.parentCity?regionByCode.get(p.parentCity):provinceLayers.get(p.provinceCode||activeCode);
  return parent?selectRegion(parent,parent.feature.properties.adcode,true,camera):reset(camera);
}
$('zoom-in').onclick=()=>zoomBy(1);$('zoom-out').onclick=()=>zoomBy(-1);
// The map projection is part of the saved account/device settings.
const globeKey='boundary-atlas-globe-v1';try{if(window.AtlasSettings.getSettings().projection==='globe')$('globe-view').setAttribute('aria-pressed','true');}catch{}
function syncGlobe(refit=true){const button=$('globe-view'),polar=!!registry.countries[atlasMode]?.polar,type=polar?'globe':window.AtlasSettings.getSettings().projection,changed=map.getProjection?.()?.type!==type;button.disabled=polar;document.getElementById("settings-projection")?.toggleAttribute("disabled",polar);button.setAttribute('aria-pressed',String(type==='globe'));button.title=polar?'Antarctica globe view':'Globe view';if(changed){map.setProjection({type});updateLabels();}syncPhoneCamera();globeFloor();if(changed&&refit&&!atlasStarting&&!countrySwitching&&!quiz.active&&!(atlasMode==='china'?selected:currentAtlas()?.getSelection()))navigateBounds(currentAtlas()?.bounds||homeBounds,{paddingTopLeft:[35,76],paddingBottomRight:[55,55],maxZoom:registry.countries[atlasMode]?.home.maxZoom||8,manual:true,overview:registry.countries[atlasMode]?.home.globeBounds?true:undefined},false);}
// The globe's smallest size nearly fills the map (about 95% of its shorter side, calibrated by eye: MapLibre draws it
// smaller than the 512·2^zoom/π px diameter suggests); the flat map keeps zoom 0.5 on every device.
function globeFloor(){if(registry.countries[atlasMode]?.freeGlobePan){map.setMinZoom(.5);return;}const globe=map.getProjection?.()?.type==='globe',c=map.getContainer(),padding=window.AtlasSheet?.navigationPadding();map.setMinZoom(globe?(padding?Math.max(-2,Math.min(.5,Math.log2(.9*Math.min(c.clientWidth-padding.left-padding.right,c.clientHeight-padding.top-padding.bottom)*Math.PI/512))):Math.max(.5,Math.log2(1.33*Math.min(c.clientWidth,c.clientHeight)*Math.PI/512))):.5);}
map.on('resize',globeFloor);
$('globe-view').onclick=()=>{const on=$('globe-view').getAttribute('aria-pressed')!=='true';$('globe-view').setAttribute('aria-pressed',String(on));try{localStorage.setItem(globeKey,String(on));}catch{}if(window.AtlasSettings.getSettings().projection!==(on?'globe':'mercator'))window.AtlasSettings.setSettings({projection:on?'globe':'mercator'});syncGlobe();};$('retry').onclick=()=>location.reload();
window.AtlasSettings.mountSettings({refreshLabels:updateLabels,refreshStyling:updateProvinceStyling,getProjection:()=>$('globe-view').getAttribute('aria-pressed')==='true'?'globe':'mercator',setProjection:value=>{if(($('globe-view').getAttribute('aria-pressed')==='true')!==(value==='globe'))$('globe-view').click();}});
window.AtlasComfortModule.installAtlasComfort(map);
document.addEventListener('atlas-comfort-country',e=>{if(!quiz.active)changeAtlas(e.detail,true);});
window.AtlasPerformanceController.mountSettings();
window.AtlasInputController=window.AtlasInput.attach(map,{canInteract:()=>!atlasStarting&&!countrySwitching,beforeInput:event=>{if(cameraBusy){cancelNavigation();const epoch=navigationEpoch;Promise.resolve(motionRenderer.end({interactive:true})).then(()=>{if(epoch===navigationEpoch)unlockCamera();});}window.AtlasPerformanceController.prepareInput(event);}});
window.AtlasInputController.mountSettings();
$('about-open').onclick=()=>$('about').showModal();$('about-close').onclick=()=>$('about').close();$('about').addEventListener('click',e=>{if(e.target!==$('about'))return;const r=$('about').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('about').close();});
function initQuiz(){mountChinaPrefectureQuiz();chinaFirstQuiz?.setup();}
function clearQuizHighlights(){for(const layer of quiz.highlighted)setRegionState(layer,{quizCorrect:false,quizWrong:false,quizTarget:false});quiz.highlighted=[];clearHover();}
function configureQuiz(){return activeChinaQuiz()?.end();}
function fitQuizScope(){return activeChinaQuiz()?.fit();}
let previousSize;
new ResizeObserver(()=>{const size=$('map').getBoundingClientRect();if(previousSize&&previousSize.width===size.width&&previousSize.height===size.height)return;const rotated=previousSize&&Math.min(previousSize.width,size.width)<=760&&
  (previousSize.width>previousSize.height)!==(size.width>size.height)&&
  Math.abs(previousSize.width-size.width)>100;
 previousSize={width:size.width,height:size.height};map.resize();updateLabels();
 if(rotated&&allReady&&!atlasStarting&&!countrySwitching&&!cameraBusy&&!map.isMoving()&&
    lastNavigation?.mode===atlasMode&&!lastNavigation.adjusted&&!lastNavigation.options.camera&&
    !quiz.active&&!activeCountryQuiz()?.active&&!activeChinaQuiz()){
  navigateBounds(lastNavigation.bounds,{...lastNavigation.options,manual:false},false);
 }
}).observe($('map'));
if(document.modelContext?.registerTool){try{Promise.resolve(document.modelContext.registerTool({name:'navigate_to_province',description:'Select a province, show its details, and zoom to its boundary. Returns when movement finishes.',inputSchema:{type:'object',properties:{adcode:{type:'integer',enum:Object.keys(english).map(Number)}},required:['adcode'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute:async input=>{if(!input||!Number.isInteger(input.adcode)||!Object.hasOwn(english,input.adcode)||!allReady)throw new Error('A loaded province administrative code is required.');if(quiz.active)throw new Error("End the quiz before navigating to a region.");if(cameraBusy)throw new Error('The map is moving. Wait until the current navigation completes.');if(atlasMode!=='china')await changeAtlas('china',false);await selectRegion(provinceLayers.get(input.adcode),input.adcode);return{adcode:input.adcode,name:english[input.adcode]};}})).catch(()=>{});}catch{}}
showPanel('layers');controls();init();

// All China quiz levels share one UI, scoring, keyboard and persistence implementation.
const chinaQuizTab=$('tab-quiz');let chinaQuizLevel='provinces';
const chinaQuizRecords=()=>provinceFeatures.map(f=>{const p=f.properties,b=provinceLayers.get(p.adcode).getBounds();return{id:String(p.adcode),level:1,en:englishName(p),local:p.name,localLang:'zh',aliases:[shortName(p.name),...(p.searchAliases||'').split(/[;,|]/).filter(Boolean)],bounds:[[b.getWest(),b.getSouth()],[b.getEast(),b.getNorth()]],center:p.centroid||p.center};});
const chinaQuizHost={isBusy:()=>quiz.active||countrySwitching,isMoving:()=>cameraBusy,stopCamera:()=>cancelNavigation(),controls,fit:fitCountry,setQuizActive(value){if(value)chinaHistory?.leave();quiz.active=value;quiz.type=value?'province':undefined;window.AtlasRegionColorController?.suspend(value);for(const layer of provinceLayers.values())setRegionState(layer,{quizActive:value});$('map-shell').dataset.quiz=String(value);satelliteDisplay?.sync();syncLayers();controls();}};
chinaFirstQuiz=window.AtlasFirstLevelQuiz.createFirstLevelQuiz(map,chinaQuizHost,
 {country:'china',idProperty:'adcode',sidebar:$('china-sidebar'),prefix:'cn',tab:chinaQuizTab,attachTab:false,returnPanelId:'layers-panel',ready:()=>allReady&&chinaReady,records:chinaQuizRecords,
 fitScope:()=>fitHome(true,{manual:true}),
 fillLayers:()=>['province-fill','province-fragment-fill','province-fill-motion','province-fragment-fill-motion'].filter(id=>map.getLayer(id)),lineLayer:'province-lines',mark:(r,state)=>setRegionState(provinceLayers.get(Number(r.id)),state),
 pick:point=>{const f=map.queryRenderedFeatures(point,{layers:['province-fill','province-fragment-fill'].filter(id=>map.getLayer(id))})[0];return f&&String(f.properties.adcode);},
 capture:()=>({selected:selected?.layer,activeCode,mode:$('map-shell').dataset.level}),
 begin:async()=>{clearQuizHighlights();clearSelection();clearSearch();activeCode=null;$('province').value='';$('breadcrumb-region').hidden=true;setMode('province');},
 hideLabels:()=>{labels.forEach(label=>label.remove());labels.length=0;},review:()=>{},
 restore:async saved=>{if(saved.selected)selectRegion(saved.selected,saved.selected.feature.properties.provinceCode||saved.selected.feature.properties.adcode,false);else{activeCode=saved.activeCode;setMode(saved.mode||'province');syncLayers();}showPanel('layers');updateLabels();},onOpen:()=>{chinaQuizLevel='provinces';$('cn-quiz-level').value='provinces';$('quiz-panel').hidden=true;}});
function chinaQuizLevelPicker(parent,value,id){const label=document.createElement('label');label.className='field-label quiz-level-choice';label.textContent='Category';label.htmlFor=id;const select=document.createElement('select');select.id=id;select.innerHTML='<option value="provinces">Provinces &amp; territories</option><option value="prefectures">Prefectures</option>'+(registry.countries.china.quiz?.cities?'<option value="cities">Cities</option>':'')+'<option value="miscellaneous">Miscellaneous</option>';select.value=value;select.onchange=()=>{chinaQuizLevel=select.value;openChinaQuiz();};label.append(select);parent.querySelector('[data-q=scope-label]').after(label);}
function openChinaCities(options={}){chinaCityQuiz??=window.AtlasCityQuiz.createCityQuiz(map,chinaQuizHost,{get ready(){return allReady&&chinaReady;}},{country:'china',sidebar:$('china-sidebar'),tab:chinaQuizTab,prefix:'cn-cities',addPicker:panel=>chinaQuizLevelPicker(panel.querySelector('[data-q=setup]'),'cities','cn-cities-quiz-level'),hidePrefix:null,lineLayer:'province-lines',hideLabels:()=>{labels.forEach(label=>label.remove());labels.length=0;},restore:()=>{syncLayers();updateLabels();}});$('cn-quiz-panel').hidden=true;$('quiz-panel').hidden=true;$('cn-cities-quiz-level').value='cities';chinaCityQuiz.open(options);}
function openChinaMisc(options={}){chinaMiscQuiz??=window.AtlasChinaMiscQuiz.createChinaMiscQuiz(map,chinaQuizHost,{sidebar:$('china-sidebar'),tab:chinaQuizTab,ready:()=>allReady&&chinaReady,addPicker:(panel,id)=>chinaQuizLevelPicker(panel.querySelector('[data-q=setup]'),'miscellaneous',id),native:{homeBounds:()=>homeBounds,capture:()=>({selected:selected?.layer,activeCode,mode:$('map-shell').dataset.level}),begin:async()=>{clearQuizHighlights();clearSelection();clearSearch();activeCode=null;$('province').value='';$('breadcrumb-region').hidden=true;setMode('province');},hideLabels:()=>{labels.forEach(label=>label.remove());labels.length=0;},restore:async saved=>{if(saved.selected)await selectRegion(saved.selected,saved.selected.feature.properties.provinceCode||saved.selected.feature.properties.adcode,false);else{activeCode=saved.activeCode;setMode(saved.mode||'province');syncLayers();}showPanel('layers');updateLabels();}}});chinaMiscQuiz.open(options);}
function chinaPrefectureRecords(){return AtlasQuiz.candidates([...regionByCode.values()],{includeTaiwan:true}).map(layer=>{
 const p=layer.feature.properties,b=layer.getBounds();return{id:String(p.adcode),level:2,parent:String(p.provinceCode),en:englishName(p),local:p.name,localLang:'zh',qualifiers:[english[p.provinceCode],provinceLayers.get(p.provinceCode)?.feature.properties.name,provinceLayers.get(p.provinceCode)?.feature.properties.name?.replace(/(?:壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区|省|市)$/u,'')].filter(Boolean),aliases:[...(Array.isArray(p.regional)?p.regional:[]),...(p.searchAliases||'').split(/[;,|]/).filter(Boolean)],overseas:p.provinceCode===710000&&chinaPrefectureQuiz?.scope!=='710000',bounds:[[b.getWest(),b.getSouth()],[b.getEast(),b.getNorth()]],center:p.centroid||p.center};
});}
function migrateChinaPrefectureDrafts(){
 const owner=window.AtlasQuizRecords.quizRecords.accountId||'guest';
 try{const legacy=JSON.parse(localStorage.getItem('china-atlas-name-quiz-v2:'+owner)||'{}');for(const [scope,draft]of Object.entries(legacy.drafts||{})){
  const key='boundary-atlas-first-quiz-v2:'+owner+':china-prefectures:'+scope,data=JSON.parse(localStorage.getItem(key)||'{}');if(data.legacyImported)continue;
  if(!data.draft)data.draft={...draft,found:(draft.found||[]).map(String),hinted:(draft.hinted||[]).map(String),spellingWarnings:(draft.spellingWarnings||[]).map(([id,n])=>[String(id),n]),scope,overseas:false};data.legacyImported=true;localStorage.setItem(key,JSON.stringify(data));
 }}catch{}
}
function mountChinaPrefectureQuiz(){
 if(chinaPrefectureQuiz)return;const records=chinaPrefectureRecords(),scopes=[{id:'',label:'All China'},...provinceFeatures.map(f=>f.properties).filter(p=>records.some(r=>r.parent===String(p.adcode))).sort((a,b)=>englishName(a).localeCompare(englishName(b))).map(p=>({id:String(p.adcode),label:bilingualName(p)}))];
 chinaPrefectureQuiz=window.AtlasFirstLevelQuiz.createFirstLevelQuiz(map,chinaQuizHost,{
  country:'china',config:{level:2,plural:'Prefectures',singular:'prefecture',scopeLabel:'Province',scopes,overseasLabel:'Include Taiwan'},storageKey:scope=>'china-prefectures:'+scope,
  fitScope:()=>{const layer=provinceLayers.get(Number(chinaPrefectureQuiz.scope));return layer?chinaQuizHost.fit(layer.getBounds(),regionZoom(layer.feature.properties),{manual:true}):fitHome(true,{manual:true});},
  idProperty:'adcode',sidebar:$('china-sidebar'),prefix:'cn-prefectures',tab:chinaQuizTab,attachTab:false,returnPanelId:'layers-panel',ready:()=>allReady&&chinaReady,records:chinaPrefectureRecords,
  fillLayers:()=>['prefecture-fill','prefecture-fragment-fill','prefecture-fill-motion','prefecture-fragment-fill-motion'].filter(id=>map.getLayer(id)),lineLayer:'prefecture-lines',
  mark:(r,state)=>setRegionState(regionByCode.get(Number(r.id))||regionByCode.get(r.id),state),pick:point=>{const f=map.queryRenderedFeatures(point,{layers:['prefecture-fill','prefecture-fragment-fill'].filter(id=>map.getLayer(id))})[0];return f&&String(f.properties.adcode);},
  capture:()=>({selected:selected?.layer,activeCode,mode:$('map-shell').dataset.level}),begin:async()=>{clearQuizHighlights();clearSelection();clearSearch();activeCode=null;$('province').value='';$('breadcrumb-region').hidden=true;setMode('prefecture');},
  hideLabels:()=>{labels.forEach(label=>label.remove());labels.length=0;},review:()=>{},
  restore:async saved=>{if(saved.selected)await selectRegion(saved.selected,saved.selected.feature.properties.provinceCode||saved.selected.feature.properties.adcode,false);else{activeCode=saved.activeCode;setMode(saved.mode||'province');syncLayers();}showPanel('layers');updateLabels();},
  onOpen(){migrateChinaPrefectureDrafts();chinaQuizLevel='prefectures';$('china-quiz-level').value='prefectures';}
 });chinaQuizLevelPicker(chinaPrefectureQuiz.panel.querySelector('[data-q=setup]'),'prefectures','china-quiz-level');
}
function openChinaQuiz(options={}){if(activeChinaQuiz())return;for(const q of [chinaFirstQuiz,chinaPrefectureQuiz,chinaCityQuiz,chinaMiscQuiz])if(q)q.panel.hidden=true;$('quiz-panel').hidden=true;if(chinaQuizLevel==='miscellaneous'){openChinaMisc(options);return;}if(chinaQuizLevel==='cities'){openChinaCities(options);return;}if(chinaQuizLevel==='provinces')chinaFirstQuiz.open(options);else{mountChinaPrefectureQuiz();chinaPrefectureQuiz.open(options);}}
chinaQuizLevelPicker($('cn-quiz-panel').querySelector('[data-q=setup]'),'provinces','cn-quiz-level');
// A selected province opens its prefectures; an unselected map keeps the last level.
chinaQuizTab.onclick=()=>{const scope=!quiz.active&&activeCode&&chinaPrefectureRecords().some(r=>r.parent===String(activeCode))?String(activeCode):undefined;if(scope)chinaQuizLevel='prefectures';openChinaQuiz(scope?{scope}:{});};

let accountQuizNavigation=0;
globalThis.addEventListener('atlas-quiz-open',async event=>{
 const intent=event.detail,country=intent?.country;if(!registry.countries[country]?.quiz)return;const epoch=++accountQuizNavigation;
 await startupFinished;if(epoch!==accountQuizNavigation)return;
 if(quiz.active){if(activeChinaQuiz())await activeChinaQuiz().end();else if(activeCountryQuiz()?.active)await activeCountryQuiz().end();else{cancelNavigation();configureQuiz();}}
 if(epoch!==accountQuizNavigation||quiz.active)return;
 if(!await changeAtlas(country,true)||epoch!==accountQuizNavigation)return;mountCountryQuiz();
 if(country==='china'){chinaQuizLevel=intent.level===4?'miscellaneous':intent.level===3?'cities':intent.level===2?'prefectures':'provinces';openChinaQuiz(intent);}
 else if(registry.countries[country].quiz.counties&&intent.level>=2)await currentAtlas()?.countyQuiz?.open(intent);
 else if(registry.countries[country].quiz.football&&[4,5].includes(intent.level))currentAtlas()?.footballQuiz?.open(intent);
 else if(registry.countries[country].quiz.cities&&intent.level===3)currentAtlas()?.cityQuiz?.open(intent);
 else currentAtlas()?.quiz?.open(intent);
 window.AtlasSheet?.expand?.();
});
