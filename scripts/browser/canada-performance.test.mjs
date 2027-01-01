import assert from 'node:assert/strict';
import {searchAndSelect} from './countries.test.mjs';
export default [
 {name:'northern territory selection uses one slice and stable feature-state colors',options:{width:1280,height:900},async run(p,base){
  await p.send('Page.addScriptToEvaluateOnNewDocument',{source:`window.outlineSlices=0;const slice=Blob.prototype.slice;Blob.prototype.slice=function(...args){window.outlineSlices++;return slice.apply(this,args)};`});
  await p.open(base,'#canada');const initial=await p.evaluate('JSON.stringify(map.getPaintProperty("canada-first-fill","fill-color"))');
  assert(initial.includes('feature-state'));await p.evaluate('window.firstSource=map.getSource("canada-first");true');
  let previous='';
  for(const [name,id]of [['Nunavut','CA-NU'],['Northwest Territories','CA-NT'],['Nunavut','CA-NU']]){
   await p.evaluate('window.outlineSlices=0');await searchAndSelect(p,name,name,'Territory');await p.waitFor('document.getElementById("canada-sidebar").getAttribute("aria-busy")!=="true"');await p.settle();
   assert.equal(await p.evaluate('currentAtlas().getSelection()'),id);assert.equal(await p.evaluate('window.outlineSlices'),1,'One slice replaces thousands of island slices');
   assert(await p.evaluate('firstSource===map.getSource("canada-first")'),'Selection reuses the unchanged polygon source');
   assert.equal(await p.evaluate('JSON.stringify(map.getPaintProperty("canada-first-fill","fill-color"))'),initial,'Selecting a territory never replaces its fill paint expression');
   assert(await p.evaluate('map.getFeatureState({source:"canada-first",id:'+JSON.stringify(id)+'}).selected'),'The selected territory is highlighted');
   if(previous)assert(!await p.evaluate('map.getFeatureState({source:"canada-first",id:'+JSON.stringify(previous)+'}).selected'),'Previous territory highlight is cleared');
   previous=id;
  }
  await p.evaluate('currentAtlas().setMode(1)');await p.settle();
  await p.evaluate('(()=>{const s=document.querySelector("[data-region-color]");s.value="population";s.dispatchEvent(new Event("change",{bubbles:true}));})()');await p.settle();
  const shades=()=>p.evaluate('map.getLayer("canada-first-fill").metadata.atlas.metricIds.map(id=>map.getFeatureState({source:"canada-first",id}).metricShade)');
  const population=await shades();
  assert.equal(population.length,13);assert(population.every(n=>n>=1&&n<=7));
  await p.evaluate('AtlasRegionColorController.setMetric("gdpPerCapita")');await p.settle();
  const gdp=await shades();assert(gdp.every(n=>n>=1&&n<=7));assert.notDeepEqual(gdp,population);
  assert.equal(await p.evaluate('JSON.stringify(map.getPaintProperty("canada-first-fill","fill-color"))'),initial,'Statistics update shades without reloading polygon styles');
  assert(await p.evaluate('firstSource===map.getSource("canada-first")&&map.getFeatureState({source:"canada-first",id:"CA-NU"}).selected'));
  await p.screenshot('canada-northern-gdp');
  await p.evaluate('(()=>{const s=document.querySelector("[data-region-color]");s.value="none";s.dispatchEvent(new Event("change",{bubbles:true}));})()');await p.settle();
  assert.equal(await p.evaluate('JSON.stringify(map.getPaintProperty("canada-first-fill","fill-color"))'),initial,'Turning color shading off restores the feature-state selection style');
  assert((await shades()).every(n=>n===0));
  await p.evaluate('void map.jumpTo({center:[-68.52,63.75],zoom:12})');await p.settle();await p.screenshot('canada-northern-close-detail');
  assert.equal(await p.evaluate('map.getSource("canada-first").serialize().tolerance'),.25);
  assert.equal(await p.evaluate('currentAtlas().hoverAt(map.project([-68.517,63.747]))?.id'),'CA-NU','Iqaluit remains selectable at close zoom');
  assert.equal(await p.evaluate('currentAtlas().hoverAt(map.project([-68.50,63.73]))?.id??null'),null,'Frobisher Bay is still water');
 }}
];
