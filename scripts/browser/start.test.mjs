import assert from 'node:assert/strict';

export default [false,true].map(mobile=>({
 name:'One-way world entry via '+(mobile?'phone search':'desktop globe'),
 options:mobile?{width:390,height:850,mobile}:{width:1280,height:900},
 async run(p,base){
  await p.send('Page.navigate',{url:base+'/'});
  await p.waitFor("window.AtlasEntry?.map?.loaded()&&!!document.querySelector('.start-tooltip')");
  assert.deepEqual(await p.evaluate(`[location.hash,AtlasEntry.current,document.title,
    document.getElementById('atlas-title-english').textContent,
    localStorage.getItem('boundary-atlas-country-v1'),AtlasEntry.map.getPaintProperty('globe-overview-land','fill-color') instanceof Array]`),
    ['#start',null,'Boundary Atlas','Boundary Atlas',null,false]);
  const historyLength=await p.evaluate('history.length');
  if(mobile){
   await p.tap('.startup-sidebar .sheet-handle');
   await p.waitFor("document.documentElement.dataset.sheet==='half'");
   await p.tap('#country-search');
   await p.send('Input.insertText',{text:'Japan'});
   await p.waitFor("document.documentElement.dataset.sheet==='full'");
   await p.tap('.country-option[data-atlas=japan]');
  }else{
   // The top right of the canvas is outside the globe, near China's projected rim.
   await p.tap([1117,169]);
   assert.equal(await p.evaluate('AtlasEntry.current'),null);
   await p.tap(await p.evaluate(`(()=>{
    const m=AtlasEntry.map,rect=m.getContainer().getBoundingClientRect(),point=m.project([30,26]);
    return [point.x+rect.left,point.y+rect.top];
   })()`));
  }
  const country=mobile?'japan':'egypt';
  await p.waitFor("AtlasEntry.current!==null");
  assert.equal(await p.evaluate('AtlasEntry.current'),country);
  await p.settle();
  assert.equal(await p.evaluate('history.length'),historyLength);
  assert.equal(await p.evaluate("localStorage.getItem('boundary-atlas-country-v1')"),country);
  assert(await p.evaluate("!!document.querySelector('.site-header #country-menu[hidden]')&&!document.querySelector('#country-switch').disabled"));
  assert(await p.evaluate("Array.from(document.querySelectorAll('.panel-tabs button[aria-pressed=true]')).some(b=>b.offsetWidth&&b.textContent.trim()==='Map settings')"));
  if(mobile)assert.equal(await p.evaluate('document.documentElement.dataset.sheet'),'peek');
  await p.tap('#country-switch');
  await p.waitFor("!document.querySelector('#country-menu').hidden");
  assert.equal(await p.evaluate("document.querySelector('#country-menu [aria-current=true]').dataset.atlas"),country);
  await p.key('Escape');
  await p.evaluate("location.hash='#start'");
  await p.waitFor("location.hash.startsWith('#"+country+"')");
  assert.equal(await p.evaluate('AtlasEntry.current'),country);
 }
}));
