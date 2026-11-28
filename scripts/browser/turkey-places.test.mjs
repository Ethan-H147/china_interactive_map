import assert from 'node:assert/strict';
export default [false,true].map(mobile=>({name:'Turkish villages and towns have one selectable labeled dot '+(mobile?'on mobile':'on desktop'),options:{width:mobile?390:1280,height:mobile?844:900,mobile},async run(p,base){
 await p.open(base,'#turkey');
 for(const [id,name,kind] of [['TR-S-287515531','Şirince','Village'],['TR-S-27151548','Göreme','Town'],['TR-S-10001164528','Eskihan','Hamlet']]){
  await p.evaluate('currentAtlas().restore('+JSON.stringify(id)+').then(()=>true)');await p.settle();
  assert.equal(await p.evaluate('currentAtlas().getSelection()'),id);
  assert.equal(await p.evaluate("document.querySelector('#tr-name').textContent"),name);
  assert((await p.evaluate("document.querySelector('#tr-kind').textContent")).includes(kind.toUpperCase()));
  const marker='.settlement-label[data-atlas-place="'+id+'"]';
  await p.waitFor('document.querySelector('+JSON.stringify(marker)+')');
  assert.equal(await p.evaluate('document.querySelectorAll('+JSON.stringify(marker)+').length'),1);
  const offsets=await p.evaluate('(()=>{const b=document.querySelector('+JSON.stringify(marker)+').getBoundingClientRect(),c=map.getCanvas().getBoundingClientRect(),f=map.querySourceFeatures("turkey-settlements").find(f=>f.properties.id==='+JSON.stringify(id)+'),pos=map.project(f.geometry.coordinates);return [b.x+b.width/2-c.x-pos.x,b.top-c.top-pos.y]})()');
  assert(Math.abs(offsets[0])<2&&Math.abs(offsets[1]-4)<2,name+' label centered under its dot '+offsets);
 }
}}));
