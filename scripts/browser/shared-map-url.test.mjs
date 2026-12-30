import assert from 'node:assert/strict';

const roundTrips=[false,true].map(mobile=>({
 name:'Address bar restores the visible map without saved preferences on '+(mobile?'phone':'desktop'),
 options:mobile?{width:390,height:844,mobile}:{width:1280,height:820},
 async run(p,base){
  await p.open(base,'#japan');
  await p.waitFor("location.hash.startsWith('#japan/view=')");
  const count=await p.evaluate('history.length');
  const id=await p.evaluate("document.getElementById('j-province').options[1].value");
  await p.evaluate("currentAtlas().restore("+JSON.stringify(id)+")");
  await p.evaluate("document.querySelector('#j-label-layer').click();void map.jumpTo({center:[139.73,35.61],zoom:7.25})");
  await p.waitFor("AtlasView.fromHash(location.hash)?.zoom===7.25");
  const hash=await p.evaluate('location.hash'),view=await p.evaluate('AtlasView.fromHash(location.hash)');
  assert.equal(view.selection,id);
  assert.deepEqual(view.center,[139.73,35.61]);
  assert.equal(view.layers['j-label-layer'],false);
  assert.equal(await p.evaluate('history.length'),count);
  assert(hash.length<300);
  await p.evaluate("localStorage.clear()");
  await p.send('Page.navigate',{url:'about:blank'});
  await p.waitFor("location.href==='about:blank'");
  await p.open(base,hash);
  const restored=await p.evaluate('captureView()');
  assert.deepEqual(restored.center,view.center);
  assert.equal(restored.zoom,view.zoom);
  assert.equal(restored.selection,id);
  assert.equal(restored.layers['j-label-layer'],false);
  assert.equal(await p.evaluate('location.hash'),hash);
  await p.tap('#country-switch');
  await p.tap('#country-search');await p.send('Input.insertText',{text:'Korea'});await p.key('Enter');
  await p.waitFor("AtlasView.fromHash(location.hash)?.country==='korea'");
  await p.evaluate('history.back()');
  await p.waitFor("AtlasEntry.current==='japan'&&!countrySwitching&&currentAtlas()?.getSelection()==="+JSON.stringify(id));
  await p.settle();
  assert.equal(await p.evaluate('location.hash'),hash);
 }
}));
export default [...roundTrips,{
 name:'China place bookmarks and historical dates keep a shareable camera',
 options:{width:1280,height:820},
 async run(p,base){
  await p.open(base,'#china/place=310000');
  await p.waitFor("AtlasView.fromHash(location.hash)?.selection==='310000'");
  await p.evaluate("location.hash='#china/history=1820'");
  await p.waitFor("location.hash.startsWith('#china/history=1820&view=')");await p.settle();
  await p.evaluate("void map.jumpTo({center:[112,33],zoom:5.75})");
  await p.waitFor("location.hash.startsWith('#china/history=1820&view=5.75,33,112')");
  const hash=await p.evaluate('location.hash');
  await p.evaluate("localStorage.clear()");
  await p.send('Page.navigate',{url:'about:blank'});await p.waitFor("location.href==='about:blank'");
  await p.open(base,hash);
  assert.equal(await p.evaluate('chinaHistory.year'),1820);
  assert.equal(await p.evaluate('map.getZoom()'),5.75);
  assert.equal(await p.evaluate('location.hash'),hash);
 }
}];
