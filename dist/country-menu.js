// The country name in the header opens a menu of every country the visitor can open, each
// written as its own header writes it: the same names, scripts, fonts and colours
// (country-menu.css; each option carries data-atlas, which the country themes also match).
// Choosing one follows the country's link, as a shared link or the back button would.
(()=>{
 const registry=window.AtlasCountries;
 const aliases={
  china:['cn','prc','中国','中國'],japan:['jp','nippon','nihon'],korea:['kr','kp','south korea','north korea'],
  mongolia:['mn'],'united-states':['usa','america','united states of america'],'united-kingdom':['uk','britain','great britain'],
  'united-arab-emirates':['uae'],'cabo-verde':['cape verde'],'timor-leste':['east timor'],czechia:['czech republic'],turkey:['turkiye']
 };
 const normalize=text=>text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}\p{M}]/gu,'');
 function mount(){
  const toggle=document.getElementById('country-switch'),menu=document.getElementById('country-menu');
  if(!toggle||!menu||toggle.dataset.mounted)return;toggle.dataset.mounted='true';
  const search=menu.querySelector('#country-search'),results=menu.querySelector('#country-results'),status=menu.querySelector('.country-empty');
  const names=new Map();
  const options=()=>[...results.querySelectorAll('.country-option:not([hidden])')];
  function filter(){
   const query=normalize(search.value.trim());
   for(const [option,terms] of names)option.hidden=!!query&&!terms.some(term=>term.includes(query));
   for(const group of results.children)group.hidden=!group.querySelector('.country-option:not([hidden])');
   status.textContent=results.querySelector('.country-option:not([hidden])')?'':'No countries found';
   results.scrollTop=0;
  }
  search.addEventListener('input',filter);
  function render(){
   search.value='';status.textContent='';names.clear();
   const current=window.AtlasEntry.current;
   const groups=new Map();
   for(const id of registry.ids.filter(id=>!registry.countries[id].parent&&window.AtlasDev.allows(id))){
    const continent=registry.countries[id].continent;
    if(!groups.has(continent))groups.set(continent,[]);
    groups.get(continent).push(id);
   }
   results.replaceChildren(...[...groups].sort(([a],[b])=>a.localeCompare(b,'en')).map(([continent,ids],index)=>{
    const group=document.createElement('div');group.className='country-group';group.setAttribute('role','group');
    const heading=document.createElement('div');heading.className='country-group-heading';heading.id='country-continent-'+index;heading.textContent=continent;
    group.setAttribute('aria-labelledby',heading.id);
    const items=document.createElement('div');items.className='country-group-options';items.setAttribute('role','presentation');
    items.append(...ids.sort((a,b)=>registry.countries[a].en.localeCompare(registry.countries[b].en,'en')).map(id=>{
    const option=document.createElement('button');option.type='button';option.setAttribute('role','menuitem');option.className='country-option';option.dataset.atlas=id;option.tabIndex=-1;
    if(id===(registry.countries[current]?.parent||current))option.setAttribute('aria-current','true');
    const title=document.createElement('span');title.className='country-option-title';
    for(const part of window.AtlasEntry.titleParts(id)){if(!part.text)continue;const span=document.createElement('span');span.className=part.className;span.lang=part.lang;span.textContent=part.text;title.append(span);}
    const {prefix}=registry.countries[id];
    names.set(option,[id,...Array.from(title.children,part=>part.textContent),...(aliases[id]||[]),...(prefix?.length===2?[prefix]:[])].map(normalize));
    option.append(title);option.addEventListener('click',()=>choose(id));return option;
    }));
    group.append(heading,items);return group;
   }));
  }
  function fit(){
   if(menu.hidden||!window.AtlasEntry.current)return;
   const viewport=window.visualViewport;
   if(viewport)menu.style.setProperty('--country-viewport',(viewport.height+viewport.offsetTop)+'px');
   menu.style.setProperty('--country-menu-top',(toggle.closest('.site-header').getBoundingClientRect().top+menu.offsetTop)+'px');
  }
  window.addEventListener('resize',fit);
  window.visualViewport?.addEventListener('resize',fit);
  window.visualViewport?.addEventListener('scroll',fit);
  function open(){
   render();menu.hidden=false;toggle.setAttribute('aria-expanded','true');fit();
   const current=menu.querySelector('[aria-current=true]')||options()[0];
   current?.focus({preventScroll:true});
   current?.scrollIntoView({block:'center',behavior:'instant'});
   document.addEventListener('pointerdown',outside,true);
  }
  function close(focus=false){
   if(menu.hidden||!window.AtlasEntry.current)return;menu.hidden=true;toggle.setAttribute('aria-expanded','false');
   document.removeEventListener('pointerdown',outside,true);if(focus)toggle.focus();
  }
  function outside(event){if(!menu.contains(event.target)&&!toggle.contains(event.target))close();}
  function choose(id){
   if(!window.AtlasEntry.current){window.AtlasEntry.remember(id);return;}
   close(true);
   if(id!==window.AtlasEntry.current)location.hash='#'+id;
  }
  toggle.addEventListener('click',()=>menu.hidden?open():close());
  toggle.addEventListener('keydown',event=>{if(['ArrowDown','Enter',' '].includes(event.key)&&menu.hidden){event.preventDefault();open();}});
  menu.addEventListener('keydown',event=>{
   if(event.isComposing)return;
   const list=options(),index=list.indexOf(document.activeElement);
   const move=to=>{event.preventDefault();if(list.length)list[(to+list.length)%list.length].focus();};
   if(event.key==='Escape'){
    event.preventDefault();event.stopPropagation();
    if(search.value){search.value='';filter();search.focus();}else if(!window.AtlasEntry.current)event.target.blur();else close(true);
   }else if(event.key==='Tab'){
    if(index>=0&&event.shiftKey){event.preventDefault();search.focus();}
    else if(event.target===search&&!event.shiftKey&&list.length)move(0);
    else close();
   }else if(event.target===search){
    if(event.key==='ArrowDown')move(0);
    else if(event.key==='ArrowUp')move(-1);
    else if(event.key==='Enter'){
     event.preventDefault();
     const query=normalize(search.value);
     const match=list.find(o=>names.get(o).includes(query))||list.find(o=>names.get(o).some(name=>name.startsWith(query)))||list[0];
     if(match)choose(match.dataset.atlas);
    }
   }else if(!event.altKey&&!event.ctrlKey&&!event.metaKey&&event.key.length===1&&event.key!==' '){
    event.preventDefault();search.focus();search.value+=event.key;filter();
   }
   else if(event.key==='ArrowDown'||event.key==='ArrowRight')move(index+1);
   else if(event.key==='ArrowUp'||event.key==='ArrowLeft')move(index-1);
   else if(event.key==='Home')move(0);
   else if(event.key==='End')move(list.length-1);
  });
  // A country opened another way (a map click, a link) closes the menu.
  window.addEventListener('hashchange',()=>close());
  // Dock the same searchable directory until the first country replaces #start.
  if(!window.AtlasEntry.current){
   const sidebar=document.querySelector('.startup-sidebar'),heading=document.createElement('h2');
   heading.textContent='Choose a country';
   const anchor=menu.nextElementSibling;
   sidebar.removeAttribute('aria-hidden');sidebar.append(heading,menu);
   toggle.disabled=true;menu.setAttribute('role','region');render();menu.hidden=false;
   window.AtlasEntry.firstCountry.then(()=>{
    close();menu.setAttribute('role','dialog');anchor.before(menu);heading.remove();
    sidebar.setAttribute('aria-hidden','true');toggle.disabled=false;
   });
  }
 }
 window.AtlasCountryMenu={mount};
})();
