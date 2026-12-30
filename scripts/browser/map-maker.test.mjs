import assert from 'node:assert/strict';
import {makerLevel} from '../../dist/map-maker.mjs';

const cases=[
 ['china',[113,34],'410000','province-fill'],
 ['united-states',[-99,31],'US-TX','united-states-first-fill'],
 ['united-kingdom',[-1.27,51.75],'GB-C-E10000025','united-kingdom-maker-fill'],
 ['bosnia-herzegovina',[17.23,44.78],'BA-M-43093233B64626551405892','bosnia-herzegovina-maker-fill']
];
const tests=cases.map(([country,location,id,layer])=>({
 name:'Paint, undo and reopen '+country,
 options:{width:1280,height:900},
 async run(p,base){
  await p.open(base,'#'+country);
  const level=makerLevel(country),key='atlas.map-maker.v1.'+country+'.'+level;
  const colors=()=>p.evaluate("JSON.parse(localStorage.getItem('"+key+"'))");
  const setColor=async value=>{
   await p.evaluate(`(()=>{const select=[...document.querySelectorAll('[data-region-color]')].find(s=>s.offsetWidth);select.value='${value}';select.dispatchEvent(new Event('change',{bubbles:true}))})()`);
   if(value==='maker')await p.waitFor("document.querySelector('.map-maker:not([aria-busy])')");
   await p.settle();
  };
  const paint=async point=>p.tap(await p.evaluate(`(()=>{const {x,y}=map.project([${point}]),b=map.getCanvas().getBoundingClientRect();return [x+b.x,y+b.y]})()`));
  if(country==='united-states')await p.evaluate("AtlasComfort.set({appearance:'light'})");
  await setColor('maker');
  await paint(location);
  assert.deepEqual(await colors(),[[id,'#5384bd']]);
  const expression=()=>p.evaluate(`JSON.stringify(map.getPaintProperty('${layer}','fill-color'))`);
  assert.match(await expression(),/rgb\(83,132,189\)/);
  await p.tap('.maker-palette [title=Red]');
  await paint(location);
  assert.deepEqual(await colors(),[[id,'#cd595b']]);
  await p.tap('.maker-actions button:first-child');
  await paint(location);
  assert.deepEqual(await colors(),[]);
  await p.tap('.maker-actions button:nth-child(2)');
  assert.deepEqual(await colors(),[[id,'#cd595b']]);
  await p.tap('.maker-actions button:last-child');
  assert.deepEqual(await colors(),[]);
  await p.tap('.maker-actions button:nth-child(2)');
  if(country==='bosnia-herzegovina'){
   await p.tap('.maker-palette [title=Teal]');
   await paint([18.73,44.83]);
   assert.deepEqual((await colors())[1],['BA-BRC','#36978b']);
  }
  await p.settle();await p.screenshot('maker-'+country);
  await setColor('none');
  assert(await p.evaluate("!document.querySelector('.map-maker')"));
  if(level===2)assert(await p.evaluate(`!map.getLayer('${layer}')`));
  else assert.doesNotMatch(await expression(),/rgb\(205,89,91\)/);
  await setColor('maker');
  assert.match(await expression(),/rgb\(205,89,91\)/);
  await setColor('none');
  await paint(location);await p.settle();
  assert(await p.evaluate("document.getElementById('map-shell').dataset.selected==='true'"),'Normal place inspection resumes');
 }
}));
tests.push({
 name:'Choose a swatch and tap Sichuan on a narrow screen',
 options:{width:390,height:850,mobile:true},
 async run(p,base){
  await p.open(base,'#china');
  await p.tap('#tab-layers');
  await p.evaluate("(()=>{const s=document.querySelector('#region-color');s.value='maker';s.dispatchEvent(new Event('change',{bubbles:true}))})()");
  await p.settle();
  await p.tap('.maker-palette [title=Gold]');
  await p.waitFor("document.documentElement.dataset.sheet==='peek'");
  await p.settle();
  await p.tap(await p.evaluate("(()=>{const {x,y}=map.project([103,31]),b=map.getCanvas().getBoundingClientRect();return [x+b.x,y+b.y]})()"));
  assert.deepEqual(await p.evaluate("JSON.parse(localStorage.getItem('atlas.map-maker.v1.china.1'))"),[['510000','#efb94b']]);
 }
});
export default tests;
