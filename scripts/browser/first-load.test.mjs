import assert from 'node:assert/strict';

export default [false,true].map(mobile=>({
 name:'Cold China overview, night menu and on-demand detail '+(mobile?'phone':'desktop'),
 options:mobile?{width:390,height:844,mobile}:{width:1366,height:768},
 async run(p,base){
  await p.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
  await p.open(base,'#china');
  const large=/\/(world-land\.bin|country-border-previews\.bin|place-pronunciations\.mjs)(?:$|\?)/;
  assert.deepEqual(p.requests.filter(url=>large.test(url)||url.endsWith('/region-colors/china.json')),[]);
  assert(await p.evaluate('mapScene.overview && !!map.getLayer("globe-overview-land")'));
  await p.tap('#country-switch');
  const lowContrast=await p.evaluate(`(()=>{
   function luminance(rgb){
    const [r,g,b]=rgb.match(/[0-9.]+/g).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
   }
   const labels=[...document.querySelectorAll('.country-option .title-english')];
   return labels.length?labels.filter(label=>{
    const fg=luminance(getComputedStyle(label).color);
    const bg=luminance(getComputedStyle(label.closest('.country-option')).backgroundColor);
    return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)<4.5;
   }).map(label=>label.textContent):['missing options'];
  })()`);
  assert.deepEqual(lowContrast,[]);
  await p.key('Escape');
  await p.tap('#search');await p.type('Shanghai');await p.key('Enter');
  await p.waitFor(`!!map.getLayer('world-land') && !!map.getLayer('country-border-previews') &&
   map.isSourceLoaded('world-land') && map.queryRenderedFeatures({layers:['province-selection']}).length>0`);
  await p.settle();
  assert(await p.evaluate('mapScene.assertOrder()'));
  assert.equal(p.requests.filter(url=>url.endsWith('/world-land.bin')).length,1);
  assert.equal(p.requests.filter(url=>url.endsWith('/country-border-previews.bin')).length,1);
 }
}));
