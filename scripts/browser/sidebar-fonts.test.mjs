import assert from 'node:assert/strict';

export default [false,true].map(mobile=>({
 name:'First account open and permanent sidebar fonts on '+(mobile?'phone':'desktop'),
 options:mobile?{width:390,height:844,mobile}:{width:1280,height:900},
 async run(p,base){
  const device=mobile?'phone':'desktop';
  const family=selector=>p.evaluate(`getComputedStyle(document.querySelector('${selector}')).fontFamily`);
  // An old opt-out must no longer override the permanent typography.
  await p.send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('boundary-atlas-comfort-v1',JSON.stringify({sidebarFonts:false,appearance:'${mobile?'dark':'light'}'}))`});
  await p.open(base,'#china');
  assert(await p.evaluate("!document.getElementById('sidebar-fonts')"));
  for(const selector of ['#atlas-title-english','#country-search','#home','#mode-province','#atlas-hover-overview','#atlas-settings','#region-comparison','#region-color-legend']){
   assert.match(await family(selector),/^["']?Atlas Sans/,selector);
  }
  assert.match(await family('.province-label'),/^Arial/);
  for(const name of ['Bitter','Atlas Sans']){
   const status=await p.evaluate(`[...document.fonts].find(face=>face.family.includes('${name}'))?.status`);
   assert.equal(status,'loaded',name+' is ready before opening the account');
  }
  await p.tap('#account-open');
  assert.match(await family('#account-title'),/Bitter/);
  assert.match(await family('#account-email'),/Atlas Sans/);
  for(const file of ['bitter-latin.woff2','atlas-sans-latin.woff2'])
   assert.equal(p.requests.filter(url=>url.endsWith('/'+file)).length,1,file);
  await p.tap('#account-close');
  assert.match(await family('#search'),/Atlas Sans/);
  assert.match(await family('#tab-layers'),/Atlas Sans/);
  await p.tap('#tab-quiz');
  const title='#cn-quiz-panel [data-q=title]';
  assert.match(await family(title),/Bitter/);
  assert.match(await family('#cn-quiz-type'),/Atlas Sans/);
  assert(await p.evaluate(`document.querySelector('${title}').scrollWidth<=document.querySelector('${title}').clientWidth`));
  await p.screenshot('sidebar-fonts-quiz-'+device);
  await p.tap('#search');await p.type('Mianyang');await p.key('Enter');
  await p.waitFor("document.querySelector('#selection-name').textContent.includes('Mianyang')");
  await p.settle();
  assert.match(await family('#selection-name'),/^Georgia/);
  assert.match(await family('#tab-explore'),/Atlas Sans/);
  assert(await p.evaluate('document.documentElement.scrollWidth<=innerWidth'));
  await p.screenshot('sidebar-fonts-place-'+device);
  await p.evaluate('AtlasSettings.setSettings({localNameFirst:true})');
  assert.match(await family('#selection-chinese'),/^Georgia/);
  assert.match(await family('#selection-name'),/^["']?Atlas Sans/);
 }
}));
