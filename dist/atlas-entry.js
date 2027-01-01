// Runs before styles and map imports, so a returning visitor never sees the
// wrong country's title or loading screen while boundaries are downloaded.
(()=>{
 const registry=window.AtlasCountries,countries=registry.countries;
 const storageKey='boundary-atlas-country-v1';
 const legacySoviet=/^#soviet-union-1988(?:\/view=(.*))?$/i.exec(location.hash);
 if(legacySoviet){let suffix='';try{if(legacySoviet[1]){const view=JSON.parse(decodeURIComponent(legacySoviet[1]));view.country='russia';view.scope='history';view.layers=Object.fromEntries(Object.entries(view.layers||{}).map(([id,value])=>[id.replace(/^su-/,'ru-'),value]));suffix='&view='+encodeURIComponent(JSON.stringify(view));}}catch{}history.replaceState(null,'','#russia/history=1988'+suffix);}
 const oldRepublic=hash=>/^#china-1949(?:\/view=.*)?$/i.test(hash);
 const fromHash=hash=>registry.route.exec(hash)?.[1].toLowerCase()||(hash.startsWith('#place=')||oldRepublic(hash)?'china':null);
 let saved;try{saved=localStorage.getItem(storageKey);}catch{}
 const allowed=country=>window.AtlasDev.allows(country);
 const requested=location.hash==='#start'?null:fromHash(location.hash)||(saved==='soviet-union-1988'?'russia':countries[saved]?saved:null);
 let initial=requested&&!allowed(requested)?registry.fallback:requested;
 let resolveChoice;
 const firstCountry=initial?Promise.resolve(initial):new Promise(resolve=>{resolveChoice=resolve;});
 // Begin China's small search index before styles and modules. Geometry sources
 // load independently; counties load only when their parent area is selected.
 // Keep this decision for the page lifetime, including phone rotation.
 const lowMemory=matchMedia('(max-width: 760px)').matches||matchMedia('(any-pointer: coarse)').matches||(navigator.deviceMemory>0&&navigator.deviceMemory<=4);
 const early={};
 if(initial==='china')for(const [key,url] of [['chinaRegions','data/china-regions.json']]){early[key]=fetch(url);early[key].catch(()=>{});}
 let current=initial;
 const root=document.documentElement;root.dataset.atlas=initial||'start';
 if(initial)root.dataset.starting='true';
 else history.replaceState(null,'',location.pathname+location.search+'#start');
 function persist(country){try{localStorage.setItem(storageKey,country);}catch{}}
 function setUrl(country,preservePlace=true){
  if(preservePlace&&(location.hash.startsWith('#'+country+'/view=')||countries[country]?.map?.history&&location.hash.startsWith('#'+country+'/history=')||country==='china'&&(/^#china\/history=\d+(?:&view=.*)?$/.test(location.hash)||oldRepublic(location.hash))))return;
  const place=country==='china'&&preservePlace?(/^#(?:china\/)?place=(.*)$/.exec(location.hash)?.[1]??null):null;
  history.replaceState(null,'',location.pathname+location.search+'#'+country+(place!==null?'/place='+place:''));
 }
 if(initial){persist(initial);setUrl(initial);document.title=countries[initial].en+(countries[initial].local?' ('+countries[initial].local+')':'');}
 function paint(){
  if(!current){
   document.body.dataset.atlas='start';
   document.title=document.getElementById('atlas-title-english').textContent='Boundary Atlas';
   document.getElementById('map')?.setAttribute('aria-label','World map. Select a country to explore.');
   return;
  }
  const info=countries[current];root.dataset.atlas=current;document.body.dataset.atlas=current;
  const historical=document.getElementById('historical-snapshot');if(historical){const child=Object.values(countries).find(c=>c.parent===current&&c.snapshot),own=info.map?.history||info.history;historical.hidden=!info.snapshot&&!child&&!own;historical.textContent=info.snapshot?'Present day':'Historical snapshot';historical.onclick=()=>{if(own)dispatchEvent(new Event('atlas-history-toggle'));else location.hash='#'+(info.snapshot?info.parent:child.id);};}
  const $=id=>document.getElementById(id);
  if($('atlas-title-english')){$('atlas-title-english').textContent=info?.en||'Atlas';$('atlas-title-english').className=(info?.titleClasses?.[0]||'korea-english')+' title-english';}
  if($('atlas-title-local')){$('atlas-title-local').textContent=info?.local||'';$('atlas-title-local').className=(info?.titleClasses?.[1]||'mongolia-title')+' title-local';$('atlas-title-local').lang=info?.lang||'en';}
  for(const id of new Set(Object.values(countries).flatMap(c=>c.extraTitles||[])))if($(id))$(id).hidden=!info?.extraTitles?.includes(id);
  document.title=info.en+(info.local?' ('+info.local+')':'');
  document.querySelectorAll('[data-country-symbol]').forEach(el=>{el.innerHTML=info?AtlasSymbols.markup(current):'';});
  if($('loading-label'))$('loading-label').textContent=info?'Loading '+info.en+' map…':'Loading atlas…';
  if($('home'))$('home').textContent=info?.en||'Countries';
  if($('map')&&info)$('map').setAttribute('aria-label',info.mapLabel||'Interactive '+info.en+' administrative boundary and island map');
 }
 window.AtlasEntry={
  get initial(){return initial;},get current(){return current;},firstCountry,lowMemory,countries,fromHash,mount:paint,
  takeEarly(key){const response=early[key];delete early[key];return response;},
  remember(country,{preservePlace=true}={}){
   if(!countries[country]||!allowed(country))return;
   if(!initial){
    initial=country;root.dataset.starting='true';
    resolveChoice(country);
   }
   current=country;persist(country);setUrl(country,preservePlace);paint();
  },
  ready(){delete root.dataset.starting;}
 };
 // Title spans for a country, as the header draws them (country-menu.js reuses them).
 window.AtlasEntry.titleParts=country=>{const info=countries[country];return [{text:info.en,lang:'en',className:(info.titleClasses?.[0]||'korea-english')+' title-english'},{text:info.local||'',lang:info.lang||'en',className:(info.titleClasses?.[1]||'mongolia-title')+' title-local'},...(info.extraTitles||[]).map(id=>{const el=document.getElementById(id);return {text:el?.textContent||'',lang:el?.lang||'',className:id.replace('atlas-','')};})];};
 window.addEventListener('hashchange',()=>{
  if(current&&location.hash==='#start'){setUrl(current);return;}
  const country=fromHash(location.hash);
  if((!current||root.dataset.starting)&&country)window.AtlasEntry.remember(country);
 });
})();
