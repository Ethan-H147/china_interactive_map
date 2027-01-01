import assert from 'node:assert/strict';
export default [1280,390].map(width=>({name:'Country names appear across adapters and Chile stays on its land '+width,options:{width,height:900,mobile:width===390},async run(p,base){
 await p.open(base,'#south-africa');
 await p.evaluate('void map.jumpTo({center:[127,38.4],zoom:5})');await p.settle();
 for(const [id,lon,lat]of [['KP',126.65,40.1],['KR',127.85,36.4]]){
  const distance=await p.evaluate(`(()=>{
   const r=document.querySelector('[data-atlas-place="${id}"][data-atlas-country-label]').getBoundingClientRect();
   const origin=map.getContainer().getBoundingClientRect(),point=map.project([${lon},${lat}]);
   return Math.hypot(r.left+r.width/2-origin.left-point.x,r.top+r.height/2-origin.top-point.y);
  })()`);
  assert(distance<2,id+' stays at its inland anchor when both labels fit');
 }
 for(const [id,point]of [['russia',[100,61]],['mongolia',[103.8,46.8]],['china',[104,35]],['japan',[138.4,36.5]],['indonesia',[113.5,-1]],['chile',[-72.45,-37]]]){
  await p.evaluate('void map.jumpTo({center:'+JSON.stringify(point)+',zoom:5})');await p.settle();
  assert.equal(await p.evaluate('document.querySelectorAll(\'[data-atlas-place="'+id+'"][data-atlas-country-label]\').length'),1,id+' has exactly one visible country label');
 }
 await p.screenshot('country-labels-chile-'+width);
 await p.evaluate('void map.jumpTo({center:[110,40],zoom:2.5})');await p.settle();if(width===1280)for(const id of ['KP','KR'])assert.equal(await p.evaluate('document.querySelectorAll(\'[data-atlas-place="'+id+'"][data-atlas-country-label]\').length'),1,'Both Korean country names fit at overview scale');await p.screenshot('country-labels-asia-'+width);
 await p.evaluate('location.hash="#mongolia"');await p.waitFor('AtlasEntry.current==="mongolia"');await p.settle();
 assert.equal(await p.evaluate('document.querySelectorAll(\'[data-atlas-place="mongolia"][data-atlas-country-label]\').length'),0,'Opening a country replaces its background label with subdivision labels');
 assert(await p.evaluate('document.documentElement.scrollWidth<=innerWidth'));
}}));
